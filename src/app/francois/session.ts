import { cookies } from "next/headers";
import { expectedWriterToken } from "@/lib/auth";

export const NAME = "Francois";
export const COOKIE = "francois_session";

// The password is set as FRANCOIS_PASSWORD on the server. Without it nobody can sign in.
export const token = (password: string) => expectedWriterToken(`links:${NAME}`, password);

export async function isSignedIn(): Promise<boolean> {
  const password = process.env.FRANCOIS_PASSWORD;
  const cookie = (await cookies()).get(COOKIE)?.value;
  return !!password && cookie === (await token(password));
}
