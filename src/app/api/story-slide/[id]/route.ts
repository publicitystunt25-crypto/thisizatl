import { NextResponse } from "next/server";
import { getGalleryImageBytes } from "@/lib/db";
import { fitWholePhoto } from "@/lib/crop";

// An extra photo from an article as its own full-screen (9:16) Instagram
// Story frame. The whole photo is shown, fitted over a blurred copy of itself,
// so nobody gets cropped out.
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const image = await getGalleryImageBytes(Number(id));
  if (!image) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const frame = await fitWholePhoto(image.data, 1080, 1920);
  return new NextResponse(new Uint8Array(frame), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "no-store" },
  });
}
