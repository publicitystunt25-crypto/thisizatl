import { claimLinkJobForPosting, finishLinkJob } from "./linkJobs";
import { postReel } from "./reels";

// Sends a finished link video to Instagram. Returns right away: Instagram can
// take minutes to process a video. False if it is already posting or posted.
export async function startLinkPost(id: number, caption: string): Promise<boolean> {
  const job = await claimLinkJobForPosting(id, caption);
  if (!job?.video_url) return false;

  void postReel({ videoUrl: job.video_url, coverUrl: job.cover_url ?? undefined, caption, collaborators: [] })
    .then((mediaId) => finishLinkJob(id, { mediaId }))
    .catch((err) => {
      console.error("Link post failed:", err);
      return finishLinkJob(id, { error: err instanceof Error ? err.message : String(err) });
    });
  return true;
}
