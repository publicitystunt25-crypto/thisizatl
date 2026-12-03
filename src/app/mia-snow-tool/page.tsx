import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: { absolute: "Mia Snow Channel Tool" },
  description:
    "A private tool for managing and scheduling videos on the Mia Snow YouTube channel.",
};

export default function MiaSnowToolPage() {
  return (
    <div className="flex min-h-screen flex-col">

      <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-12">
        <h1 className="font-display text-3xl font-bold text-ink sm:text-4xl">
          Mia Snow Channel Tool
        </h1>
        <p className="mt-2 text-sm text-zinc-500">Last updated: December 3, 2026</p>

        <div className="mt-8 space-y-8 text-[16px] leading-relaxed text-zinc-800">
          <p>
            The Mia Snow Channel Tool is a private tool for managing and
            scheduling videos on the Mia Snow YouTube channel.
          </p>

          <section>
            <h2 className="font-display text-xl font-bold text-ink">
              What it does
            </h2>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Uploads videos to the Mia Snow YouTube channel;</li>
              <li>Schedules when those videos are published;</li>
              <li>Reads the channel&rsquo;s own analytics.</li>
            </ul>
          </section>

          <section>
            <h2 className="font-display text-xl font-bold text-ink">
              Who it is for
            </h2>
            <p className="mt-2">
              The tool runs on the channel manager&rsquo;s own computer. It is
              not a public service, it has no public sign-ups, and it is not
              offered to anyone else. It only works with the Google account of
              the person who manages the Mia Snow channel.
            </p>
          </section>

          <section>
            <h2 className="font-display text-xl font-bold text-ink">
              Policies
            </h2>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>
                <Link
                  href="/mia-snow-tool/privacy"
                  className="text-brand-dark hover:underline"
                >
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link
                  href="/mia-snow-tool/terms"
                  className="text-brand-dark hover:underline"
                >
                  Terms of Service
                </Link>
              </li>
            </ul>
          </section>

          <section>
            <h2 className="font-display text-xl font-bold text-ink">Contact</h2>
            <p className="mt-2">
              Questions can be sent to{" "}
              <a
                href="mailto:info@thisizatl.com"
                className="text-brand-dark hover:underline"
              >
                info@thisizatl.com
              </a>
              .
            </p>
          </section>
        </div>
      </main>

    </div>
  );
}
