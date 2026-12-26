import type { ArtistSubmission } from "./spotlight";
import type { ProfileSubmission } from "./profile";

// thisizatl.com is verified on Resend, so this can send to any inbox.
const FROM_ADDRESS = "ThisIzATL <info@thisizatl.com>";

function escHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// The HTML half of the review emails. These used to be plain text with a bare
// link, which spam filters read as phishing; a normal formatted message with a
// labeled button and a footer that says who we are is trusted far more.
function reviewEmailHtml(p: { artistName: string; intro: string; title: string; reviewUrl: string }): string {
  return `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#111;max-width:560px">
<p>Hey ${escHtml(p.artistName)},</p>
<p>${escHtml(p.intro)}</p>
<p style="font-size:18px;margin:20px 0"><strong>&ldquo;${escHtml(p.title)}&rdquo;</strong></p>
<p><a href="${escHtml(p.reviewUrl)}" style="display:inline-block;background:#ea5a0c;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 24px;border-radius:6px">Review your article</a></p>
<p>From there you can approve it, request changes, publish it right away, or pick when it goes live. Nothing is published until you approve it. This link is just for you, so please don&rsquo;t share it.</p>
<p>Questions? Just reply to this email.</p>
<p>-- The ThisIzATL team</p>
<hr style="border:none;border-top:1px solid #ddd;margin:24px 0 12px">
<p style="font-size:13px;color:#666">ThisIzATL &middot; Atlanta music and culture &middot; <a href="https://thisizatl.com" style="color:#666">thisizatl.com</a> &middot; <a href="https://www.instagram.com/thisizatl/" style="color:#666">@thisizatl</a></p></div>`;
}

export async function sendSubmissionNotification(
  submission: ArtistSubmission,
  postId: number,
  collaboratorUrls: string[] = []
): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const to = process.env.SUBMISSION_NOTIFY_EMAIL;
  if (!apiKey || !to) return;

  const reviewUrl = `${process.env.SITE_URL || "https://thisizatl.com"}/admin/${postId}/preview`;

  const text = `New artist submission: ${submission.artistName}

Pronouns: ${submission.pronouns}
Hometown: ${submission.hometown || "(not provided)"}
Genre: ${submission.genre}
Instagram: ${submission.instagramUrl || "(not provided)"}
Music: ${submission.musicUrl || "(not provided)"}
Following ThisIzATL: ${submission.followsInstagram ? "Yes" : "No"}
Collaboration pages: ${collaboratorUrls.length ? collaboratorUrls.join(", ") : "(none)"}

No photo attached -- ${submission.artistName} was asked to email one to info@thisizatl.com separately. Add it via the edit page once it arrives.

Review it here: ${reviewUrl}`;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: FROM_ADDRESS,
      to,
      subject: `New submission: ${submission.artistName}`,
      text,
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    console.error("Submission notification email failed:", res.status, body);
  }
}

export async function sendOtherSubmissionNotification(
  submission: ProfileSubmission,
  postId: number,
  collaboratorUrls: string[] = []
): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const to = process.env.SUBMISSION_NOTIFY_EMAIL;
  if (!apiKey || !to) return;

  const reviewUrl = `${process.env.SITE_URL || "https://thisizatl.com"}/admin/${postId}/preview`;

  const text = `New submission (non-artist): ${submission.name}

Pronouns: ${submission.pronouns}
Hometown: ${submission.hometown || "(not provided)"}
Profession: ${submission.profession}
Instagram: ${submission.instagramUrl || "(not provided)"}
Link: ${submission.linkUrl || "(not provided)"}
Following ThisIzATL: ${submission.followsInstagram ? "Yes" : "No"}
Collaboration pages: ${collaboratorUrls.length ? collaboratorUrls.join(", ") : "(none)"}

No photo attached -- ${submission.name} was asked to email one to info@thisizatl.com separately. Add it via the edit page once it arrives.

Review it here: ${reviewUrl}`;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: FROM_ADDRESS,
      to,
      subject: `New submission: ${submission.name}`,
      text,
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    console.error("Submission notification email failed:", res.status, body);
  }
}

