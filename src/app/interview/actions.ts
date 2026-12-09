"use server";

import { timingSafeEqual } from "crypto";
import { cloudinaryConfig, createUploadSignature, fetchUploadedVideo } from "@/lib/cloudinary";
import { claimVideoSubmissionForPosting, getSetting, getVideoSubmission, insertVideoSubmission } from "@/lib/db";
import { runClipPost } from "@/lib/clipPosting";
import { extractInstagramHandle, normalizeInstagramInput } from "@/lib/social";
import { MAX_HEADLINE_LENGTH } from "@/lib/coverLayout";
import { CLIP_FOLDER } from "@/app/clip/limits";
import { ACCESS_CODE_KEY, MAX_INTERVIEW_BYTES, MAX_INTERVIEW_SECONDS } from "./limits";

// This page posts straight to the ThisIzATL Instagram with no admin step, so
// it is locked behind a code that only the correspondent has. Wrong guesses are
// capped per hour so the code can't be brute-forced (in-memory is fine: it's a
// single always-on server and a restart only resets the counter).
const FAILED_LIMIT_PER_HOUR = 15;
let failedAttempts: number[] = [];

async function codeIsValid(code: string): Promise<boolean> {
  const now = Date.now();
  failedAttempts = failedAttempts.filter((t) => now - t < 60 * 60 * 1000);
  if (failedAttempts.length >= FAILED_LIMIT_PER_HOUR) return false;

  const expected = (await getSetting(ACCESS_CODE_KEY)) ?? "";
  const given = code.trim();
  const ok =
    expected.length >= 6 &&
    given.length === expected.length &&
    timingSafeEqual(Buffer.from(expected.toLowerCase()), Buffer.from(given.toLowerCase()));
  if (!ok) failedAttempts.push(now);
  return ok;
}

const BAD_CODE = "That access code isn't right. Check it and try again.";

export type TicketResult =
  | { ok: true; cloudName: string; apiKey: string; timestamp: number; folder: string; signature: string }
  | { ok: false; error: string };

// Same signed browser-to-Cloudinary upload the public clip page uses, so the
// video never passes through this server's limited memory.
export async function getInterviewUploadTicket(code: string): Promise<TicketResult> {
  if (!(await codeIsValid(code))) return { ok: false, error: BAD_CODE };
  const config = cloudinaryConfig();
  if (!config) return { ok: false, error: "Video uploads aren't available right now." };
  const { timestamp, folder, signature } = createUploadSignature(config);
  return { ok: true, cloudName: config.cloudName, apiKey: config.apiKey, timestamp, folder, signature };
}

export type PostInterviewInput = {
  code: string;
  name: string;
  headline: string;
  caption: string;
  artist: string;
  extraCollabs: string[];
  publicId: string;
  company: string; // honeypot
};

export type PostInterviewResult = { ok: true; id: number } | { ok: false; error: string };

function toHandle(raw: string): string | null {
  const url = normalizeInstagramInput(raw);
  return url ? extractInstagramHandle(url) : null;
}

// Checks everything, then starts the Instagram post in the background and
// returns at once -- Instagram takes minutes to process a video, far longer
// than a web request may run -- so the page polls getInterviewStatus.
export async function postInterviewAction(input: PostInterviewInput): Promise<PostInterviewResult> {
  if (input.company.trim()) return { ok: false, error: "Something went wrong. Please try again." };
  if (!(await codeIsValid(input.code))) return { ok: false, error: BAD_CODE };

  const config = cloudinaryConfig();
  if (!config) return { ok: false, error: "Video uploads aren't available right now." };

  const name = input.name.replace(/\s+/g, " ").trim().slice(0, 120);
  if (!name) return { ok: false, error: "Please enter your name." };
  const headline = input.headline.replace(/\s+/g, " ").trim().slice(0, MAX_HEADLINE_LENGTH);
  if (!headline) return { ok: false, error: "Please write a title for the cover image." };
  const caption = input.caption.trim().slice(0, 2000);
  if (!caption) return { ok: false, error: "Please write a caption." };

  const artist = toHandle(input.artist);
  if (!artist) return { ok: false, error: "Add the artist's Instagram handle (like @artistname)." };

  // Instagram allows up to 3 collaborators; the artist is the first.
  const collaborators = [artist];
  for (const raw of input.extraCollabs) {
    if (!raw.trim()) continue;
    const handle = toHandle(raw);
    if (!handle) return { ok: false, error: `"${raw.trim()}" doesn't look like an Instagram handle.` };
    if (!collaborators.includes(handle)) collaborators.push(handle);
  }
  if (collaborators.length > 3) return { ok: false, error: "Instagram allows up to 3 collaborators on one post." };

  if (!input.publicId.startsWith(`${CLIP_FOLDER}/`) || input.publicId.includes("..")) {
    return { ok: false, error: "Something went wrong with the upload. Please try again." };
  }
  const video = await fetchUploadedVideo(config, input.publicId);
  if (!video) return { ok: false, error: "We couldn't find the uploaded video. Please try again." };
  if (video.bytes > MAX_INTERVIEW_BYTES) return { ok: false, error: "That video is too large." };
  if (video.duration != null && video.duration > MAX_INTERVIEW_SECONDS + 1) {
    return { ok: false, error: `Interviews need to be ${MAX_INTERVIEW_SECONDS} seconds or shorter.` };
  }

  // The artist is also tagged in the caption itself, not only invited as a collaborator.
  const mention = `@${artist}`;
  const finalCaption = caption.toLowerCase().includes(mention) ? caption : `${caption}\n\n${mention}`;

  const saved = await insertVideoSubmission({
    submitter_name: name,
    submitter_email: null,
    submitter_instagram: `https://www.instagram.com/${artist}`,
    caption,
    headline,
    video_public_id: input.publicId,
    video_url: video.secure_url,
    duration_seconds: video.duration,
    bytes: video.bytes,
  });
  if (!saved) return { ok: false, error: "That video was already sent." };

  const claimed = await claimVideoSubmissionForPosting(saved.id, headline, finalCaption.slice(0, 2200));
  if (!claimed) return { ok: false, error: "Couldn't start the post. Please try again." };

  void runClipPost(claimed.id, claimed.video_public_id, claimed.video_url, finalCaption.slice(0, 2200), collaborators, headline);
  return { ok: true, id: claimed.id };
}

export type InterviewStatus =
  | { ok: true; state: "posting" | "posted" | "failed"; error: string | null }
  | { ok: false; error: string };

export async function getInterviewStatus(code: string, id: number): Promise<InterviewStatus> {
  if (!(await codeIsValid(code))) return { ok: false, error: BAD_CODE };
  const sub = await getVideoSubmission(id);
  if (!sub) return { ok: false, error: "Not found." };
  const state = sub.status === "posted" ? "posted" : sub.status === "failed" ? "failed" : "posting";
  return { ok: true, state, error: sub.status === "failed" ? sub.error ?? null : null };
}
