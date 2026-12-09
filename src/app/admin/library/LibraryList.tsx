"use client";

import { useEffect, useState } from "react";
import { getRepostStatusAction, type RepostStatus } from "./actions";
import LibraryCard from "./LibraryCard";
import type { OwnVideo } from "@/lib/igLibrary";

export default function LibraryList({ videos }: { videos: OwnVideo[] }) {
  const [status, setStatus] = useState<RepostStatus>({ state: "idle", message: "" });
  const [polling, setPolling] = useState(false);

  // Show where a repost stands: once on load (in case one is running), then
  // every few seconds while one is.
  useEffect(() => {
    let stopped = false;
    const check = async () => {
      const s = await getRepostStatusAction().catch(() => null);
      if (stopped || !s) return;
      setStatus(s);
      setPolling(s.state === "posting");
    };
    void check();
    if (!polling) return () => { stopped = true; };
    const timer = setInterval(check, 6000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [polling]);

  const busy = status.state === "posting";

  return (
    <>
      {status.state !== "idle" && (
        <div
          className={`mt-6 rounded-xl border p-4 text-sm ${
            status.state === "done"
              ? "border-green-300 bg-green-50 text-green-800"
              : status.state === "failed"
                ? "border-red-300 bg-red-50 text-red-700"
                : "border-zinc-300 bg-white text-zinc-700"
          }`}
        >
          {status.message}
        </div>
      )}
      <div className="mt-6 space-y-4">
        {videos.map((v) => (
          <LibraryCard
            key={v.id}
            video={v}
            busy={busy}
            onStarted={() => {
              setStatus({ state: "posting", message: "Instagram is processing the video. This takes a few minutes." });
              setPolling(true);
            }}
          />
        ))}
      </div>
    </>
  );
}
