"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { getInterviewStatus, getInterviewUploadTicket, postInterviewAction } from "./actions";
import { MAX_INTERVIEW_BYTES, MAX_INTERVIEW_SECONDS } from "./limits";
import CoverPreview from "@/app/clip/CoverPreview";
import { MAX_HEADLINE_LENGTH } from "@/lib/coverLayout";

const inputClasses =
  "mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-brand focus:outline-none";
const labelClasses = "block text-sm font-medium text-zinc-700";

type Phase = "idle" | "uploading" | "starting" | "posting" | "posted" | "failed";

const MAX_MB = Math.round(MAX_INTERVIEW_BYTES / (1024 * 1024));

function formatMB(bytes: number): string {
  return (bytes / (1024 * 1024)).toFixed(1);
}

// Reads the video's length in the browser so a too-long interview is turned
// away before a long upload. Resolves null if the browser can't read it (the
// server checks the real duration with Cloudinary regardless).
function readDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    const finish = (value: number | null) => {
      URL.revokeObjectURL(url);
      resolve(value);
    };
    const timer = setTimeout(() => finish(null), 4000);
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      clearTimeout(timer);
      finish(Number.isFinite(video.duration) ? video.duration : null);
    };
    video.onerror = () => {
      clearTimeout(timer);
      finish(null);
    };
    video.src = url;
  });
}

function uploadToCloudinary(
  file: File,
  ticket: { cloudName: string; apiKey: string; timestamp: number; folder: string; signature: string },
  onProgress: (percent: number) => void
): Promise<string> {
  return new Promise((resolve, reject) => {
    const body = new FormData();
    body.append("file", file);
    body.append("api_key", ticket.apiKey);
    body.append("timestamp", String(ticket.timestamp));
    body.append("folder", ticket.folder);
    body.append("signature", ticket.signature);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", `https://api.cloudinary.com/v1_1/${ticket.cloudName}/video/upload`);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300 && data.public_id) resolve(data.public_id as string);
        else reject(new Error(data?.error?.message || "The upload didn't go through."));
      } catch {
        reject(new Error("The upload didn't go through."));
      }
    };
    xhr.onerror = () => reject(new Error("The upload was interrupted. Check your connection and try again."));
    xhr.send(body);
  });
}

// The remembered access code lives in this browser's localStorage, read through
// useSyncExternalStore so the page renders the same on the server and then
// switches to the saved state. Everything is wrapped in try/catch because
// storage can be blocked (private windows); the code just gets typed again then.
const CODE_KEY = "interview_access_code";
const codeListeners = new Set<() => void>();

function subscribeSavedCode(listener: () => void): () => void {
  codeListeners.add(listener);
  return () => codeListeners.delete(listener);
}

function readSavedCode(): string {
  try {
    return localStorage.getItem(CODE_KEY) ?? "";
  } catch {
    return "";
  }
}

function writeSavedCode(value: string | null) {
  try {
    if (value) localStorage.setItem(CODE_KEY, value);
    else localStorage.removeItem(CODE_KEY);
  } catch {
    // storage blocked -- nothing to remember
  }
  codeListeners.forEach((l) => l());
}

