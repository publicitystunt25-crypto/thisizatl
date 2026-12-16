import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import ImagePostForm from "./ImagePostForm";

export const dynamic = "force-dynamic";

export default async function ImagePostPage() {
  await requireAdmin();
  return (
    <div className="min-h-screen bg-cream">
      <main className="mx-auto w-full max-w-2xl px-6 py-10">
        <Link href="/admin" className="text-sm text-brand-dark hover:underline">
          &larr; Back to admin
        </Link>
        <h1 className="mt-3 font-display text-3xl font-bold text-ink">Instagram image post</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-zinc-600">
          Post a flyer or photo straight to the ThisIzATL Instagram feed. Very tall or very wide pictures get black bars
          instead of being cropped.
        </p>
        <ImagePostForm />
      </main>
    </div>
  );
}
