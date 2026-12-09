import sharp from "sharp";
import { detectFocusWithVision, type VisionFocus } from "./visionFocus";
import { cloudinaryConfig, uploadImageBuffer } from "./cloudinary";

// This server runs with 512MB of RAM total (a real, confirmed ceiling --
// several photo uploads in a row have OOM-killed the entire process, taking
// the whole site down for every visitor, not just the upload). sharp/libvips
// caches decoded operations by default to speed up repeated processing of
// the same image, which is never useful here (every upload is processed
// exactly once) and just holds extra decoded bitmap data in memory.
// Disabling it, and capping libvips to one concurrent operation, keeps
// memory use to roughly one photo at a time instead of compounding across
// concurrent requests.
sharp.cache(false);
sharp.concurrency(1);

// Phone/camera uploads can come in at 4000px+ wide and several MB -- the site
// never displays them larger than ~1600px, so storing (and re-serving) the
// original just makes every page load fetch multi-megabyte blobs from the
// database for no visual benefit. Downscale and recompress at upload time.
export async function processImageUpload(
  buffer: Buffer,
  maxWidth: number,
  // Focus detection is a Claude vision call -- several seconds each -- and
  // only matters for the one photo actually used as a post's main/featured
  // image (that's the only place focus_x/focus_y gets read). Skipping it for
  // gallery photos isn't just wasted cost: uploading several photos at once
  // previously ran this call once per photo in sequence, which is what made
  // a multi-photo upload look "stuck" for many seconds longer than it needed to.
  computeFocus = true
): Promise<{ buffer: Buffer; mime: string; width: number; height: number; focus: VisionFocus | null }> {
  // sharp's default pixel-count safety limit is ~268 million pixels -- a
  // real submitted photo exceeded even that, which is what led to disabling
  // this limit entirely earlier. That was the wrong fix: decoding a photo
  // anywhere near that size is almost certainly what's been OOM-killing this
  // 512MB server since (raw RGB at 268 million pixels is ~800MB before any
  // resizing even happens). 150 million pixels comfortably covers any real
  // single photo from any phone camera on the market (the highest-end
  // sensors top out around 200MP, and that's pixel-binned down to a much
  // smaller output in normal shooting) while still rejecting the
  // pathological case with a clean, catchable error instead of crashing the
  // entire process. sequentialRead tells libvips to stream through the
  // source top-to-bottom instead of buffering the whole decoded bitmap for
  // random access -- a plain resize-then-recompress (all this ever does)
  // never needs random access, and this measurably cuts peak memory too.
  const resized = sharp(buffer, { limitInputPixels: 150_000_000, sequentialRead: true })
    .rotate()
    .resize({ width: maxWidth, withoutEnlargement: true })
    .jpeg({ quality: 82, mozjpeg: true });
  const out = await resized.toBuffer({ resolveWithObject: true });

  const focus = computeFocus
    ? await detectFocusWithVision(out.data, out.info.width, out.info.height)
    : null;

  return {
    buffer: out.data,
    mime: "image/jpeg",
    width: out.info.width,
    height: out.info.height,
    focus,
  };
}

export interface StockPhoto {
  url: string;
  credit_name: string;
  credit_url: string;
  width: number;
  height: number;
}

export interface SourcePhotoCandidate {
  imageUrl: string;
  pageUrl: string;
  outlet: string;
}

const BROWSER_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
const MAX_SOURCE_PHOTO_BYTES = 15 * 1024 * 1024;
// Smaller than this is almost always a logo or icon, not a news photo.
const MIN_SOURCE_PHOTO_WIDTH = 600;
const MIN_SOURCE_PHOTO_HEIGHT = 350;

// Uses the lead photo from the news article a story is based on, credited to
// the outlet with a link to the article. The app downloads the picture itself
// (many news sites refuse requests from cloud servers, so it sends a normal
// browser User-Agent and the article's address as the Referer) and stores a
// copy on Cloudinary, so the photo stays even if the news site removes it.
// Tries each source in turn and returns the first that works, or null so the
// caller can fall back to a stock photo.
export async function fetchSourcePhoto(
  candidates: SourcePhotoCandidate[]
): Promise<StockPhoto | null> {
  const config = cloudinaryConfig();
  if (!config) return null;

  for (const c of candidates) {
    try {
      const res = await fetch(c.imageUrl, {
        headers: {
          "User-Agent": BROWSER_USER_AGENT,
          Referer: c.pageUrl,
          Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
        },
        redirect: "follow",
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) continue;
      if (!(res.headers.get("content-type") || "").startsWith("image/")) continue;
      const declared = Number(res.headers.get("content-length") || 0);
      if (declared > MAX_SOURCE_PHOTO_BYTES) continue;
      const raw = Buffer.from(await res.arrayBuffer());
      if (raw.length > MAX_SOURCE_PHOTO_BYTES) continue;

      const meta = await sharp(raw, { limitInputPixels: 150_000_000 }).metadata();
      if ((meta.width ?? 0) < MIN_SOURCE_PHOTO_WIDTH || (meta.height ?? 0) < MIN_SOURCE_PHOTO_HEIGHT) continue;

      const out = await sharp(raw, { limitInputPixels: 150_000_000 })
        .rotate()
        .resize({ width: 1600, withoutEnlargement: true })
        .jpeg({ quality: 85, mozjpeg: true })
        .toBuffer({ resolveWithObject: true });

      const uploaded = await uploadImageBuffer(config, out.data, "thisizatl/stories");
      return {
        url: uploaded.url,
        credit_name: c.outlet,
        credit_url: c.pageUrl,
        width: out.info.width,
        height: out.info.height,
      };
    } catch (err) {
      console.error("Source photo failed, trying the next source:", err instanceof Error ? err.message : err);
    }
  }
  return null;
}

// Looks up a topic-matched stock photo via Pexels (free, attribution-friendly).
// Used when none of the source articles has a usable photo of its own.
export async function fetchStockPhoto(
  query: string
): Promise<StockPhoto | null> {
  const apiKey = process.env.PEXELS_API_KEY;
  if (!apiKey) return null;

  try {
    const res = await fetch(
      `https://api.pexels.com/v1/search?query=${encodeURIComponent(
        query
      )}&per_page=1&orientation=landscape`,
      { headers: { Authorization: apiKey } }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const photo = data.photos?.[0];
    if (!photo) return null;

    return {
      url: photo.src.large,
      credit_name: photo.photographer,
      credit_url: photo.photographer_url,
      width: photo.width,
      height: photo.height,
    };
  } catch {
    return null;
  }
}