export default function InterviewForm() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [submissionId, setSubmissionId] = useState<number | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const [typedCode, setTypedCode] = useState("");
  // The code she typed on an earlier visit, remembered on this device so she
  // only enters it once.
  const savedCode = useSyncExternalStore(subscribeSavedCode, readSavedCode, () => "");
  const code = (typedCode || savedCode).trim();
  const [name, setName] = useState("");
  const [headline, setHeadline] = useState("");
  const [artist, setArtist] = useState("");
  const [extra1, setExtra1] = useState("");
  const [extra2, setExtra2] = useState("");
  const [caption, setCaption] = useState("");
  const [company, setCompany] = useState("");

  const busy = phase === "uploading" || phase === "starting" || phase === "posting";

  // After the post starts, ask the server how it's going until it's done.
  useEffect(() => {
    if (phase !== "posting" || submissionId == null) return;
    let stopped = false;
    const check = async () => {
      const res = await getInterviewStatus(code, submissionId).catch(() => null);
      if (stopped || !res || !res.ok) return;
      if (res.state === "posted") setPhase("posted");
      else if (res.state === "failed") {
        setFailure(res.error);
        setPhase("failed");
      }
    };
    const timer = setInterval(check, 8000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [phase, submissionId, code]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const video = fileRef.current?.files?.[0];
    if (!video) return setError("Please choose the interview video.");
    if (!video.type.startsWith("video/")) return setError("That file isn't a video.");
    if (video.size > MAX_INTERVIEW_BYTES) {
      return setError(`That video is ${formatMB(video.size)}MB -- please compress it to under ${MAX_MB}MB.`);
    }
    const duration = await readDuration(video);
    if (duration != null && duration > MAX_INTERVIEW_SECONDS + 1) {
      return setError(`That video is ${Math.round(duration)} seconds -- please trim it to ${MAX_INTERVIEW_SECONDS} seconds or less.`);
    }
    if (
      !window.confirm(
        "This posts to the ThisIzATL Instagram right away and invites the artist as a collaborator. Post it now?"
      )
    ) {
      return;
    }

    try {
      setPhase("uploading");
      setProgress(0);
      const ticket = await getInterviewUploadTicket(code);
      if (!ticket.ok) {
        // A remembered code that no longer works (it was changed) is forgotten, so the box comes back.
        if (savedCode) writeSavedCode(null);
        throw new Error(ticket.error);
      }
      // The code was accepted, so remember it for next time.
      writeSavedCode(code);
      const publicId = await uploadToCloudinary(video, ticket, setProgress);

      setPhase("starting");
      const result = await postInterviewAction({
        code,
        name,
        headline,
        caption,
        artist,
        extraCollabs: [extra1, extra2],
        publicId,
        company,
      });
      if (!result.ok) throw new Error(result.error);
      setSubmissionId(result.id);
      setPhase("posting");
    } catch (err) {
      setPhase("idle");
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    }
  }

  function reset() {
    setPhase("idle");
    setError(null);
    setFailure(null);
    setSubmissionId(null);
    setFile(null);
    setFileName(null);
    setHeadline("");
    setArtist("");
    setExtra1("");
    setExtra2("");
    setCaption("");
    if (fileRef.current) fileRef.current.value = "";
  }

  if (phase === "posting") {
    return (
      <div className="mt-8 rounded-xl border border-zinc-300 bg-white p-6 text-sm text-zinc-700">
        <p className="font-medium text-ink">Your interview is being posted to Instagram&hellip;</p>
        <p className="mt-1">
          This takes a few minutes while Instagram processes the video. You can keep this page open and it will update
          when it&rsquo;s live.
        </p>
      </div>
    );
  }

  if (phase === "posted") {
    return (
      <div className="mt-8 rounded-xl border border-green-300 bg-green-50 p-6 text-sm text-green-800">
        <p className="font-medium">It&rsquo;s live on the ThisIzATL Instagram!</p>
        <p className="mt-1">The artist was invited as a collaborator and tagged in the caption.</p>
        <button type="button" onClick={reset} className="mt-3 font-medium text-green-900 underline">
          Post another interview
        </button>
      </div>
    );
  }

  if (phase === "failed") {
    return (
      <div className="mt-8 rounded-xl border border-red-300 bg-red-50 p-6 text-sm text-red-700">
        <p className="font-medium">Instagram didn&rsquo;t take it.</p>
        {failure && <p className="mt-1 break-words">{failure}</p>}
        <p className="mt-1">Nothing was posted. Try again, or let the ThisIzATL team know.</p>
        <button type="button" onClick={reset} className="mt-3 font-medium text-red-900 underline">
          Start over
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mt-8 space-y-5">
      <input
        type="text"
        tabIndex={-1}
        autoComplete="off"
        value={company}
        onChange={(e) => setCompany(e.target.value)}
        className="absolute left-[-9999px] h-0 w-0 opacity-0"
        aria-hidden="true"
      />

      {savedCode ? (
        <p className="text-xs text-zinc-500">
          Access code saved on this device.{" "}
          <button type="button" onClick={() => writeSavedCode(null)} className="underline">
            Use a different code
          </button>
        </p>
      ) : (
        <div>
          <label className={labelClasses}>Access code</label>
          <input
            type="text"
            required
            autoComplete="off"
            value={typedCode}
            onChange={(e) => setTypedCode(e.target.value)}
            disabled={busy}
            className={inputClasses}
          />
          <p className="mt-1 text-xs text-zinc-400">
            The code ThisIzATL gave you. You only need to type it once on this device.
          </p>
        </div>
      )}

      <div>
        <label className={labelClasses}>Interview video</label>
        <input
          ref={fileRef}
          type="file"
          accept="video/*"
          required
          disabled={busy}
          onChange={(e) => {
            setFileName(e.target.files?.[0]?.name ?? null);
            setFile(e.target.files?.[0] ?? null);
          }}
          className="mt-1 block w-full text-sm text-zinc-600 file:mr-3 file:rounded-full file:border-0 file:bg-brand file:px-4 file:py-2 file:text-sm file:font-medium file:text-white hover:file:bg-brand-dark"
        />
        <p className="mt-1 text-xs text-zinc-400">
          Up to {MAX_INTERVIEW_SECONDS} seconds and {MAX_MB}MB. Vertical videos work best.
          {fileName ? ` Selected: ${fileName}` : ""}
        </p>
      </div>

      <div>
        <label className={labelClasses}>Title on the cover image</label>
        <input
          type="text"
          required
          maxLength={MAX_HEADLINE_LENGTH}
          placeholder="Short and punchy, like a magazine headline"
          value={headline}
          onChange={(e) => setHeadline(e.target.value)}
          disabled={busy}
          className={inputClasses}
        />
        <p className="mt-1 text-xs text-zinc-400">
          This is printed over the cover image of the Instagram post. Up to {MAX_HEADLINE_LENGTH} characters.
        </p>
        <div className="mt-3">
          <CoverPreview file={file} headline={headline} />
        </div>
      </div>

      <div>
        <label className={labelClasses}>Artist&rsquo;s Instagram (collab + mention)</label>
        <input
          type="text"
          required
          maxLength={200}
          placeholder="@artistname"
          value={artist}
          onChange={(e) => setArtist(e.target.value)}
          disabled={busy}
          className={inputClasses}
        />
        <p className="mt-1 text-xs text-zinc-400">
          They&rsquo;re invited as a collaborator on the post and tagged in the caption.
        </p>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label className={labelClasses}>Another collaborator (optional)</label>
          <input
            type="text"
            maxLength={200}
            placeholder="@handle"
            value={extra1}
            onChange={(e) => setExtra1(e.target.value)}
            disabled={busy}
            className={inputClasses}
          />
        </div>
        <div>
          <label className={labelClasses}>Another collaborator (optional)</label>
          <input
            type="text"
            maxLength={200}
            placeholder="@handle"
            value={extra2}
            onChange={(e) => setExtra2(e.target.value)}
            disabled={busy}
            className={inputClasses}
          />
        </div>
      </div>

      <div>
        <label className={labelClasses}>Caption</label>
        <textarea
          required
          rows={5}
          maxLength={2000}
          placeholder="Who you talked to, where, and what they said."
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          disabled={busy}
          className={inputClasses}
        />
      </div>

      <div>
        <label className={labelClasses}>Your name</label>
        <input
          type="text"
          required
          maxLength={120}
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={busy}
          className={inputClasses}
        />
      </div>

      {phase === "uploading" && (
        <div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-200">
            <div className="h-full bg-brand transition-all" style={{ width: `${progress}%` }} />
          </div>
          <p className="mt-1 text-xs text-zinc-500">Uploading&hellip; {progress}% (keep this page open)</p>
        </div>
      )}
      {phase === "starting" && <p className="text-xs text-zinc-500">Sending it to Instagram&hellip;</p>}

      {error && <p className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <button
        type="submit"
        disabled={busy}
        className="w-full rounded-full bg-brand py-3 font-medium text-white hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-60"
      >
        {busy ? "Working… please keep this page open" : "Post to Instagram"}
      </button>
    </form>
  );
}
