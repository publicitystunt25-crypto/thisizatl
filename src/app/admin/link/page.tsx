import Link from "next/link";
import { isLinkWorkerOnline, listLinkJobs } from "@/lib/linkJobs";
import LinkForm from "./LinkForm";
import JobCard from "./JobCard";

export const dynamic = "force-dynamic";

export default async function LinkPage() {
  const [jobs, online] = await Promise.all([listLinkJobs(), isLinkWorkerOnline()]);
  const busy = jobs.some((j) => j.status === "queued" || j.status === "working" || j.status === "posting");

  return (
    <div className="min-h-screen bg-cream">
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-xl items-center justify-between px-4 py-4">
          <span className="font-display text-lg font-bold text-ink">Paste a link</span>
          <Link href="/admin" className="text-sm text-zinc-500 hover:text-zinc-800">
            &larr; Back to admin
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-xl space-y-5 px-4 py-6">
        <p className={`text-sm font-medium ${online ? "text-green-700" : "text-red-700"}`}>
          {online
            ? "Your PC is on and ready."
            : "Your PC helper is offline. Links will wait here until the PC is on."}
        </p>
        <LinkForm refresh={busy} />
        {jobs.map((job) => (
          <JobCard key={`${job.id}-${job.status}`} job={job} />
        ))}
      </main>
    </div>
  );
}
