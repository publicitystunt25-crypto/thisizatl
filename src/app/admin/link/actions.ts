"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { addLinkJob, claimLinkJobForPosting, finishLinkJob, remakeLinkJob, removeLinkJob, parseLinkInput, saveLinkCaption } from "@/lib/linkJobs";
import { postReel } from "@/lib/reels";

export type ActionResult = { ok: true } | { ok: false; error: string };

export async function addLinkAction(urlRaw: string, caption: string, headline: string): Promise<ActionResult> {
  await requireAdmin();
  const link = parseLinkInput(urlRaw, caption, headline);
  if (!link.ok) return link;
  await addLinkJob(link.url, link.caption, link.headline);
  revalidatePath("/admin/link");
  return { ok: true };
}

// Returns right away: Instagram can take minutes to process a video.
export async function postLinkAction(id: number, captionRaw: string): Promise<ActionResult> {
  await requireAdmin();
  const caption = captionRaw.trim().slice(0, 2200);
  if (!caption) return { ok: false, error: "Add a caption first." };
  const job = await claimLinkJobForPosting(id, caption);
  if (!job?.video_url) return { ok: false, error: "This one is already posting or posted." };

  void postReel({ videoUrl: job.video_url, coverUrl: job.cover_url ?? undefined, caption, collaborators: [] })
    .then((mediaId) => finishLinkJob(id, { mediaId }))
    .catch((err) => {
      console.error("Link post failed:", err);
      return finishLinkJob(id, { error: err instanceof Error ? err.message : String(err) });
    });
  revalidatePath("/admin/link");
  return { ok: true };
}

export async function remakeLinkAction(id: number, headlineRaw: string, caption: string): Promise<ActionResult> {
  await requireAdmin();
  const headline = headlineRaw.replace(/\s+/g, " ").trim().slice(0, 60);
  if (!headline) return { ok: false, error: "Type the words for the video first." };
  if (!(await remakeLinkJob(id, headline, caption.trim().slice(0, 2200) || null))) {
    return { ok: false, error: "This one is already posting or posted." };
  }
  revalidatePath("/admin/link");
  return { ok: true };
}

export async function saveCaptionAction(id: number, captionRaw: string): Promise<ActionResult> {
  await requireAdmin();
  const caption = captionRaw.trim().slice(0, 2200);
  if (!caption) return { ok: false, error: "Add a caption first." };
  if (!(await saveLinkCaption(id, caption))) return { ok: false, error: "This one is already posting or posted." };
  revalidatePath("/admin/link");
  return { ok: true };
}

export async function removeLinkAction(id: number): Promise<void> {
  await requireAdmin();
  await removeLinkJob(id);
  revalidatePath("/admin/link");
}
