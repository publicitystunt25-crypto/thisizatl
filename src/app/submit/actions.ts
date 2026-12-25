"use server";

import { redirect } from "next/navigation";
import {
  insertPost,
  setPostImage,
  addPostImages,
  hasRecentSubmissionByArtist,
  getTrustedSubmitter,
  getPostById,
  insertCoverageRequest,
  setCoverageRequestPost,
  ensureReviewToken,
  markPreviewEmailed,
  claimPromoSlot,
  setCollabHandles,
  type TrustedSubmitter,
} from "@/lib/db";
import { slugify } from "@/lib/slug";
import { processImageUpload } from "@/lib/image";
import { generateSpotlightArticle, ArtistSubmission } from "@/lib/spotlight";
import { generateProfileArticle, ProfileSubmission } from "@/lib/profile";
import {
  sendSubmissionNotification,
  sendOtherSubmissionNotification,
  sendArticlePreviewEmail,
} from "@/lib/email";
import { normalizeInstagramInput, isInstagramUrl, resolveInstagramHandles } from "@/lib/social";

// The Christmas free write-up blast: the first FREE_SPOTS submissions through
// /free, until the end of Dec 31, get the approval email sent to themselves
// straight away instead of waiting in the admin.
const FREE_PROMO = "xmas2026";
const FREE_SPOTS = 10;
const FREE_ENDS_AT = new Date("2027-01-01T05:00:00Z"); // end of Dec 31, New York time

function thanksPath(trusted: TrustedSubmitter | null, promo = false): string {
  if (promo) return "/free/thanks";
  return trusted ? `/s/${trusted.token}/thanks` : "/submit/thanks";
}

async function sendPromoApproval(postId: number, email: string, artistName: string): Promise<void> {
  if (new Date() >= FREE_ENDS_AT) return;
  try {
    const place = await claimPromoSlot(postId, FREE_PROMO);
    if (place > FREE_SPOTS) return; // spots are gone, so this one is reviewed the normal way
    const siteUrl = (process.env.SITE_URL || "https://thisizatl.com").replace(/\/$/, "");
    const post = await getPostById(postId);
    const token = await ensureReviewToken(postId);
    const sent = await sendArticlePreviewEmail(
      email,
      artistName.split(" ")[0] || "there",
      post?.title ?? "Your article",
      `${siteUrl}/review/${token}`
    );
    if (sent) await markPreviewEmailed(postId);
  } catch (err) {
    console.error("Free write-up approval email failed:", err);
  }
}

// For a trusted submitter's private link the approval email goes straight to
// them, with no admin step: they open the review link, approve, and it goes
// live. Anyone else's submission just waits in the admin as before.
async function sendTrustedApproval(postId: number, trusted: TrustedSubmitter | null): Promise<void> {
  if (!trusted) return;
  try {
    const siteUrl = (process.env.SITE_URL || "https://thisizatl.com").replace(/\/$/, "");
    const post = await getPostById(postId);
    // Her Instagram joins the post as a collaborator, next to whoever the
    // article's own links or the form already pointed at.
    if (post && trusted.instagram_handle) {
      const { instagramHandle, collaboratorHandles } = resolveInstagramHandles(post);
      const list = [instagramHandle, ...collaboratorHandles].filter((h): h is string => !!h);
      if (!list.includes(trusted.instagram_handle)) {
        await setCollabHandles(postId, [...list, trusted.instagram_handle].slice(0, 4));
      }
    }
    const token = await ensureReviewToken(postId);
    const sent = await sendArticlePreviewEmail(
      trusted.email,
      trusted.name.split(" ")[0] || "there",
      post?.title ?? "Your article",
      `${siteUrl}/review/${token}`
    );
    if (sent) await markPreviewEmailed(postId);
  } catch (err) {
    console.error("Trusted approval email failed:", err);
  }
}

// Shows a trusted partner's submission in the admin's Coverage Requests box,
// marked with their name, already accepted and linked to the draft.
async function logTrustedRequest(
  postId: number,
  trusted: TrustedSubmitter | null,
  subjectName: string,
  instagramUrl: string | null,
  kind: string
): Promise<void> {
  if (!trusted) return;
  try {
    const id = await insertCoverageRequest({
      requester_name: trusted.name,
      requester_email: trusted.email,
      requester_phone: null,
      organization: trusted.name.split(" ")[0],
      role: "Publicist / PR",
      subject_name: subjectName,
      subject_instagram: instagramUrl,
      request_type: kind,
      details: `Submitted through ${trusted.name.split(" ")[0]}'s private link. The draft article was written automatically and the approval email went straight to ${trusted.name.split(" ")[0]}.`,
      event_date: null,
      deadline: null,
      press_kit_url: null,
      other_links: null,
      collab_instagrams: null,
    });
    await setCoverageRequestPost(id, postId);
  } catch (err) {
    console.error("Logging trusted request failed:", err);
  }
}

