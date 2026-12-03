import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: { absolute: "Mia Snow Channel Tool Privacy Policy" },
  description:
    "How the Mia Snow Channel Tool uses Google and YouTube account data.",
};

export default function MiaSnowToolPrivacyPage() {
  return (
    <div className="flex min-h-screen flex-col">

      <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-12">
        <h1 className="font-display text-3xl font-bold text-ink sm:text-4xl">
          Mia Snow Channel Tool Privacy Policy
        </h1>
        <p className="mt-2 text-sm text-zinc-500">Last updated: December 3, 2026</p>

        <div className="mt-8 space-y-8 text-[16px] leading-relaxed text-zinc-800">
          <p>
            This policy explains how the{" "}
            <Link href="/mia-snow-tool" className="text-brand-dark hover:underline">
              Mia Snow Channel Tool
            </Link>{" "}
            (the &ldquo;Tool&rdquo;) handles information from the Google account
            it is connected to. The Tool is a private tool that runs on the
            channel manager&rsquo;s own computer. It is not a public service and
            has no public sign-ups.
          </p>

          <section>
            <h2 className="font-display text-xl font-bold text-ink">
              1. What the Tool Accesses
            </h2>
            <p className="mt-2">
              When the channel manager signs in with Google, the Tool accesses
              that account&rsquo;s YouTube channel in order to upload and
              schedule videos and to read that channel&rsquo;s analytics. It
              asks for these Google permissions (scopes):
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>
                <strong>youtube.upload</strong>, to upload videos to the
                channel;
              </li>
              <li>
                <strong>youtube.readonly</strong>, to view the channel&rsquo;s
                account and video information;
              </li>
              <li>
                <strong>youtube.force-ssl</strong>, to manage the channel&rsquo;s
                videos, such as setting titles and scheduling publish times;
              </li>
              <li>
                <strong>yt-analytics.readonly</strong>, to read the
                channel&rsquo;s own analytics reports.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="font-display text-xl font-bold text-ink">
              2. Where Your Data Is Stored
            </h2>
            <p className="mt-2">
              Login tokens are stored only on the channel manager&rsquo;s own
              computer. They are not sent to or kept on thisizatl.com or any
              other server.
            </p>
          </section>

          <section>
            <h2 className="font-display text-xl font-bold text-ink">
              3. No Selling, Sharing, or Advertising
            </h2>
            <p className="mt-2">
              No Google user data is sold, shared with third parties, or used
              for advertising.
            </p>
          </section>

          <section>
            <h2 className="font-display text-xl font-bold text-ink">
              4. Google API Services User Data Policy
            </h2>
            <p className="mt-2">
              The Tool&rsquo;s use and transfer of information received from
              Google APIs adheres to the{" "}
              <a
                href="https://developers.google.com/terms/api-services-user-data-policy"
                className="text-brand-dark hover:underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                Google API Services User Data Policy
              </a>
              , including the Limited Use requirements.
            </p>
          </section>

          <section>
            <h2 className="font-display text-xl font-bold text-ink">
              5. How Long Data Is Kept
            </h2>
            <p className="mt-2">
              Data is kept only as long as needed to run the Tool.
            </p>
          </section>

          <section>
            <h2 className="font-display text-xl font-bold text-ink">
              6. Revoking Access and Deleting Your Login
            </h2>
            <p className="mt-2">
              Access can be revoked at any time at{" "}
              <a
                href="https://myaccount.google.com/permissions"
                className="text-brand-dark hover:underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                myaccount.google.com/permissions
              </a>
              . The saved login on the computer can also be deleted at any time,
              which disconnects the Tool from the account.
            </p>
          </section>

          <section>
            <h2 className="font-display text-xl font-bold text-ink">
              7. Google&rsquo;s Privacy Policy
            </h2>
            <p className="mt-2">
              Google&rsquo;s own privacy policy governs what Google collects
              when you use its services:{" "}
              <a
                href="https://policies.google.com/privacy"
                className="text-brand-dark hover:underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                policies.google.com/privacy
              </a>
              .
            </p>
          </section>

          <section>
            <h2 className="font-display text-xl font-bold text-ink">
              8. Contact
            </h2>
            <p className="mt-2">
              Questions about this policy can be sent to{" "}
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
