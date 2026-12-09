import Link from "next/link";
import { listOwnVideos, type OwnVideo } from "@/lib/igLibrary";
import LibraryList from "./LibraryList";

export const dynamic = "force-dynamic";

export default async function LibraryPage() {
  let videos: OwnVideo[] = [];
  let error: string | null = null;
  try {
    videos = await listOwnVideos();
  } catch (err) {
    error = err instanceof Error ? err.message : "Couldn't load the videos.";
  }

  return (
    <div className="min-h-screen bg-cream">
      <main className="mx-auto w-full max-w-2xl px-6 py-10">
        <Link href="/admin" className="text-sm text-brand-dark hover:underline">
          &larr; Back to admin
        </Link>
        <h1 className="mt-3 font-display text-3xl font-bold text-ink">Instagram video library</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-zinc-600">
          The videos and Reels already posted on the ThisIzATL Instagram. Pick one to post again as a new Reel, with a new
          caption and collaborators if you like. Instagram doesn&rsquo;t share a video&rsquo;s file when it uses licensed
          music, so a few may not be repostable.
        </p>

        {error ? (
          <p className="mt-6 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-700">{error}</p>
        ) : videos.length === 0 ? (
          <p className="mt-6 rounded-xl border border-zinc-200 bg-white p-4 text-sm text-zinc-600">No videos found.</p>
        ) : (
          <LibraryList videos={videos} />
        )}
      </main>
    </div>
  );
}
