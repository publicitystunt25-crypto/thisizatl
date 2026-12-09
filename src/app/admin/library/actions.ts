"use server";

import { requireAdmin } from "@/lib/auth";
import { getSetting, setSetting } from "@/lib/db";
import { getOwnVideo } from "@/lib/igLibrary";
import { postReel } from "@/lib/reels";
import { extractInstagramHandle, normalizeInstagramInput } from "@/lib/social";

const STATUS_KEY = "library_repost_status";

export type RepostStatus = {
  state: "idle" | "posting" | "done" | "failed";
  message: string;
  startedAt?: number;
};

async function writeStatus(status: RepostStatus): Promise<void> {
  await setSetting(STATUS_KEY, JSON.stringify(status));
}

export async function getRepostStatusAction(): Promise<RepostStatus> {
  await requireAdmin();
  const raw = await getSetting(STATUS_KEY);
  if (!raw) return { state: "idle", message: "" };
  try {
    return JSON.parse(raw) as RepostStatus;
  } catch {
    return { state: "idle", message: "" };
  }
}

export type RepostResult = { ok: true } | { ok: false; error: string };

// Posts one of the account's own videos again as a new Reel. Instagram takes
// minutes to process a video, far longer than a web request may run, so this
// returns at once and the page polls getRepostStatusAction.
export async function repostVideoAction(
  mediaId: string,
  captionRaw: string,
  collaboratorsRaw: string[]
): Promise<RepostResult> {
  await requireAdmin();

  const current = await getRepostStatusAction();
  if (current.state === "posting" && Date.now() - (current.startedAt ?? 0) < 20 * 60 * 1000) {
    return { ok: false, error: "A video is already being posted. Wait for it to finish." };
  }

  const caption = captionRaw.trim().slice(0, 2200);
  if (!caption) return { ok: false, error: "Add a caption first." };

  const collaborators: string[] = [];
  for (const raw of collaboratorsRaw) {
    if (!raw.trim()) continue;
    const url = normalizeInstagramInput(raw);
    const handle = url ? extractInstagramHandle(url) : null;
    if (!handle) return { ok: false, error: `"${raw.trim()}" doesn't look like an Instagram handle.` };
    if (!collaborators.includes(handle)) collaborators.push(handle);
  }
  if (collaborators.length > 3) return { ok: false, error: "Instagram allows up to 3 collaborators on one post." };

  const video = await getOwnVideo(mediaId);
  if (!video) return { ok: false, error: "Couldn't find that video on the Instagram account." };
  if (!video.videoUrl) {
    return {
      ok: false,
      error:
        "Instagram doesn't share the file for this video (usually because it uses licensed music). It can't be reposted from here.",
    };
  }

  const startedAt = Date.now();
  await writeStatus({ state: "posting", message: "Instagram is processing the video. This takes a few minutes.", startedAt });
  void (async () => {
    try {
      await postReel({ videoUrl: video.videoUrl as string, caption, collaborators });
      await writeStatus({ state: "done", message: "Posted to Instagram.", startedAt });
    } catch (err) {
      console.error("Library repost failed:", err);
      await writeStatus({ state: "failed", message: err instanceof Error ? err.message : String(err), startedAt });
    }
  })();
  return { ok: true };
}