// Sent to the artist once their submission goes live (whether approved
// directly or via a schedule coming due).
export async function sendArticleLiveNotification(
  to: string,
  artistName: string,
  title: string,
  slug: string
): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || !to) return;

  const siteUrl = (process.env.SITE_URL || "https://thisizatl.com").replace(/\/$/, "");
  const url = `${siteUrl}/posts/${slug}`;
  const nominateUrl = `${siteUrl}/nominate`;

  const text = `Hey ${artistName},

Your feature is live on ThisIzATL!

"${title}"
${url}

Feel free to share the link with your fans, and follow and tag ThisIzATL on Instagram @ThisizATL.

Nominate a friend
${nominateUrl}

-- ThisIzATL`;

  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const html = `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#111">
<p>Hey ${esc(artistName)},</p>
<p>Your feature is live on <strong>ThisIzATL</strong>!</p>
<p>&ldquo;${esc(title)}&rdquo;<br><a href="${url}">${url}</a></p>
<p>Feel free to share the link with your fans, and follow and tag ThisIzATL on Instagram <a href="https://www.instagram.com/thisizatl/">@ThisizATL</a>.</p>
<p><strong>Nominate a friend</strong><br><a href="${nominateUrl}">${nominateUrl}</a></p>
<p>-- ThisIzATL</p></div>`;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: FROM_ADDRESS,
      to,
      subject: `Your ThisIzATL feature is live: ${title}`,
      text,
      html,
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    console.error("Article-live notification email failed:", res.status, body);
  }
}

// Sent from the admin ("Send for approval") so the person who submitted an
// article can review it before it goes live. The link opens a private review
// page where they can approve (go live now or schedule) or request changes. A
// fixed template -- the only variable text is our own headline and the artist
// name they gave us.
export async function sendArticlePreviewEmail(
  to: string,
  artistName: string,
  title: string,
  reviewUrl: string
): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || !to) return false;

  const text = `Hey ${artistName},

ThisIzATL has written an article for you, and it is ready for your review:

"${title}"

Review your article: ${reviewUrl}

From there you can approve it, request changes, publish it right away, or pick when it goes live. Nothing is published until you approve it. This link is just for you, so please do not share it.

Questions? Just reply to this email.

-- The ThisIzATL team
thisizatl.com | instagram.com/thisizatl`;
  const html = reviewEmailHtml({ artistName, intro: "ThisIzATL has written an article for you, and it is ready for your review:", title, reviewUrl });

  const replyTo = process.env.SUBMISSION_NOTIFY_EMAIL;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: FROM_ADDRESS,
      to,
      ...(replyTo ? { reply_to: replyTo } : {}),
      subject: `Your ThisIzATL feature is ready to review: ${title}`,
      text,
      html,
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    console.error("Article preview email failed:", res.status, body);
    return false;
  }
  return true;
}

// Sent about 10 minutes after a change request, once the edits are in.
export async function sendArticleUpdatedEmail(
  to: string,
  artistName: string,
  title: string,
  reviewUrl: string
): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || !to) return false;

  const text = `Hey ${artistName},

We made the changes you asked for on your ThisIzATL article, and the updated version is ready for your review:

"${title}"

Review your article: ${reviewUrl}

From there you can approve it, request more changes, publish it right away, or pick when it goes live. Nothing is published until you approve it. This link is just for you, so please do not share it.

Questions? Just reply to this email.

-- The ThisIzATL team
thisizatl.com | instagram.com/thisizatl`;
  const html = reviewEmailHtml({ artistName, intro: "We made the changes you asked for on your ThisIzATL article, and the updated version is ready for your review:", title, reviewUrl });

  const replyTo = process.env.SUBMISSION_NOTIFY_EMAIL;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: FROM_ADDRESS,
      to,
      ...(replyTo ? { reply_to: replyTo } : {}),
      subject: `Your ThisIzATL article has been updated: ${title}`,
      text,
      html,
    }),
  });
  if (!res.ok) {
    console.error("Article updated email failed:", res.status, await res.text());
    return false;
  }
  return true;
}

