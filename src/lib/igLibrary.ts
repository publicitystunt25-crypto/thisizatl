import { getPageToken } from "@/lib/metaToken";
import { GRAPH_BASE } from "@/lib/social";

// The ThisIzATL Instagram account's own videos, read through Instagram's
// official connection (the same one used to post), so no login is needed.
export interface OwnVideo {
  id: string;
  caption: string;
  permalink: string;
  thumbnailUrl: string | null;
  videoUrl: string | null;
  postedAt: string;
}

type RawMedia = {
  id: string;
  media_type?: string;
  media_url?: string;
  thumbnail_url?: string;
  permalink?: string;
  caption?: string;
  timestamp?: string;
};

const FIELDS = "id,media_type,media_url,thumbnail_url,permalink,caption,timestamp";

function toVideo(m: RawMedia): OwnVideo {
  return {
    id: m.id,
    caption: m.caption ?? "",
    permalink: m.permalink ?? "",
    thumbnailUrl: m.thumbnail_url ?? null,
    videoUrl: m.media_url ?? null,
    postedAt: m.timestamp ?? "",
  };
}

// Newest first. Only videos and Reels (photos and carousels are skipped).
export async function listOwnVideos(limit = 60): Promise<OwnVideo[]> {
  const igUserId = process.env.IG_BUSINESS_ACCOUNT_ID;
  const token = await getPageToken();
  if (!igUserId || !token) throw new Error("Instagram isn't configured on the server.");

  const videos: OwnVideo[] = [];
  let next: string | null =
    `${GRAPH_BASE}/${igUserId}/media?fields=${FIELDS}&limit=50&access_token=${encodeURIComponent(token)}`;
  // A few pages is plenty; stop once there are enough videos.
  for (let page = 0; next && page < 4 && videos.length < limit; page++) {
    const res: Response = await fetch(next);
    if (!res.ok) throw new Error(`Instagram wouldn't list the videos: ${res.status} ${await res.text()}`);
    const data = (await res.json()) as { data?: RawMedia[]; paging?: { next?: string } };
    for (const m of data.data ?? []) {
      if (m.media_type === "VIDEO") videos.push(toVideo(m));
    }
    next = data.paging?.next ?? null;
  }
  return videos.slice(0, limit);
}

// One video, fetched fresh: the video address Instagram hands out expires, so
// a repost always asks again right before posting.
export async function getOwnVideo(id: string): Promise<OwnVideo | null> {
  const token = await getPageToken();
  if (!token || !/^\d+$/.test(id)) return null;
  const res = await fetch(`${GRAPH_BASE}/${id}?fields=${FIELDS}&access_token=${encodeURIComponent(token)}`);
  if (!res.ok) return null;
  const m = (await res.json()) as RawMedia;
  return m.media_type === "VIDEO" ? toVideo(m) : null;
}
