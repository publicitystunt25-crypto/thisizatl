import type { Metadata } from "next";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import SubmitForm from "../submit/SubmitForm";

export const metadata: Metadata = {
  title: "Free Write-Up",
  robots: { index: false, follow: false },
};

export default function FreeWriteUpPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main className="mx-auto w-full max-w-xl flex-1 px-6 py-12">
        <h1 className="font-display text-3xl font-bold text-ink sm:text-4xl">
          Your Free Christmas Write-Up
        </h1>
        <p className="mt-3 text-[16px] leading-relaxed text-zinc-600">
          Tell us about your music, project or event below and we&rsquo;ll write it up for
          thisizatl.com. Within minutes of submitting, your article is emailed to you to
          review. Nothing goes live until you approve it. Free for the first 10 people,
          offer ends Dec 31.
        </p>

        <SubmitForm promo />
      </main>

      <SiteFooter />
    </div>
  );
}
