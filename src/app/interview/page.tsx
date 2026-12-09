import type { Metadata } from "next";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { cloudinaryConfig } from "@/lib/cloudinary";
import { hasInterviewAccess } from "@/lib/interviewAccess";
import InterviewForm from "./InterviewForm";
import UnlockForm from "./UnlockForm";

export const metadata: Metadata = {
  title: "Post an Interview",
  description: "For ThisIzATL correspondents: post an interview video to Instagram.",
  robots: { index: false, follow: false },
};

// Reads env vars and the visitor's cookie at request time, so it can't be prerendered.
export const dynamic = "force-dynamic";

export default async function InterviewPage() {
  const unlocked = await hasInterviewAccess();
  const available = cloudinaryConfig() !== null;

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main className="mx-auto w-full max-w-xl flex-1 px-6 py-12">
        <h1 className="font-display text-3xl font-bold text-ink sm:text-4xl">Post an Interview</h1>

        {!unlocked ? (
          <>
            <p className="mt-3 text-[16px] leading-relaxed text-zinc-600">
              This page is for ThisIzATL correspondents. Enter your access code to continue.
            </p>
            <UnlockForm />
          </>
        ) : (
          <>
            <p className="mt-3 text-[16px] leading-relaxed text-zinc-600">
              Upload your interview video, add a title for the cover and a caption, and tag the artist. It goes up on the
              ThisIzATL Instagram only.
            </p>
            {available ? (
              <InterviewForm />
            ) : (
              <p className="mt-8 rounded-xl border border-zinc-200 bg-white p-5 text-sm text-zinc-600">
                Video uploads aren&rsquo;t available right now &mdash; check back soon.
              </p>
            )}
          </>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
