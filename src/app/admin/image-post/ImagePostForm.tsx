"use client";

import { useActionState } from "react";
import { postImageAction, type ImagePostState } from "./actions";

const field = "mt-1 w-full rounded-lg border border-zinc-300 bg-white p-3 text-[15px]";

export default function ImagePostForm() {
  const [state, action, pending] = useActionState<ImagePostState, FormData>(postImageAction, null);
  return (
    <form action={action} className="mt-6 space-y-4">
      <label className="block text-sm font-medium text-ink">
        Picture (choose 2 to 10 for a swipe post, shown in the order picked)
        <input type="file" name="image" accept="image/*" multiple required className={field} />
      </label>
      <label className="block text-sm font-medium text-ink">
        Caption
        <textarea name="caption" rows={8} maxLength={2200} required className={field} />
      </label>
      <label className="block text-sm font-medium text-ink">
        Collaborators (up to 3 handles)
        <input name="collabs" className={field} placeholder="@name, @name" />
      </label>
      <button
        type="submit"
        disabled={pending || state?.ok === true}
        className="rounded-full bg-brand px-5 py-2 text-sm font-semibold text-white disabled:opacity-50"
      >
        {pending ? "Posting\u2026" : "Post to Instagram"}
      </button>
      {state && <p className={state.ok ? "text-sm text-green-700" : "text-sm text-red-700"}>{state.message}</p>}
    </form>
  );
}
