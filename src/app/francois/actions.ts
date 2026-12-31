"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import {
  addLinkJob,
  isLinkJobAddedBy,
  parseLinkInput,
  remakeLinkJob,
  removeLinkJob,
  saveLinkCaption,
} from "@/lib/linkJobs";
import { startLinkPost } from "@/lib/linkPost";
import { COOKIE, NAME, isSignedIn, token } from "./session";

export async function signInAction(formData: FormData): Promise<void> {
  const password = process.env.FRANCOIS_PASSWORD;
  const username = String(formData.get("username") || "").trim();
  if (!password || username.toLowerCase() !== NAME.toLowerCase() || formData.get("password") !== password) {
    redirect("/francois?error=1");
  }
  (await cookies()).set(COOKIE, await token(password), {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/francois",
    maxAge: 60 * 60 * 24 * 30,
  });
  redirect("/francois");
}

// Adds a link to be made into a video. Everything below only touches links added here.
export async function addAction(url: string, caption: string, headline: string) {
  if (!(await isSignedIn())) return { ok: false as const, error: "Please sign in again." };
  const link = parseLinkInput(url, caption, headline);
  if (!link.ok) return link;
  await addLinkJob(link.url, link.caption, link.headline, NAME);
  revalidatePath("/francois");
  return { ok: true as const };
}

type Result = { ok: true } | { ok: false; error: string };
const GONE: Result = { ok: false, error: "This one is already posting or posted." };

async function mine(id: number): Promise<boolean> {
  return (await isSignedIn()) && (await isLinkJobAddedBy(id, NAME));
}

async function change(id: number, run: () => Promise<boolean>): Promise<Result> {
  if (!(await mine(id))) return { ok: false, error: "Please sign in again." };
  if (!(await run())) return GONE;
  revalidatePath("/francois");
  return { ok: true };
}

export async function postAction(id: number, captionRaw: string): Promise<Result> {
  const caption = captionRaw.trim().slice(0, 2200);
  if (!caption) return { ok: false, error: "Add a caption first." };
  return change(id, () => startLinkPost(id, caption));
}

export async function saveAction(id: number, captionRaw: string): Promise<Result> {
  const caption = captionRaw.trim().slice(0, 2200);
  if (!caption) return { ok: false, error: "Add a caption first." };
  return change(id, () => saveLinkCaption(id, caption));
}

export async function remakeAction(id: number, headlineRaw: string, caption: string): Promise<Result> {
  const headline = headlineRaw.replace(/\s+/g, " ").trim().slice(0, 60);
  if (!headline) return { ok: false, error: "Type the words for the video first." };
  return change(id, () => remakeLinkJob(id, headline, caption.trim().slice(0, 2200) || null));
}

export async function deleteAction(id: number): Promise<void> {
  if (!(await mine(id))) return;
  await removeLinkJob(id);
  revalidatePath("/francois");
}
