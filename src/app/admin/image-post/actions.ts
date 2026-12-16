"use server";

import sharp from "sharp";
import { requireAdmin } from "@/lib/auth";
import { cloudinaryConfig, uploadImageBuffer } from "@/lib/cloudinary";
import { parseHandleList, postInstagramImage } from "@/lib/social";

export type ImagePostState = { ok: boolean; message: string } | null;

export async function postImageAction(_prev: ImagePostState, formData: FormData): Promise<ImagePostState> {
  await requireAdmin();
  const file = formData.get("image");
  const caption = String(formData.get("caption") || "").trim();
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Choose a picture first." };
  if (!caption) return { ok: false, message: "Write a caption first." };
  const config = cloudinaryConfig();
  if (!config) return { ok: false, message: "Image hosting isn't configured." };

  try {
    // Instagram feed posts must be between 4:5 and 1.91:1. Anything outside
    // that is padded with black rather than cropped.
    const source = Buffer.from(await file.arrayBuffer());
    const meta = await sharp(source).rotate().toBuffer({ resolveWithObject: true });
    const ratio = meta.info.width / meta.info.height;
    const height = ratio < 0.8 ? 1350 : ratio > 1.91 ? 566 : Math.round(1080 / ratio);
    const jpeg = await sharp(meta.data)
      .resize(1080, height, { fit: "contain", background: "#000000" })
      .flatten({ background: "#000000" })
      .jpeg({ quality: 92 })
      .toBuffer();
    const { url } = await uploadImageBuffer(config, jpeg, "thisizatl/image-posts");

    const wanted = parseHandleList(String(formData.get("collabs") || ""));
    const { invited } = await postInstagramImage({ imageUrl: url, caption, collaborators: wanted });
    const dropped = wanted.filter((h) => !invited.includes(h));
    return {
      ok: true,
      message:
        "Posted to Instagram." +
        (invited.length ? ` Collab invite sent to ${invited.map((h) => "@" + h).join(", ")}.` : "") +
        (dropped.length ? ` Instagram wouldn't invite ${dropped.map((h) => "@" + h).join(", ")}.` : ""),
    };
  } catch (err) {
    console.error("Image post failed:", err);
    return { ok: false, message: err instanceof Error ? err.message.slice(0, 300) : "The post failed." };
  }
}
