import {
  blurFillVideoUrl,
  cloudinaryConfig,
  clipIsLandscape,
  deleteClipAssets,
  renderBlurFillVideo,
} from "@/lib/cloudinary";
import { markVideoSubmissionFailed, markVideoSubmissionPosted } from "@/lib/db";
import { postReel } from "@/lib/reels";

// Posts an uploaded clip to Instagram as a Reel, then records the result on the
// submission. Shared by the admin's clip review and the /interview page.
// Meant to be started and left running in the background: rendering plus
// Instagram's video processing can take several minutes.
export async function runClipPost(
  id: number,
  publicId: string,
  videoUrl: string,
  caption: string,
  collaborators: string[],
  headline: string
): Promise<void> {
  const config = cloudinaryConfig();
  try {
    if (!config) throw new Error("Cloudinary isn't configured.");

    // Vertical clips go out as uploaded. Widescreen ones are rebuilt first with
    // a blurred copy of the video filling the black bars. The branded look is
    // the cover image, which Instagram fetches from this site while it
    // processes the Reel.
    let finalVideoUrl = videoUrl;
    if (await clipIsLandscape(config, publicId)) {
      const ready = await renderBlurFillVideo(config, publicId, 10 * 60 * 1000, headline);
      if (!ready) throw new Error("The widescreen version took too long to build. Try again.");
      finalVideoUrl = blurFillVideoUrl(config, publicId, headline);
    }
    const siteUrl = process.env.SITE_URL || "https://thisizatl.com";
    const mediaId = await postReel({
      videoUrl: finalVideoUrl,
      coverUrl: `${siteUrl}/api/clip-cover/${id}`,
      caption,
      collaborators,
    });
    await markVideoSubmissionPosted(id, mediaId);

    // Instagram has its own copy now; free the Cloudinary storage.
    await deleteClipAssets(config, publicId).catch((err) =>
      console.error("Couldn't delete clip assets after posting:", err)
    );
  } catch (err) {
    console.error("Clip post failed:", err);
    await markVideoSubmissionFailed(id, err instanceof Error ? err.message : String(err));
  }
}