function required(formData: FormData, field: string): string {
  const value = String(formData.get(field) || "").trim();
  if (!value) throw new Error(`${field} is required`);
  return value;
}

function optional(formData: FormData, field: string): string | null {
  return String(formData.get(field) || "").trim() || null;
}

// Up to 5 additional Instagram accounts to invite as Feed-post collaborators
// -- the submission form's "which pages should we collaborate with"
// question, all sharing the name "collabHandle" so they collect into one
// array here.
function readCollaboratorUrls(formData: FormData): string[] {
  return formData
    .getAll("collabHandle")
    .map((v) => normalizeInstagramInput(String(v)))
    .filter((v): v is string => !!v)
    .slice(0, 5);
}

// Keeps the whole upload under the server's 75MB body limit and 512MB of RAM.
const MAX_SUBMISSION_PHOTOS = 6;

// The first photo is the article's main image; any others go into its
// gallery, same as the writer area.
function readPhotos(formData: FormData): File[] {
  const photos = formData.getAll("photo").filter((f): f is File => f instanceof File && f.size > 0);
  if (photos.length === 0) {
    throw new Error("A photo is required");
  }
  if (photos.length > MAX_SUBMISSION_PHOTOS) {
    throw new Error(`Please upload no more than ${MAX_SUBMISSION_PHOTOS} photos`);
  }
  if (photos.some((p) => !p.type.startsWith("image/"))) {
    throw new Error("Uploaded file is not an image");
  }
  return photos;
}

// One photo at a time, so peak memory stays near a single photo's worth --
// see processAndSaveNewPhotos in the writer actions for why that matters.
async function saveSubmissionPhotos(postId: number, photos: File[], credit: string): Promise<void> {
  for (let i = 0; i < photos.length; i++) {
    const raw = Buffer.from(await photos[i].arrayBuffer());
    const { buffer, mime, width, height, focus } = await processImageUpload(raw, 1600, i === 0);
    if (i === 0) {
      await setPostImage(postId, buffer, mime, `/api/uploads/${postId}`, credit, { width, height }, focus);
    } else {
      await addPostImages(postId, [{ data: buffer, mime, credit }]);
    }
  }
}

async function artistCore(formData: FormData, trusted: TrustedSubmitter | null, promo = false): Promise<void> {
  // Honeypot: real visitors never see or fill this field (hidden via CSS),
  // so anything in it means an automated bot filled out every input blindly.
  if (String(formData.get("company") || "").trim()) {
    redirect("/");
  }

  let instagramUrl = normalizeInstagramInput(String(formData.get("instagramUrl") || ""));
  let musicUrl = optional(formData, "musicUrl");

  // Someone occasionally pastes their Instagram link into the wrong field --
  // if the Instagram question was left blank but the music-link field is
  // actually an instagram.com URL, use that as their Instagram instead of
  // filing it as a "Music" source where it'd never get tagged/collabed.
  if (!instagramUrl && isInstagramUrl(musicUrl)) {
    instagramUrl = musicUrl;
    musicUrl = null;
  }

  const collaboratorUrls = readCollaboratorUrls(formData);

  const submission: ArtistSubmission = {
    artistName: required(formData, "artistName"),
    pronouns: required(formData, "pronouns"),
    hometown: optional(formData, "hometown"),
    genre: required(formData, "genre"),
    origin: required(formData, "origin"),
    biggestInspiration: required(formData, "biggestInspiration"),
    whatsNew: required(formData, "whatsNew"),
    takeaway: optional(formData, "takeaway"),
    bio: optional(formData, "bio"),
    instagramUrl,
    musicUrl,
    followsInstagram: formData.get("collabFollowsInstagram") === "yes",
    anythingElse: optional(formData, "anythingElse"),
  };

  const submitterEmail = trusted ? trusted.email : required(formData, "submitterEmail");

  const photos = readPhotos(formData);

  // Guards against someone hitting back/reload and resubmitting a fresh page
  // -- a disabled submit button can't catch that since it's a brand new page
  // load. If this artist already has a submission from the last 10 minutes,
  // treat this as a duplicate: skip the Claude call and DB insert entirely,
  // but still show the normal "thanks" confirmation so it doesn't look broken.
  if (await hasRecentSubmissionByArtist(submission.artistName)) {
    redirect(thanksPath(trusted));
  }

  const article = await generateSpotlightArticle(submission);

  const sources: { title: string; url: string; source: string }[] = [];
  if (submission.instagramUrl) {
    sources.push({ title: "Follow on Instagram", url: submission.instagramUrl, source: "Instagram" });
  }
  if (submission.musicUrl) {
    sources.push({ title: "Listen", url: submission.musicUrl, source: "Music" });
  }
  for (const url of collaboratorUrls) {
    sources.push({ title: "Collaborate", url, source: "Collaborator" });
  }

  const slug = slugify(article.title);
  const id = await insertPost({
    slug,
    title: article.title,
    body: article.body,
    sources,
    similarity_note: null,
    image_url: null,
    image_credit_name: null,
    image_credit_url: null,
    category: article.category,
    status: "draft",
    author: "ThisIzATL Staff",
    submitter_email: submitterEmail,
  });

  await saveSubmissionPhotos(id, photos, submission.artistName);
  await sendTrustedApproval(id, trusted);
  if (promo) await sendPromoApproval(id, submitterEmail, submission.artistName);
  await logTrustedRequest(id, trusted, submission.artistName, submission.instagramUrl, "Artist spotlight");

  try {
    await sendSubmissionNotification(submission, id, collaboratorUrls);
  } catch (err) {
    console.error("Submission notification email failed:", err);
  }

  redirect(thanksPath(trusted, promo));
}

