import { getPageToken } from "@/lib/metaToken";
const GRAPH_VERSION = "v26.0";
export const GRAPH_BASE = `https://graph.facebook.com/${GRAPH_VERSION}`;
const SITE_URL = process.env.SITE_URL || "https://thisizatl.com";

export interface SocialPost {
  id: number;
  title: string;
  slug: string;
  image_url: string | null;
  // Instagram @handle (no @, no URL) to tag/mention in the Story, e.g. for
  // artist-submitted spotlights -- tagged accounts must be public.
  instagramHandle?: string | null;
  // Additional accounts (beyond instagramHandle) to invite as Feed-post
  // collaborators -- collected from the submission form's "which pages
  // should we collaborate with" question, up to 5.
  collaboratorHandles?: string[];
  // Set when a previous share attempt already posted to Facebook
  // successfully (e.g. a retry after only Instagram failed) -- skips
  // re-posting to Facebook so a retry can't create a duplicate there.
  existingFbPostId?: string | null;
}

// Real Instagram usernames: 1-30 chars, letters/digits/periods/underscores.
// Guards against someone pasting an entire paragraph (bio, EPK text) into
// the Instagram field -- without this, that text would get treated as a
// "bare handle" and turned into a broken instagram.com/<giant text> URL,
// which then shows up as a dead "Follow on Instagram" link on the article
// itself, not just a failed tag attempt.
const VALID_HANDLE = /^[A-Za-z0-9._]{1,30}$/;

// Accepts whatever an artist typed into the Instagram field -- a bare
// handle ("lkwkai17", "@lkwkai17") or a full profile URL, with or without
// "https://" -- and normalizes it to a full URL so it can be stored and
// used downstream (extractInstagramHandle, article links) unchanged.
export function normalizeInstagramInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const stripped = trimmed.replace(/^@/, "");

  if (/^https?:\/\//i.test(stripped)) return stripped;
  if (/(^|\.)instagram\.com/i.test(stripped)) {
    return `https://${stripped.replace(/^\/+/, "")}`;
  }

  const handle = stripped.replace(/^\/+|\/+$/g, "");
  if (!handle || !VALID_HANDLE.test(handle)) return null;
  return `https://instagram.com/${handle}`;
}

// Path segments that are Instagram URL structure, not usernames -- a reel
// or post link ("instagram.com/reel/C_N6Sz...") has no username anywhere in
// the URL at all. Without this, extractInstagramHandle would take "reel" as
// if it were the artist's handle and silently try to tag/collab with
// @reel, a real account that isn't them.
const RESERVED_PATH_SEGMENTS = new Set([
  "p", "reel", "reels", "stories", "explore", "accounts", "direct", "tv",
]);

// True if the given URL is on the instagram.com domain, regardless of
// whether it's a profile, reel, or post link -- used to catch a submitter
// pasting an Instagram link into the wrong form field (e.g. "Link to Your
// Work" instead of the Instagram question).
// Links copied out of a Google search result or the Google app arrive wrapped
// as https://www.google.com/url?...&url=https://www.instagram.com/handle/&...
// Unwrap those so the real destination is what gets checked.
function unwrapGoogleRedirect(url: string): string {
  try {
    const parsed = new URL(url);
    if (/(^|\.)google\.[a-z.]+$/.test(parsed.hostname) && parsed.pathname === "/url") {
      const target = parsed.searchParams.get("url") ?? parsed.searchParams.get("q");
      if (target) return target;
    }
  } catch {
    // not a parseable URL -- fall through and let the caller deal with it
  }
  return url;
}

export function isInstagramUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    return /(^|\.)instagram\.com$/.test(new URL(unwrapGoogleRedirect(url)).hostname);
  } catch {
    return false;
  }
}

// Pulls the @handle out of a full Instagram profile URL
// ("https://instagram.com/handle" / "https://www.instagram.com/handle/?x=1"
// -> "handle"). Returns null if it doesn't look like an Instagram URL, or if
// it's a reel/post/other non-profile Instagram link with no derivable
// username. Lowercased because Meta's tagging API is case-sensitive against
// the username as stored (lowercase), even though instagram.com's own URLs
// are case-insensitive -- an artist submitting "ROBJOFFICIAL" would
// otherwise get "invalid username" and silently fail the whole tag.
export function extractInstagramHandle(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(unwrapGoogleRedirect(url));
    if (!/(^|\.)instagram\.com$/.test(parsed.hostname)) return null;
    const handle = parsed.pathname.split("/").filter(Boolean)[0]?.toLowerCase();
    if (!handle || RESERVED_PATH_SEGMENTS.has(handle)) return null;
    return handle;
  } catch {
    return null;
  }
}

