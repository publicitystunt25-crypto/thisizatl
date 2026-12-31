"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { addLinkJob, parseLinkInput } from "@/lib/linkJobs";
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

// Adds a link to be made into a video. This page can't post anything.
export async function addAction(url: string, caption: string, headline: string) {
  if (!(await isSignedIn())) return { ok: false as const, error: "Please sign in again." };
  const link = parseLinkInput(url, caption, headline);
  if (!link.ok) return link;
  await addLinkJob(link.url, link.caption, link.headline, NAME);
  revalidatePath("/francois");
  return { ok: true as const };
}
