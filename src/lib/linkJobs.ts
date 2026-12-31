import { pool } from "./db";

// "Paste a link" posts. The admin page adds a row; the helper on the owner's PC
// (scripts/link-worker.mjs) downloads the video, brands it and marks it ready;
// the server posts it to Instagram once the owner presses Post.
export interface LinkJob {
  id: number;
  url: string;
  custom_caption: string | null;
  custom_headline: string | null;
  status: "queued" | "working" | "ready" | "posting" | "posted" | "failed" | "removed";
  headline: string | null;
  caption: string | null;
  note: string | null;
  video_url: string | null;
  video_public_id: string | null;
  cover_url: string | null;
  error: string | null;
  added_by: string | null;
  created_at: string;
}

let ready: Promise<unknown> | null = null;
function init() {
  ready ??= pool
    .query(
      `CREATE TABLE IF NOT EXISTS link_jobs (
         id SERIAL PRIMARY KEY,
         url TEXT NOT NULL,
         custom_caption TEXT,
         custom_headline TEXT,
         status TEXT NOT NULL DEFAULT 'queued',
         headline TEXT,
         caption TEXT,
         note TEXT,
         video_url TEXT,
         video_public_id TEXT,
         cover_url TEXT,
         error TEXT,
         ig_media_id TEXT,
         created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
         updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
       );
       CREATE TABLE IF NOT EXISTS link_worker (id INT PRIMARY KEY, seen_at TIMESTAMPTZ NOT NULL);
       ALTER TABLE link_jobs ADD COLUMN IF NOT EXISTS added_by TEXT`
    )
    .catch((err) => {
      ready = null;
      throw err;
    });
  return ready;
}

// Keep in step with HOSTS in scripts/link-worker.mjs.
const HOSTS = ["instagram.com", "tiktok.com", "youtube.com", "youtu.be", "facebook.com", "fb.watch", "x.com", "twitter.com"];

export function parseLinkInput(urlRaw: string, caption: string, headline: string) {
  // Phones often share "some text https://..." so take the link out of it.
  const url = urlRaw.match(/https:\/\/\S+/)?.[0];
  let host = "";
  try {
    host = new URL(url ?? "").hostname.toLowerCase();
  } catch {}
  if (!url || !HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) {
    return { ok: false as const, error: "Paste an Instagram, TikTok, YouTube, Facebook or X link." };
  }
  return {
    ok: true as const,
    url,
    caption: caption.trim().slice(0, 2200) || null,
    headline: headline.replace(/\s+/g, " ").trim().slice(0, 60) || null,
  };
}

export async function addLinkJob(
  url: string,
  caption: string | null,
  headline: string | null,
  addedBy: string | null = null
): Promise<void> {
  await init();
  await pool.query(
    `INSERT INTO link_jobs (url, custom_caption, custom_headline, added_by) VALUES ($1, $2, $3, $4)`,
    [url, caption, headline, addedBy]
  );
}

// With a name, only the links that person added.
export async function listLinkJobs(addedBy: string | null = null): Promise<LinkJob[]> {
  await init();
  const res = await pool.query<LinkJob>(
    `SELECT * FROM link_jobs WHERE status <> 'removed' AND ($1::text IS NULL OR added_by = $1) ORDER BY id DESC LIMIT 30`,
    [addedBy]
  );
  return res.rows;
}

export async function isLinkWorkerOnline(): Promise<boolean> {
  await init();
  const res = await pool.query(`SELECT 1 FROM link_worker WHERE seen_at > now() - interval '2 minutes'`);
  return (res.rowCount ?? 0) > 0;
}

// Only one caller gets the row, so a double tap can't post the same video twice.
export async function claimLinkJobForPosting(id: number, caption: string): Promise<LinkJob | null> {
  await init();
  const res = await pool.query<LinkJob>(
    `UPDATE link_jobs SET status = 'posting', caption = $2, error = NULL, updated_at = now()
     WHERE id = $1 AND status IN ('ready', 'failed') AND video_url IS NOT NULL
     RETURNING *`,
    [id, caption]
  );
  return res.rows[0] ?? null;
}

export async function finishLinkJob(id: number, result: { mediaId: string } | { error: string }): Promise<void> {
  await init();
  if ("mediaId" in result) {
    await pool.query(
      `UPDATE link_jobs SET status = 'posted', ig_media_id = $2, updated_at = now() WHERE id = $1`,
      [id, result.mediaId]
    );
  } else {
    await pool.query(`UPDATE link_jobs SET status = 'failed', error = $2, updated_at = now() WHERE id = $1`, [
      id,
      result.error.slice(0, 1000),
    ]);
  }
}

// Sends a finished video back to the PC with new words on it. The caption as it
// stands is kept.
export async function remakeLinkJob(id: number, headline: string, caption: string | null): Promise<boolean> {
  await init();
  const res = await pool.query(
    `UPDATE link_jobs SET status = 'queued', custom_headline = $2, custom_caption = $3, error = NULL, updated_at = now()
     WHERE id = $1 AND status IN ('ready', 'failed')`,
    [id, headline, caption]
  );
  return (res.rowCount ?? 0) > 0;
}

export async function saveLinkCaption(id: number, caption: string): Promise<boolean> {
  await init();
  const res = await pool.query(
    `UPDATE link_jobs SET caption = $2, updated_at = now() WHERE id = $1 AND status IN ('ready', 'failed')`,
    [id, caption]
  );
  return (res.rowCount ?? 0) > 0;
}

export async function isLinkJobAddedBy(id: number, name: string): Promise<boolean> {
  await init();
  const res = await pool.query(`SELECT 1 FROM link_jobs WHERE id = $1 AND added_by = $2`, [id, name]);
  return (res.rowCount ?? 0) > 0;
}

export async function removeLinkJob(id: number): Promise<void> {
  await init();
  await pool.query(`UPDATE link_jobs SET status = 'removed' WHERE id = $1 AND status <> 'posting'`, [id]);
}
