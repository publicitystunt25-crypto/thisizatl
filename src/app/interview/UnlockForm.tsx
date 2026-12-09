"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { unlockInterviewAction } from "./actions";

// Shown instead of the interview form until the right access code is entered.
// On success the server remembers this device, then the page reloads into the form.
export default function UnlockForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await unlockInterviewAction(code);
      if (res.ok) {
        router.refresh();
      } else {
        setError(res.error ?? "That access code isn’t right.");
        setBusy(false);
      }
    } catch {
      setError("Something went wrong. Please try again.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-8 space-y-5">
      <div>
        <label className="block text-sm font-medium text-zinc-700">Access code</label>
        <input
          type="password"
          required
          autoComplete="off"
          autoFocus
          value={code}
          onChange={(e) => setCode(e.target.value)}
          disabled={busy}
          className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-brand focus:outline-none"
        />
        <p className="mt-1 text-xs text-zinc-400">
          The code ThisIzATL gave you. You only need to enter it once on this device.
        </p>
      </div>

      {error && <p className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <button
        type="submit"
        disabled={busy}
        className="w-full rounded-full bg-brand py-3 font-medium text-white hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-60"
      >
        {busy ? "Checking…" : "Continue"}
      </button>
    </form>
  );
}
