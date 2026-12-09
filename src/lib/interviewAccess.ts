import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { getSetting } from "@/lib/db";

// The /interview page posts straight to the ThisIzATL Instagram with no admin
// step, so the whole page (and every action behind it) is locked behind a code
// that only the correspondent has. Typing the right code sets a long-lived
// cookie on that device, so she only enters it once there.
export const INTERVIEW_COOKIE = "interview_access";
export const ACCESS_CODE_KEY = "interview_access_code";
const ONE_YEAR = 60 * 60 * 24 * 365;

// Wrong guesses are capped per hour so the code can't be brute-forced
// (in-memory is fine: it's a single always-on server and a restart only
// resets the counter).
const FAILED_LIMIT_PER_HOUR = 15;
let failedAttempts: number[] = [];

function sign(code: string): string {
  const key = process.env.ADMIN_PASSWORD || process.env.DATABASE_URL || "interview";
  return createHmac("sha256", key).update(`interview:${code.trim().toLowerCase()}`).digest("hex");
}

function same(a: string, b: string): boolean {
  return a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

async function currentCode(): Promise<string | null> {
  const code = ((await getSetting(ACCESS_CODE_KEY)) ?? "").trim();
  return code.length >= 6 ? code : null;
}

// True when this browser holds a cookie made from the CURRENT code, so changing
// the code locks out everyone who had the old one.
export async function hasInterviewAccess(): Promise<boolean> {
  const code = await currentCode();
  if (!code) return false;
  const cookie = (await cookies()).get(INTERVIEW_COOKIE)?.value;
  return !!cookie && same(cookie, sign(code));
}

export async function unlockInterview(given: string): Promise<boolean> {
  const now = Date.now();
  failedAttempts = failedAttempts.filter((t) => now - t < 60 * 60 * 1000);
  if (failedAttempts.length >= FAILED_LIMIT_PER_HOUR) return false;

  const code = await currentCode();
  if (!code || !same(sign(given), sign(code))) {
    failedAttempts.push(now);
    return false;
  }
  (await cookies()).set(INTERVIEW_COOKIE, sign(code), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: ONE_YEAR,
  });
  return true;
}
