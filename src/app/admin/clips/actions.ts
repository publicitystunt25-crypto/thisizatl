"use server";

import { requireAdmin } from "@/lib/auth";
import { cloudinaryConfig, deleteClipAssets } from "@/lib/cloudinary";
import {
  claimVideoSubmissionForPosting,
  getVideoSubmission,
  markVideoSubmissionDeclined,
} from "@/lib/db";
import { runClipPost } from "@/lib/clipPosting";
import { extractInstagramHandle, normalizeInstagramInput } from "@/lib/social";

function cleanHeadline(raw: string): string {
  return raw.replace(/\s+/g, " ").trim().slice(0, 140);
}

// Accepts "@handle", "handle" or a full Instagram link; returns the bare
// username, or null if there's nothing usable.
function toHandle(raw: string): string | null {
  const url = normalizeInstagramInput(raw);
  return url ? extractInstagramHandle(url) : null;
}

export type ApproveResult = { ok: true } | { ok: false; error: string };

// Starts posting and returns immediately: rendering plus Instagram's video
// processing can take several minutes, far longer than a web request is
// allowed to run, so the work continues in the background on this
// always-on server and the admin page shows the live status.
export async function approveClipAction(
  id: number,
  headlineRaw: string,
  captionRaw: string,
  collaboratorsRaw: string[]
): Promise<ApproveResult> {
  await requireAdmin();
  const config = cloudinaryConfig();
  if (!config) return { ok: false, error: "Cloudinary isn't configured." };

  const headline = cleanHeadline(headlineRaw);
  const caption = captionRaw.trim().slice(0, 2200);
  if (!headline) return { ok: false, error: "Add a headline for the cover image first." };
  if (!caption) return { ok: false, error: "Add an Instagram caption first." };

  // Instagram allows at most 3 collaborators on one post.
  const collaborators: string[] = [];
  for (const raw of collaboratorsRaw) {
    if (!raw.trim()) continue;
    const handle = toHandle(raw);
    if (!handle) return { ok: false, error: `"${raw.trim()}" doesn't look like an Instagram handle.` };
    if (!collaborators.includes(handle)) collaborators.push(handle);
  }
  if (collaborators.length > 3) {
    return { ok: false, error: "Instagram allows up to 3 collaborators on one post." };
  }

  const claimed = await claimVideoSubmissionForPosting(id, headline, caption);
  if (!claimed) return { ok: false, error: "This clip is already posting, posted, or declined." };

  void runClipPost(claimed.id, claimed.video_public_id, claimed.video_url, caption, collaborators, headline);
  return { ok: true };
}

export async function declineClipAction(id: number): Promise<{ ok: boolean }> {
  await requireAdmin();
  const submission = await getVideoSubmission(id);
  if (!submission) return { ok: false };
  if (submission.status !== "pending" && submission.status !== "failed") return { ok: false };

  await markVideoSubmissionDeclined(id);
  const config = cloudinaryConfig();
  if (config) {
    await deleteClipAssets(config, submission.video_public_id).catch((err) =>
      console.error("Couldn't delete declined clip:", err)
    );
  }
  return { ok: true };
}