// Tells the newsroom what the submitter chose on the review page.
export async function sendReviewResponseNotification(r: {
  postId: number;
  title: string;
  submitterEmail: string | null;
  outcome: "live" | "scheduled" | "changes_requested" | "approved";
  detail: string | null; // the scheduled time, or the change request
  // For change requests: whether the edits were applied automatically.
  autoUpdate?: "updated" | "manual";
}): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const to = process.env.SUBMISSION_NOTIFY_EMAIL;
  if (!apiKey || !to) return;

  const siteUrl = (process.env.SITE_URL || "https://thisizatl.com").replace(/\/$/, "");
  const headline =
    r.outcome === "live"
      ? "approved it and published it right away"
      : r.outcome === "scheduled"
        ? `approved it and scheduled it for ${r.detail?.split("\n")[0]}`
        : r.outcome === "approved"
          ? "approved it -- NOTHING has been posted or scheduled"
          : "asked for changes";
  const body =
    r.outcome === "changes_requested"
      ? r.autoUpdate === "updated"
        ? `\nTheir message:\n${r.detail}\n\nI already made these edits to the draft. They'll get an "Your article has been updated" email with a fresh review link in about 10 minutes. Check the draft in the admin if you'd like to look it over first.`
        : `\nTheir message:\n${r.detail}\n\nI couldn't apply all of this automatically, so nothing was emailed to them. Make the edits in the admin, then use "Send for approval" to email them a fresh review request.`
      : r.outcome === "approved"
        ? `\n${r.detail}\n\nThis one is set to wait for you after approval -- it is still a draft and nothing has gone out. Publish or schedule it from the admin when you are ready.`
      : r.outcome === "scheduled"
        ? `\n${r.detail?.split("\n").slice(1).join("\n") ?? ""}\n\nScheduled posts are published by the next scheduled run after that time, so it can go live a few hours later.`
        : `\n${r.detail ?? ""}\n\nIt's been posted to the site, the Facebook Page and the Instagram story. The IG feed post is still yours to send; it will invite the accounts above.`;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: FROM_ADDRESS,
      to,
      ...(r.submitterEmail ? { reply_to: r.submitterEmail } : {}),
      subject: `Review response: "${r.title}" -- ${r.outcome === "changes_requested" ? "changes requested" : r.outcome === "live" ? "approved, live now" : r.outcome === "approved" ? "APPROVED (not posted)" : "approved, scheduled"}`,
      text: `${r.submitterEmail || "The submitter"} ${headline}:\n\n"${r.title}"\n${body}\n\nOpen it in the admin (login required):\n${siteUrl}/admin/${r.postId}/edit`,
    }),
  });

  if (!res.ok) {
    const errBody = await res.text();
    console.error("Review response notification email failed:", res.status, errBody);
  }
}

// Sent to the newsroom inbox when a visitor nominates someone to be
// highlighted via the form at the bottom of /submit.
export async function sendNominationNotification(nomination: {
  name: string;
  nominator: string;
  email: string | null;
  instagram: string | null;
  inviteSent: boolean;
}): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const to = process.env.SUBMISSION_NOTIFY_EMAIL;
  if (!apiKey || !to) return;

  const inviteLine = nomination.inviteSent
    ? "Invitation email sent to the nominee."
    : nomination.email
      ? "Invitation email NOT sent (this address was already invited recently, or the hourly limit was hit)."
      : "No invitation sent (no email provided for the nominee).";

  const text = `New nomination: ${nomination.name}

Nominated by: ${nomination.nominator}
Email: ${nomination.email || "(not provided)"}
Instagram: ${nomination.instagram || "(not provided)"}

${inviteLine}`;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: FROM_ADDRESS,
      to,
      subject: `New nomination: ${nomination.name}`,
      text,
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    console.error("Nomination notification email failed:", res.status, body);
  }
}

// Sent to the person who was nominated, inviting them to fill out the
// submission form. The body is a fixed template -- the only visitor-supplied
// text in it is the nominator's name (validated in nominateAction to be a
// plain name with no links) and the nominee's own name, because this goes to
// an address a stranger typed into a public form.
export async function sendNomineeInviteEmail(nominee: {
  email: string;
  name: string;
  nominator: string;
}): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return false;

  const submitUrl = `${process.env.SITE_URL || "https://thisizatl.com"}/submit`;

  const text = `Hi ${nominee.name},

${nominee.nominator} nominated you to be highlighted in ThisIzATL, Atlanta's source for music, entertainment, and culture news.

If you'd like to be featured, fill out our short submission form here:
${submitUrl}

Tell us your story and add a photo -- our team reviews every submission before it goes live.

-- ThisIzATL`;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: FROM_ADDRESS,
      to: nominee.email,
      subject: "You've been nominated to be featured on ThisIzATL",
      text,
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    console.error("Nominee invite email failed:", res.status, body);
    return false;
  }
  return true;
}

