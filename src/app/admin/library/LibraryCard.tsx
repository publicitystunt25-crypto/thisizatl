"use client";

import { useState } from "react";
import { repostVideoAction } from "./actions";
import type { OwnVideo } from "@/lib/igLibrary";

const inputClasses =
  "mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-brand focus:outline-none";

export default function LibraryCard({ video, busy, onStarted }: { video: OwnVideo; busy: boolean; onStarted: () => void }) {
  const [open, setOpen] = useState(false);
  const [caption, setCaption] = useState(video.caption);
  const [c1, setC1] = useState("");
  const [c2, setC2] = useState("");
  const [c3, setC3] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function repost() {
    setError(null);
    if (!window.confirm("Post this video to the ThisIzATL Instagram again as a new Reel?")) return;
    setSending(true);
    const res = await repostVideoAction(video.id, caption, [c1, c2, c3]).catch(() => null);
    setSending(false);
    if (!res) return setError("Something went wrong. Please try again.");
    if (!res.ok) return setError(res.error);
    setOpen(false);
    onStarted();
  }

  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-4">
      <div className="flex gap-4">
        {video.thumbnailUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={video.thumbnailUrl} alt="" className="h-28 w-20 shrink-0 rounded-lg bg-zinc-100 object-cover" />
        ) : (
          <div className="h-28 w-20 shrink-0 rounded-lg bg-zinc-100" />
        )}
        <div className="min-w-0 flex-1">
          <p className="text-xs text-zinc-500">
            {video.postedAt ? new Date(video.postedAt).toLocaleDateString("en-US", { dateStyle: "medium" }) : ""}
            {video.permalink && (
              <>
                {" · "}
                <a href={video.permalink} target="_blank" rel="noopener noreferrer" className="text-brand-dark hover:underline">
                  View on Instagram
                </a>
              </>
            )}
          </p>
          <p className="mt-1 line-clamp-3 whitespace-pre-line text-sm text-zinc-800">{video.caption || "(no caption)"}</p>
          {!video.videoUrl && (
            <p className="mt-1 text-xs text-amber-700">Instagram doesn&rsquo;t share this video&rsquo;s file, so it can&rsquo;t be reposted here.</p>
          )}
          {video.videoUrl && !open && (
            <button
              type="button"
              onClick={() => setOpen(true)}
              disabled={busy}
              className="mt-2 rounded-full bg-brand px-4 py-1.5 text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-50"
            >
              Repost…
            </button>
          )}
        </div>
      </div>

      {open && (
        <div className="mt-4 space-y-3 border-t border-zinc-200 pt-4">
          <div>
            <label className="block text-sm font-medium text-zinc-700">Caption</label>
            <textarea rows={5} maxLength={2200} value={caption} onChange={(e) => setCaption(e.target.value)} className={inputClasses} />
          </div>
          <div>
            <label className="block text-sm font-medium text-zinc-700">Collaborators (optional, up to 3)</label>
            <div className="grid gap-2 sm:grid-cols-3">
              <input type="text" placeholder="@handle" value={c1} onChange={(e) => setC1(e.target.value)} className={inputClasses} />
              <input type="text" placeholder="@handle" value={c2} onChange={(e) => setC2(e.target.value)} className={inputClasses} />
              <input type="text" placeholder="@handle" value={c3} onChange={(e) => setC3(e.target.value)} className={inputClasses} />
            </div>
          </div>
          {error && <p className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          <div className="flex gap-3">
            <button
              type="button"
              onClick={repost}
              disabled={sending || busy}
              className="rounded-full bg-brand px-5 py-2 text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-50"
            >
              {sending ? "Starting…" : "Post to Instagram"}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="text-sm text-zinc-500 hover:underline">
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
