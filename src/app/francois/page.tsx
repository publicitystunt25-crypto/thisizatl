import { listLinkJobs } from "@/lib/linkJobs";
import LinkForm from "../admin/link/LinkForm";
import { addAction, signInAction } from "./actions";
import { NAME, isSignedIn } from "./session";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

const LABEL: Record<string, string> = {
  queued: "Waiting…",
  working: "Making the video… (a few minutes)",
  ready: "Ready. Waiting to be posted.",
  posting: "Posting…",
  posted: "Posted to Instagram",
  failed: "Didn't work",
};

const input = "w-full rounded-lg border border-zinc-300 px-3 py-2 text-base focus:border-brand focus:outline-none";

export default async function FrancoisPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (!(await isSignedIn())) {
    const { error } = await searchParams;
    return (
      <main className="mx-auto max-w-sm space-y-4 px-6 py-16">
        <h1 className="font-display text-lg font-bold text-ink">Sign in</h1>
        <form action={signInAction} className="space-y-3">
          <input className={input} name="username" placeholder="Username" autoCapitalize="words" required />
          <input className={input} name="password" type="password" placeholder="Password" required />
          {error && <p className="text-sm text-red-700">Wrong username or password.</p>}
          <button type="submit" className="w-full rounded-full bg-brand px-5 py-3 font-medium text-white">
            Sign in
          </button>
        </form>
      </main>
    );
  }

  const jobs = await listLinkJobs(NAME);
  const busy = jobs.some((j) => j.status === "queued" || j.status === "working" || j.status === "posting");

  return (
    <main className="mx-auto max-w-xl space-y-5 px-4 py-6">
      <h1 className="font-display text-lg font-bold text-ink">Add a link</h1>
      <LinkForm refresh={busy} add={addAction} />
      {jobs.map((job) => (
        <div key={job.id} className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4">
          <p className="font-medium text-ink">{LABEL[job.status]}</p>
          {job.headline && <p className="text-sm font-semibold text-zinc-800">{job.headline}</p>}
          <p className="truncate text-xs text-zinc-500">{job.url}</p>
          {job.error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{job.error}</p>}
          {job.video_url && job.status === "ready" && (
            <>
              <video
                src={job.video_url}
                poster={job.cover_url ?? undefined}
                controls
                playsInline
                preload="none"
                className="mx-auto max-h-[480px] rounded-lg bg-black"
              />
              <p className="whitespace-pre-line text-sm text-zinc-700">{job.caption}</p>
            </>
          )}
        </div>
      ))}
    </main>
  );
}
