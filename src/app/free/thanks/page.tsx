import type { Metadata } from "next";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import ClearDraftOnMount from "../../submit/ClearDraftOnMount";

export const metadata: Metadata = {
  title: "Submission Received",
  robots: { index: false, follow: false },
};

export default function FreeThanksPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <ClearDraftOnMount />
      <SiteHeader />

      <main className="mx-auto w-full max-w-xl flex-1 px-6 py-16 text-center">
        <h1 className="font-display text-3xl font-bold text-ink sm:text-4xl">Got it!</h1>
        <p className="mt-4 text-[17px] leading-relaxed text-zinc-700">
          Your article is being written. Check your email in the next few minutes for a link to
          review and approve it. If you don&rsquo;t see it, look in your spam or promotions folder.
        </p>
        <Link
          href="/"
          className="mt-10 inline-block rounded-full bg-brand px-6 py-2.5 font-medium text-white hover:bg-brand-dark"
        >
          Back to ThisIzATL
        </Link>
      </main>

      <SiteFooter />
    </div>
  );
}
