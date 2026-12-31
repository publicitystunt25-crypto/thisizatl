"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addLinkAction } from "./actions";

const input = "w-full rounded-lg border border-zinc-300 px-3 py-2 text-base focus:border-brand focus:outline-none";

export default function LinkForm({
  refresh,
  add = addLinkAction,
}: {
  refresh: boolean;
  add?: typeof addLinkAction;
}) {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [custom, setCustom] = useState(false);
  const [caption, setCaption] = useState("");
  const [headline, setHeadline] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  // Keeps the cards up to date while something is being made or posted.
  useEffect(() => {
    if (!refresh) return;
    const timer = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(timer);
  }, [refresh, router]);

  return (
    <form
      className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4"
      onSubmit={(e) => {
        e.preventDefault();
        setError("");
        start(async () => {
          const result = await add(url, custom ? caption : "", custom ? headline : "");
          if (!result.ok) return setError(result.error);
          setUrl("");
          setCaption("");
          setHeadline("");
          setCustom(false);
        });
      }}
    >
      <input className={input} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Paste the link here" />
      <label className="flex items-center gap-2 text-sm text-zinc-700">
        <input type="checkbox" checked={custom} onChange={(e) => setCustom(e.target.checked)} />
        I want to write my own caption
      </label>
      {custom && (
        <>
          <textarea
            className={input}
            rows={4}
            maxLength={2200}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Your caption (used exactly as you type it)"
          />
          <input
            className={input}
            maxLength={60}
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
            placeholder="Headline on the video (optional)"
          />
        </>
      )}
      {error && <p className="text-sm text-red-700">{error}</p>}
      <button
        type="submit"
        disabled={pending || !url.trim()}
        className="w-full rounded-full bg-brand px-5 py-3 font-medium text-white disabled:opacity-50"
      >
        {pending ? "Sending…" : "Make the post"}
      </button>
    </form>
  );
}