// Pulls the submitter's own Instagram handle and any additional collaborator
// handles out of a post's raw `sources` JSON column -- the same parsing
// logic needed anywhere a post is about to be shared to Instagram (Accept
// All, admin preview, retries), so it lives in one place instead of being
// re-copied at each call site.
export function getInstagramHandlesFromSources(sourcesJson: string): {
  instagramHandle: string | null;
  collaboratorHandles: string[];
} {
  try {
    const sources = JSON.parse(sourcesJson) as { source: string; url: string }[];
    const igSource = sources.find((s) => s.source === "Instagram");
    const instagramHandle = extractInstagramHandle(igSource?.url);
    const collaboratorHandles = sources
      .filter((s) => s.source === "Collaborator")
      .map((s) => extractInstagramHandle(s.url))
      .filter((h): h is string => !!h);
    return { instagramHandle, collaboratorHandles };
  } catch {
    return { instagramHandle: null, collaboratorHandles: [] };
  }
}

async function postToFacebookPage(post: SocialPost): Promise<string | null> {
  const pageId = process.env.FB_PAGE_ID;
  const token = await getPageToken();
  if (!pageId || !token) return null;

  const url = `${SITE_URL}/posts/${post.slug}`;
  const res = await fetch(`${GRAPH_BASE}/${pageId}/feed`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message: post.title,
      link: url,
      access_token: token,
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Facebook post failed: ${res.status} ${body}`);
  }

  const { id } = (await res.json()) as { id: string };
  return id;
}

// Instagram's Graph API has no endpoint to delete published media (Stories
// included) -- Content Publishing is publish-only. Stories also auto-expire
// after 24h regardless. Facebook feed posts, however, can be deleted.
export async function deleteFacebookPost(fbPostId: string): Promise<boolean> {
  const token = await getPageToken();
  if (!token) return false;

  const res = await fetch(`${GRAPH_BASE}/${fbPostId}?access_token=${token}`, {
    method: "DELETE",
  });

  if (!res.ok) {
    const body = await res.text();
    console.error("Facebook post delete failed:", res.status, body);
    return false;
  }
  return true;
}

// Attempts to create the Story container, optionally with a user_tags
// mention. Meta rejects the *entire* container -- not just the tag -- if the
// tagged account can't be tagged (private, invalid, or their own "who can
// tag me" setting restricted), so a bad tag would otherwise fail the whole
// Story. Returns the creation id, or null if the request failed.
async function createStoryContainer(
  imageUrl: string,
  token: string,
  igUserId: string,
  userTags?: { username: string; x: number; y: number }[]
): Promise<{ id: string } | { error: string }> {
  const body: Record<string, unknown> = {
    image_url: imageUrl,
    media_type: "STORIES",
    access_token: token,
  };
  if (userTags && userTags.length > 0) {
    body.user_tags = userTags;
  }

  const res = await fetch(`${GRAPH_BASE}/${igUserId}/media`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    return { error: await res.text() };
  }
  const { id } = (await res.json()) as { id: string };
  return { id };
}

// Same pattern as createStoryContainer, but for a Feed post: caption is
// required (Stories don't show captions), and collaborators (rather than
// user_tags) is how a Feed post invites another account to co-author it --
// that invite is what lands in the invited account's collab-request inbox
// and triggers their notification.
async function createFeedContainer(
  imageUrl: string,
  token: string,
  igUserId: string,
  caption: string,
  collaborators?: string[]
): Promise<{ id: string } | { error: string }> {
  const body: Record<string, unknown> = {
    image_url: imageUrl,
    caption,
    access_token: token,
  };
  if (collaborators && collaborators.length > 0) {
    body.collaborators = collaborators;
  }

  const res = await fetch(`${GRAPH_BASE}/${igUserId}/media`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    return { error: await res.text() };
  }
  const { id } = (await res.json()) as { id: string };
  return { id };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Meta rejects a collaborators request as a whole when any single username
// in the list can't be tagged (private account, not a Business/Creator
// profile, etc.) -- the error still names exactly which one, e.g. "The user
// pkillapkg cannot be tagged on this media." Pulling that name out lets the
// caller retry with just the bad one removed instead of dropping every
// collaborator over one untaggable account.
export function extractUntaggableUsername(errorText: string): string | null {
  try {
    const parsed = JSON.parse(errorText) as {
      error?: { error_subcode?: number; error_user_msg?: string };
    };
    if (parsed.error?.error_subcode !== 2207066) return null;
    const match = parsed.error.error_user_msg?.match(/The user (\S+) cannot be tagged/);
    return match?.[1] ?? null;
  } catch {
    return null;
  }
}

// Polls a media container's processing status. Instagram fetches and
// transcodes the image asynchronously after creation -- publishing before
// status_code reaches FINISHED fails with a transient "not ready" error.
// Gives up after ~20s (image fetch/processing is normally sub-second to a
// few seconds) so a stuck container can't hang the whole share indefinitely.
// Instagram answers "media is not ready" (subcode 2207027) until it has
// finished fetching and processing the image -- which can take a while for the
// composited feed image. Retry that specific answer instead of failing the post.
async function publishContainer(
  igUserId: string,
  creationId: string,
  token: string,
  label: string
): Promise<Response> {
  let res: Response | null = null;
  for (let attempt = 0; attempt < 10; attempt++) {
    res = await fetch(`${GRAPH_BASE}/${igUserId}/media_publish`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ creation_id: creationId, access_token: token }),
    });
    if (res.ok) return res;
    const body = await res.clone().text();
    if (!body.includes("2207027")) break;
    console.error(`Instagram ${label} not ready yet (attempt ${attempt + 1}), waiting to retry`);
    await sleep(6000);
  }
  return res as Response;
}

async function waitForContainerReady(creationId: string, token: string): Promise<void> {
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    const res = await fetch(
      `${GRAPH_BASE}/${creationId}?fields=status_code&access_token=${token}`
    );
    if (res.ok) {
      const { status_code: status } = (await res.json()) as { status_code: string };
      if (status === "FINISHED") return;
      if (status === "ERROR") throw new Error("Instagram container processing failed");
    }
    await sleep(1500);
  }
}

export async function postToInstagramStory(post: SocialPost): Promise<void> {
  const igUserId = process.env.IG_BUSINESS_ACCOUNT_ID;
  const token = await getPageToken();
  if (!igUserId || !token || !post.image_url) return;

  // Composited server-side: original photo + headline + "read full story" CTA
  // burned into the image, since Instagram’s API doesn’t support link stickers.
  const imageUrl = `${SITE_URL}/api/story-image/${post.id}`;

  // x/y are required for the tag to render as a visible mention sticker on
  // the Story (omitting them attaches the tag as metadata only, with no
  // visible sticker) -- placed near the top, clear of the headline/CTA text
  // burned into the bottom of the image. The article’s extra @mentions get
  // stickers stacked below the first one.
  const { getPostById } = await import("@/lib/db");
  const full = await getPostById(post.id);
  let extraTags: string[] = [];
  try {
    extraTags = full?.tag_handles ? (JSON.parse(full.tag_handles) as string[]) : [];
  } catch {
    extraTags = [];
  }
  const handles = [...new Set([...(post.instagramHandle ? [post.instagramHandle] : []), ...extraTags])].slice(0, 5);
  const allTags = handles.map((username, i) => ({ username, x: 0.5, y: 0.08 + i * 0.07 }));
  const firstTag = post.instagramHandle ? allTags.slice(0, 1) : [];

  // One untaggable account makes Meta reject the whole container, so back off
  // from every tag, to just the main account, to none.
  let result = await createStoryContainer(imageUrl, token, igUserId, allTags);
  if ("error" in result && allTags.length > firstTag.length) {
    console.error("Instagram story tags failed, retrying with the main account only:", result.error);
    result = await createStoryContainer(imageUrl, token, igUserId, firstTag);
  }
  if ("error" in result && firstTag.length) {
    console.error(`Instagram tag failed for @${firstTag[0].username}, retrying without tag:`, result.error);
    result = await createStoryContainer(imageUrl, token, igUserId);
  }

  if ("error" in result) {
    throw new Error(`Instagram story container failed: ${result.error}`);
  }

  const { id: creationId } = result;

  // Instagram needs a moment to fetch/process the container’s image before
  // it’s publishable -- publishing immediately after creation intermittently
  // fails with "Media ID is not available... not ready for publishing".
  // Poll status_code until it’s FINISHED (or ERROR/timeout) before publishing.
  await waitForContainerReady(creationId, token);

  const publishRes = await publishContainer(igUserId, creationId, token, "story");

  if (!publishRes.ok) {
    const body = await publishRes.text();
    throw new Error(`Instagram story publish failed: ${publishRes.status} ${body}`);
  }
}

// Publishes to the Instagram Feed (not a Story) using the branded feed-image
// template, with a caption and an optional collaborator invite to the
// artist's own account. Unlike Stories, a Feed post's collaborators list is
// what generates a real collab invite in the invited account's inbox.
export async function postToInstagramFeed(
  post: SocialPost & { caption: string }
): Promise<{ ok: boolean; mediaId: string | null }> {
  const igUserId = process.env.IG_BUSINESS_ACCOUNT_ID;
  const token = await getPageToken();
  if (!igUserId || !token || !post.image_url) return { ok: false, mediaId: null };

  // Cache-busted: this composite gets iterated on and re-fetched by Meta at
  // post time, and a stale cached response previously caused an old layout
  // to get published even after the underlying code was already fixed.
  const imageUrl = `${SITE_URL}/api/feed-image/${post.id}?t=${Date.now()}`;

  const collaborators = [
    ...(post.instagramHandle ? [post.instagramHandle] : []),
    ...(post.collaboratorHandles ?? []),
  ];
  const uniqueCollaborators = [...new Set(collaborators)];

  // Extra photos uploaded to the article’s gallery go out as swipeable
  // slides behind the branded cover (Instagram allows 10 slides in total).
  const { getPostImages } = await import("@/lib/db");
  const gallery = (await getPostImages(post.id)).slice(0, 9);
  if (gallery.length) {
    const stamp = Date.now();
    const mediaId = await postInstagramCarousel({
      imageUrls: [imageUrl, ...gallery.map((g) => `${SITE_URL}/api/feed-slide/${g.id}?t=${stamp}`)],
      caption: post.caption,
      collaborators: uniqueCollaborators,
    });
    return { ok: true, mediaId };
  }

  // A single untaggable collaborator otherwise sinks the whole invite list --
  // drop just the named account and retry with the rest, repeating until it
  // succeeds or nobody's left. Only known "can't be tagged" errors are
  // handled this way; anything else falls back to dropping every
  // collaborator, same as before.
  let remainingCollaborators = uniqueCollaborators;
  let result = await createFeedContainer(
    imageUrl,
    token,
    igUserId,
    post.caption,
    remainingCollaborators.length ? remainingCollaborators : undefined
  );

  while ("error" in result && remainingCollaborators.length) {
    const badUsername = extractUntaggableUsername(result.error);
    if (!badUsername || !remainingCollaborators.includes(badUsername)) {
      console.error(
        `Instagram feed collab invite failed for [${remainingCollaborators.join(", ")}], retrying without any:`,
        result.error
      );
      result = await createFeedContainer(imageUrl, token, igUserId, post.caption);
      break;
    }
    console.error(
      `Instagram feed collab invite failed for @${badUsername}, retrying with the rest:`,
      result.error
    );
    remainingCollaborators = remainingCollaborators.filter((u) => u !== badUsername);
    result = await createFeedContainer(
      imageUrl,
      token,
      igUserId,
      post.caption,
      remainingCollaborators.length ? remainingCollaborators : undefined
    );
  }

  if ("error" in result) {
    throw new Error(`Instagram feed container failed: ${result.error}`);
  }

  const { id: creationId } = result;
  await waitForContainerReady(creationId, token);

  const publishRes = await publishContainer(igUserId, creationId, token, "feed post");

  if (!publishRes.ok) {
    const body = await publishRes.text();
    throw new Error(`Instagram feed publish failed: ${publishRes.status} ${body}`);
  }

  const { id: mediaId } = (await publishRes.json()) as { id: string };
  return { ok: true, mediaId };
}

// A single picture to the feed, with no article behind it. Collaborators that
// Instagram refuses are dropped one at a time so the post still goes out.
export async function postInstagramImage(params: {
  imageUrl: string;
  caption: string;
  collaborators: string[];
}): Promise<{ mediaId: string; invited: string[] }> {
  const igUserId = process.env.IG_BUSINESS_ACCOUNT_ID;
  const token = await getPageToken();
  if (!igUserId || !token) throw new Error("Instagram isn't configured on the server.");

  let invited = [...new Set(params.collaborators)];
  let result = await createFeedContainer(params.imageUrl, token, igUserId, params.caption, invited);
  while ("error" in result && invited.length) {
    console.error("Image post collab invite failed:", result.error);
    const bad = extractUntaggableUsername(result.error);
    invited = bad && invited.includes(bad) ? invited.filter((u) => u !== bad) : [];
    result = await createFeedContainer(params.imageUrl, token, igUserId, params.caption, invited);
  }
  if ("error" in result) throw new Error(`Instagram feed container failed: ${result.error}`);

  await waitForContainerReady(result.id, token);
  const res = await publishContainer(igUserId, result.id, token, "image post");
  if (!res.ok) throw new Error(`Instagram publish failed: ${res.status} ${await res.text()}`);
  return { mediaId: ((await res.json()) as { id: string }).id, invited };
}

// Publishes several images as one swipeable Instagram post. Each image gets
// its own hidden "carousel item" container, then one parent container ties
// them together in order. Returns the new post's media id.
export async function postInstagramCarousel(params: {
  imageUrls: string[];
  caption: string;
  collaborators?: string[];
}): Promise<string> {
  const igUserId = process.env.IG_BUSINESS_ACCOUNT_ID;
  const token = await getPageToken();
  if (!igUserId || !token) throw new Error("Instagram isn't configured on the server.");
  if (params.imageUrls.length < 2 || params.imageUrls.length > 10) {
    throw new Error("A carousel needs between 2 and 10 images.");
  }

  const post = async (body: Record<string, unknown>): Promise<string> => {
    const res = await fetch(`${GRAPH_BASE}/${igUserId}/media`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, access_token: token }),
    });
    if (!res.ok) throw new Error(`Instagram carousel container failed: ${await res.text()}`);
    return ((await res.json()) as { id: string }).id;
  };

  const children: string[] = [];
  for (const imageUrl of params.imageUrls) {
    const id = await post({ image_url: imageUrl, is_carousel_item: true });
    await waitForContainerReady(id, token);
    children.push(id);
  }

  const parentBody: Record<string, unknown> = {
    media_type: "CAROUSEL",
    children: children.join(","),
    caption: params.caption,
  };
  const collaborators = [...new Set(params.collaborators ?? [])];
  // One untaggable account must not sink the whole invite list: when Meta
  // names the bad username, drop only that one and retry with the rest (same
  // as single-photo posts). Any other failure drops every collaborator.
  let remaining = collaborators;
  let creationId: string;
  for (;;) {
    try {
      creationId = await post(remaining.length ? { ...parentBody, collaborators: remaining } : parentBody);
      break;
    } catch (err) {
      if (!remaining.length) throw err;
      const msg = err instanceof Error ? err.message : String(err);
      const brace = msg.indexOf("{");
      const bad = brace >= 0 ? extractUntaggableUsername(msg.slice(brace)) : null;
      console.error(`Carousel collaborator invite failed for [${remaining.join(", ")}], retrying:`, err);
      remaining = bad && remaining.includes(bad) ? remaining.filter((u) => u !== bad) : [];
    }
  }
  await waitForContainerReady(creationId, token);

  const publishRes = await fetch(`${GRAPH_BASE}/${igUserId}/media_publish`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ creation_id: creationId, access_token: token }),
  });
  if (!publishRes.ok) {
    throw new Error(`Instagram carousel publish failed: ${publishRes.status} ${await publishRes.text()}`);
  }
  return ((await publishRes.json()) as { id: string }).id;
}

export interface AccountMedia {
  id: string;
  timestamp: string;
}

// Every recent post on the connected Instagram account, regardless of
// whether it was published through this app or posted manually straight from
// Instagram -- the comment sweep needs this account-wide view since a
// manually-posted photo has no corresponding row (and no ig_media_id) in the
// app's own database at all.
export async function getRecentAccountMedia(): Promise<AccountMedia[]> {
  const token = await getPageToken();
  const igUserId = process.env.IG_BUSINESS_ACCOUNT_ID;
  if (!token || !igUserId) return [];

  const res = await fetch(
    `${GRAPH_BASE}/${igUserId}/media?fields=id,timestamp&limit=50&access_token=${token}`
  );
  if (!res.ok) {
    console.error("Fetching account media failed:", await res.text());
    return [];
  }
  const data = (await res.json()) as { data?: AccountMedia[] };
  return data.data ?? [];
}

export interface MediaComment {
  id: string;
  text: string;
}

// Top-level comments only -- replies live under a nested `replies` edge and
// are never returned here, so there's no risk of the sweep seeing its own
// past replies and looping on them.
export async function getMediaComments(mediaId: string): Promise<MediaComment[]> {
  const token = await getPageToken();
  if (!token) return [];

  const res = await fetch(`${GRAPH_BASE}/${mediaId}/comments?fields=id,text&access_token=${token}`);
  if (!res.ok) {
    console.error(`Fetching comments for media ${mediaId} failed:`, await res.text());
    return [];
  }
  const data = (await res.json()) as { data?: MediaComment[] };
  return data.data ?? [];
}

export async function replyToComment(commentId: string, message: string): Promise<void> {
  const token = await getPageToken();
  if (!token) return;

  const res = await fetch(`${GRAPH_BASE}/${commentId}/replies`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, access_token: token }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Comment reply failed: ${res.status} ${body}`);
  }
}