async function otherCore(formData: FormData, trusted: TrustedSubmitter | null, promo = false): Promise<void> {
  // Honeypot: real visitors never see or fill this field (hidden via CSS),
  // so anything in it means an automated bot filled out every input blindly.
  if (String(formData.get("company") || "").trim()) {
    redirect("/");
  }

  let instagramUrl = normalizeInstagramInput(String(formData.get("instagramUrl") || ""));
  let linkUrl = optional(formData, "linkUrl");

  // Same cross-field detection as the artist form -- a link to their
  // work/website that's actually an Instagram URL (this exact mixup
  // happened with a live submission: an Instagram reel link filed under
  // "Link to Your Work" instead of the Instagram question).
  if (!instagramUrl && isInstagramUrl(linkUrl)) {
    instagramUrl = linkUrl;
    linkUrl = null;
  }

  const collaboratorUrls = readCollaboratorUrls(formData);

  const submission: ProfileSubmission = {
    name: required(formData, "name"),
    pronouns: required(formData, "pronouns"),
    hometown: optional(formData, "hometown"),
    profession: required(formData, "profession"),
    origin: required(formData, "origin"),
    biggestInspiration: required(formData, "biggestInspiration"),
    whatsNew: required(formData, "whatsNew"),
    takeaway: optional(formData, "takeaway"),
    bio: optional(formData, "bio"),
    instagramUrl,
    linkUrl,
    followsInstagram: formData.get("collabFollowsInstagram") === "yes",
    anythingElse: optional(formData, "anythingElse"),
  };

  const submitterEmail = trusted ? trusted.email : required(formData, "submitterEmail");

  const photos = readPhotos(formData);

  // Same duplicate-submission guard as the artist path, keyed by name.
  if (await hasRecentSubmissionByArtist(submission.name)) {
    redirect(thanksPath(trusted));
  }

  const article = await generateProfileArticle(submission);

  const sources: { title: string; url: string; source: string }[] = [];
  if (submission.instagramUrl) {
    sources.push({ title: "Follow on Instagram", url: submission.instagramUrl, source: "Instagram" });
  }
  if (submission.linkUrl) {
    sources.push({ title: "Visit", url: submission.linkUrl, source: "Website" });
  }
  for (const url of collaboratorUrls) {
    sources.push({ title: "Collaborate", url, source: "Collaborator" });
  }

  const slug = slugify(article.title);
  const id = await insertPost({
    slug,
    title: article.title,
    body: article.body,
    sources,
    similarity_note: null,
    image_url: null,
    image_credit_name: null,
    image_credit_url: null,
    category: article.category,
    status: "draft",
    author: "ThisIzATL Staff",
    submitter_email: submitterEmail,
  });

  await saveSubmissionPhotos(id, photos, submission.name);
  await sendTrustedApproval(id, trusted);
  if (promo) await sendPromoApproval(id, submitterEmail, submission.name);
  await logTrustedRequest(id, trusted, submission.name, submission.instagramUrl, "Website feature");

  try {
    await sendOtherSubmissionNotification(submission, id, collaboratorUrls);
  } catch (err) {
    console.error("Submission notification email failed:", err);
  }

  redirect(thanksPath(trusted, promo));
}

export async function submitArtistAction(formData: FormData): Promise<void> {
  return artistCore(formData, null);
}

export async function submitOtherAction(formData: FormData): Promise<void> {
  return otherCore(formData, null);
}

// Private-link versions: the token in the link decides who the submitter is
// (and where the approval email goes), never anything in the form.
export async function submitTrustedArtistAction(token: string, formData: FormData): Promise<void> {
  const trusted = await getTrustedSubmitter(token);
  if (!trusted) throw new Error("This submit link isn't valid");
  return artistCore(formData, trusted);
}

export async function submitTrustedOtherAction(token: string, formData: FormData): Promise<void> {
  const trusted = await getTrustedSubmitter(token);
  if (!trusted) throw new Error("This submit link isn't valid");
  return otherCore(formData, trusted);
}

// The /free page's versions: same as the public form, plus the automatic
// approval email while spots last.
export async function submitPromoArtistAction(formData: FormData): Promise<void> {
  return artistCore(formData, null, true);
}

export async function submitPromoOtherAction(formData: FormData): Promise<void> {
  return otherCore(formData, null, true);
}
