import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: { absolute: "Mia Snow Channel Tool Terms of Service" },
  description: "The terms for using the Mia Snow Channel Tool.",
};

export default function MiaSnowToolTermsPage() {
  return (
    <div className="flex min-h-screen flex-col">

      <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-12">
        <h1 className="font-display text-3xl font-bold text-ink sm:text-4xl">
          Mia Snow Channel Tool Terms of Service
        </h1>
        <p className="mt-2 text-sm text-zinc-500">Last updated: December 3, 2026</p>

        <div className="mt-8 space-y-8 text-[16px] leading-relaxed text-zinc-800">
          <p>
            These terms apply to the{" "}
            <Link href="/mia-snow-tool" className="text-brand-dark hover:underline">
              Mia Snow Channel Tool
            </Link>{" "}
            (the &ldquo;Tool&rdquo;). Using the Tool means you agree to them.
          </p>

          <section>
            <h2 className="font-display text-xl font-bold text-ink">
              1. Who May Use the Tool
            </h2>
            <p className="mt-2">
              The Tool is for the authorized manager of the Mia Snow YouTube
              channel only. It is not offered to the public.
            </p>
          </section>

          <section>
            <h2 className="font-display text-xl font-bold text-ink">
              2. YouTube and Google Terms
            </h2>
            <p className="mt-2">
              By using the Tool you also agree to the{" "}
              <a
                href="https://www.youtube.com/t/terms"
                className="text-brand-dark hover:underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                YouTube Terms of Service
              </a>{" "}
              and Google&rsquo;s policies. How the Tool handles Google account
              data is described in its{" "}
              <Link
                href="/mia-snow-tool/privacy"
                className="text-brand-dark hover:underline"
              >
                Privacy Policy
              </Link>
              .
            </p>
          </section>

          <section>
            <h2 className="font-display text-xl font-bold text-ink">
              3. Your Content
            </h2>
            <p className="mt-2">
              You are responsible for the content you upload through the Tool
              and for having the rights to it.
            </p>
          </section>

          <section>
            <h2 className="font-display text-xl font-bold text-ink">
              4. No Warranty and Limit of Liability
            </h2>
            <p className="mt-2">
              The Tool is provided &ldquo;as is,&rdquo; with no warranty of any
              kind. The owner is not liable for lost data, missed uploads, or
              any actions taken on the channel through the Tool.
            </p>
          </section>

          <section>
            <h2 className="font-display text-xl font-bold text-ink">
              5. Changes and Ending Access
            </h2>
            <p className="mt-2">
              These terms may change, and access to the Tool may end at any
              time.
            </p>
          </section>

          <section>
            <h2 className="font-display text-xl font-bold text-ink">
              6. Contact
            </h2>
            <p className="mt-2">
              Questions about these terms can be sent to{" "}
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