// Sent to the newsroom inbox when someone uploads a video clip through /clip.
export async function sendCoverageRequestNotification(req: {
  requesterName: string;
  requesterEmail: string;
  requesterPhone: string | null;
  organization: string | null;
  role: string;
  subjectName: string;
  subjectInstagram: string | null;
  requestType: string;
  details: string;
  eventDate: string | null;
  deadline: string | null;
  pressKitUrl: string | null;
  otherLinks: string | null;
  collabInstagrams: string[];
  photoCount: number;
}): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const to = process.env.SUBMISSION_NOTIFY_EMAIL;
  if (!apiKey || !to) return;

  const siteUrl = (process.env.SITE_URL || "https://thisizatl.com").replace(/\/$/, "");
  const text = `New coverage request: ${req.requestType} -- ${req.subjectName}

From: ${req.requesterName}${req.organization ? ` (${req.organization})` : ""} -- ${req.role}
Email: ${req.requesterEmail}
Phone: ${req.requesterPhone || "(not provided)"}

About: ${req.subjectName}
Instagram: ${req.subjectInstagram || "(not provided)"}
Collab pages: ${req.collabInstagrams.length ? req.collabInstagrams.join(", ") : "(none)"}
Release/event date: ${req.eventDate || "(not provided)"}
Need coverage by: ${req.deadline || "(not provided)"}
Press kit: ${req.pressKitUrl || "(not provided)"}
Photos: ${req.photoCount > 0 ? `${req.photoCount} attached (view them in the admin link below)` : "(none)"}

Details:
${req.details}
${req.otherLinks ? `\nOther links:\n${req.otherLinks}\n` : ""}
Review and mark it accepted or declined here (admin login required):
${siteUrl}/admin/requests

Replying to this email goes straight to ${req.requesterName}.`;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: FROM_ADDRESS,
      to,
      reply_to: req.requesterEmail,
      subject: `Coverage request: ${req.requestType} -- ${req.subjectName}`,
      text,
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    console.error("Coverage request notification email failed:", res.status, body);
  }
}

// Goes to whatever address a stranger typed into a public form, so it's a
// fixed template: the only visitor-supplied text is the sender's name
// (validated to be a plain name with no links) and nothing promises coverage.
export async function sendCoverageRequestReceipt(requester: {
  email: string;
  name: string;
}): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return;

  const text = `Hi ${requester.name},

Thanks for sending your coverage request to ThisIzATL -- we got it.

Our team reads every request and will reach out if we can cover it. We can't promise coverage or a timeline, but we do look at everything that comes in.

ThisIzATL
Atlanta's source for music, entertainment, and culture news`;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: FROM_ADDRESS,
      to: requester.email,
      // Replies land with the newsroom, not in a no-reply void.
      ...(process.env.SUBMISSION_NOTIFY_EMAIL ? { reply_to: process.env.SUBMISSION_NOTIFY_EMAIL } : {}),
      subject: "We got your coverage request",
      text,
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    console.error("Coverage request receipt email failed:", res.status, body);
  }
}

export async function sendClipSubmissionNotification(clip: {
  name: string;
  headline?: string | null;
  email: string | null;
  instagram: string | null;
  caption: string;
  videoUrl: string;
  durationSeconds: number | null;
}): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const to = process.env.SUBMISSION_NOTIFY_EMAIL;
  if (!apiKey || !to) return;

  const siteUrl = (process.env.SITE_URL || "https://thisizatl.com").replace(/\/$/, "");
  const headlineLine = clip.headline ? `Cover headline they wrote: ${clip.headline}\n` : "";
  const text = `New video clip submission from ${clip.name}

Instagram: ${clip.instagram || "(not provided)"}
Email: ${clip.email || "(not provided)"}
Length: ${clip.durationSeconds != null ? `${Math.round(clip.durationSeconds)} seconds` : "(unknown)"}
${headlineLine}
Caption they submitted:
${clip.caption}

Watch the clip: ${clip.videoUrl}

Review and approve it here (admin login required):
${siteUrl}/admin/clips`;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: FROM_ADDRESS,
      to,
      subject: `New clip submission: ${clip.name}`,
      text,
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    console.error("Clip submission notification email failed:", res.status, body);
  }
}

// Who the review emails say "Hey ..." to. For submissions the photo credit field
// holds the person's name; when it's a real photo credit ("Image: ...") or empty,
// fall back to the first name in their email address ("Suzanne_Forte@..." -> "Suzanne").
export function submitterGreetingName(imageCredit: string | null, email: string | null): string {
  const credit = (imageCredit || "").trim();
  if (credit && !/[:/@]/.test(credit)) return credit;
  const first = (email || "").split("@")[0].split(/[._+\-\d]+/)[0];
  return first ? first.charAt(0).toUpperCase() + first.slice(1).toLowerCase() : "there";
}
