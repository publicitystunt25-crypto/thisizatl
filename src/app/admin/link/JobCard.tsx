"use client";

import { useState, useTransition } from "react";
import type { LinkJob } from "@/lib/linkJobs";
import { postLinkAction, remakeLinkAction, removeLinkAction, saveCaptionAction } from "./actions";

const LABEL: Record<LinkJob["status"], string> = {
  queued: "Waiting for your PC…",
  working: "Making the video… (a few minutes)",
  ready: "Ready. Watch it, then post.",
  posting: "Posting to Instagram…",
  posted: "Posted to Instagram",
  failed: "Didn't work",
  removed: "Removed",
};

const ADMIN = {
  post: postLinkAction,
  remake: remakeLinkAction,
  remove: removeLinkAction,
  saveCaption: saveCaptionAction,
};

export default function JobCard({ job, actions = ADMIN }: { job: LinkJob; actions?: typeof ADMIN }) {
  const [caption, setCaption] = useState(job.caption ?? "");
  const [headline, setHeadline] = useState(job.headline ?? "");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(job.caption ?? "");
  const [preview, setPreview] = useState(false);
  const [pending, start] = useTransition();
  const canPost = (job.status === "ready" || job.status === "failed") && !!job.video_url;

  return (
    <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4">
      <p className="font-medium text-ink">{LABEL[job.status]}</p>
      {job.added_by && <p className="text-xs font-medium text-brand">Added by {job.added_by}</p>}
      {job.headline && <p className="text-sm font-semibold text-zinc-800">{job.headline}</p>}
      <a href={job.url} target="_blank" rel="noreferrer" className="block truncate text-xs text-zinc-500 underline">
        {job.url}
      </a>
      {job.note && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">{job.note}</p>}
      {job.error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{job.error}</p>}
      {canPost && (
        <>
          <video
            src={job.video_url!}
            poster={job.cover_url ?? undefined}
            controls
            playsInline
            preload="none"
            className="mx-auto max-h-[480px] rounded-lg bg-black"
          />
          <label className="block text-sm font-medium text-zinc-700">
            Words on the video
            <input
              maxLength={60}
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-base font-normal"
            />
          </label>
          <button
            type="button"
            disabled={pending || !headline.trim() || headline.trim() === job.headline}
            onClick={() =>
              start(async () => {
                const result = await actions.remake(job.id, headline, caption);
                if (!result.ok) setError(result.error);
              })
            }
            className="rounded-full border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 disabled:opacity-50"
          >
            Remake video with these words
          </button>
          <p className="text-sm font-medium text-zinc-700">Caption (type to change it)</p>
          <textarea
            aria-label="Caption"
            rows={6}
            maxLength={2200}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-base"
          />
          <button
            type="button"
            disabled={pending || !caption.trim() || caption === saved}
            onClick={() =>
              start(async () => {
                const result = await actions.saveCaption(job.id, caption);
                if (result.ok) {
                  setSaved(caption);
                  setPreview(true);
                }
                setError(result.ok ? "" : result.error);
              })
            }
            className="rounded-full border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 disabled:opacity-50"
          >
            {caption === saved ? "Caption saved" : "Save caption"}
          </button>
          <button type="button" onClick={() => setPreview(!preview)} className="ml-3 text-sm font-medium text-brand">
            {preview ? "Hide preview" : "Preview post"}
          </button>
          {preview && (
            <div className="overflow-hidden rounded-xl border border-zinc-300 bg-white">
              <p className="px-3 py-2 text-sm font-semibold text-ink">thisizatl</p>
              <video
                src={job.video_url!}
                poster={job.cover_url ?? undefined}
                controls
                playsInline
                preload="none"
                className="max-h-[560px] w-full bg-black"
              />
              <p className="whitespace-pre-line break-words px-3 py-2 text-sm text-zinc-800">
                <span className="font-semibold">thisizatl</span> {saved}
              </p>
            </div>
          )}
        </>
      )}
      {error && <p className="text-sm text-red-700">{error}</p>}
      <div className="flex items-center gap-4">
        {canPost && (
          <button
            type="button"
            disabled={pending || !caption.trim()}
            onClick={() => {
              if (!window.confirm("Post this to Instagram now?")) return;
              start(async () => {
                const result = await actions.post(job.id, caption);
                if (!result.ok) setError(result.error);
              });
            }}
            className="rounded-full bg-green-700 px-5 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            Post to Instagram
          </button>
        )}
        {job.status !== "posting" && (
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              const sure =
                job.status === "posted"
                  ? "Delete this from the list? It stays on Instagram."
                  : "Delete this video?";
              if (window.confirm(sure)) start(() => actions.remove(job.id));
            }}
            className="text-sm font-medium text-red-600"
          >
            Delete
          </button>
        )}
      </div>
    </div>
  );
}