export interface ShareResult {
  ok: boolean;
  fbPostId: string | null;
}

// Failures here should never break the main post-publishing flow, so every
// error is caught and logged -- but the caller gets a result back so it can
// record share status (and the Facebook post id, for later deletion) instead
// of the failure vanishing silently.
export async function shareNewPost(post: SocialPost): Promise<ShareResult> {
  const results = await Promise.allSettled([
    post.existingFbPostId ? Promise.resolve(post.existingFbPostId) : postToFacebookPage(post),
    postToInstagramStory(post),
  ]);

  let ok = true;
  let fbPostId: string | null = null;
  const [fbResult, igResult] = results;

  if (fbResult.status === "fulfilled") {
    fbPostId = fbResult.value;
  } else {
    console.error("Social share failed:", fbResult.reason);
    ok = false;
  }
  if (igResult.status === "rejected") {
    console.error("Social share failed:", igResult.reason);
    ok = false;
  }

  return { ok, fbPostId };
}

// The handles to tag and invite for a post. If the submitter confirmed their
// own list when approving, that wins; otherwise it's whatever the article's
// links say.
export function resolveInstagramHandles(post: { sources: string; collab_handles?: string | null }): {
  instagramHandle: string | null;
  collaboratorHandles: string[];
} {
  if (post.collab_handles != null) {
    try {
      const list = (JSON.parse(post.collab_handles) as unknown[]).filter((h): h is string => typeof h === "string");
      return { instagramHandle: list[0] ?? null, collaboratorHandles: list.slice(1) };
    } catch {
      // unreadable -- fall through to the article's links
    }
  }
  return getInstagramHandlesFromSources(post.sources);
}

// Turns what a person typed ("@a, b  https://instagram.com/c") into clean,
// de-duplicated handles. Instagram allows at most 3 collaborators per post.
export function parseHandleList(raw: string, max = 3): string[] {
  const handles: string[] = [];
  for (const token of raw.split(/[\s,;]+/).filter(Boolean)) {
    const fromUrl = /^https?:\/\//i.test(token) || /instagram\.com/i.test(token)
      ? extractInstagramHandle(token.startsWith("http") ? token : `https://${token}`)
      : null;
    const handle = (fromUrl ?? token.replace(/^@/, "")).toLowerCase();
    if (/^[a-z0-9._]{1,30}$/.test(handle) && !handles.includes(handle)) handles.push(handle);
  }
  return handles.slice(0, max);
}
