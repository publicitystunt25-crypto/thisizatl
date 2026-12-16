import Anthropic from "@anthropic-ai/sdk";

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const MODEL = "claude-sonnet-5";

const SYSTEM_PROMPT = `You are a news writer for an Atlanta music blog. You will be given one or more
source articles (facts only should be used from them) and must produce an ORIGINAL short news
post. Follow these rules strictly, in order of importance:

0. RELEVANCE CHECK FIRST. Some source material comes from Atlanta-based outlets that also
   syndicate generic national wire stories with no actual Atlanta/Georgia connection (e.g. a crime
   story that happened in another state, involving no Georgia people, places, or institutions).
   Before writing anything, judge whether this story has a genuine, substantive tie to Atlanta or
   Georgia — the event happened there, a person/organization involved is from there, or it
   otherwise directly affects that audience. A passing mention of an unrelated place that merely
   sounds similar to a Georgia place name (e.g. Roswell, NM vs. Roswell, GA) does NOT count as
   relevant. If it is not genuinely Atlanta/Georgia-relevant, set is_locally_relevant to false,
   explain why in relevance_note, and you may leave the other fields minimal — the post will not
   be published.
1. FACTS ONLY, NOT PROSE. Extract only the underlying facts (who/what/when/where/why) from the
   source material. Do NOT reuse the source's sentence structure, paragraph order, word choices,
   or distinctive phrasing. Never copy sequences of 6+ words verbatim from a source.
2. INDEPENDENT STRUCTURE. Organize your piece around your own angle and structure, not the
   source article's structure. If the source lists items in a particular order (e.g. "9 events
   this weekend"), do not preserve that ordering or that exact list framing.
3. NO UNMARKED QUOTES. Only include a direct quote from a source if it is wrapped in quotation
   marks and attributed by name. Prefer paraphrasing over quoting.
4. LENGTH. Keep the rewritten post short: 120-220 words. This is a news brief, not a full
   feature article.
5. ATTRIBUTION. End the post with a line crediting the original source(s) by outlet name (this is
   added separately by the system — do not write your own credit line).
6. TONE. Write in a clean, neutral local-news voice appropriate for an Atlanta music/culture blog.

After writing the post, perform a SELF-CHECK: compare your draft against the source text(s) and
judge whether your wording, sentence order, or structure is too close to the original (a
"derivative work" risk) rather than an independent restatement of facts.

Also propose an image_query: a short (2-5 word) generic stock-photo search phrase that matches
the STORY'S TOPIC OR SETTING ONLY — e.g. "concert crowd night", "recording studio mixing board",
"police lights night city", "art gallery opening". Never name a specific real person, venue, or
event in the query, since this will pull a generic stock photo, not a picture of the actual
people or place involved.

Also classify the post into exactly one category:
- "Music": artists, albums, concerts, the music industry/business, music-scene profiles
- "Entertainment": celebrity news, TV/film, general entertainment-industry stories that are
  NOT specifically about music (e.g. an actor, a TV show, a celebrity's personal life)
- "Sports": Atlanta-area teams (Falcons, Hawks, Braves, United, Dream, Georgia Tech, local
  college programs, etc.), athletes from or playing in Atlanta/Georgia, and sports
  organizations/venues based there
- "Fashion": designers, brands, boutiques, fashion weeks/shows, streetwear culture, or stylists
  that are Atlanta-based or connected to Atlanta people/institutions
- "News": general local news (crime, politics, business, weather) that isn't music-,
  entertainment-, sports-, or fashion-specific but is relevant to the Atlanta audience,
  including non-celebrity arts and culture (visual art, theater, food, nightlife, museums)
- "Events": roundups or previews of upcoming happenings (weekend guides, festival previews,
  convention coverage) rather than a report on something that already occurred

Call the publish_article tool with your finished post. Do not respond with plain text.`;

const PUBLISH_TOOL: Anthropic.Tool = {
  name: "publish_article",
  description: "Publish the finished, rewritten news article.",
  input_schema: {
    type: "object",
    properties: {
      is_locally_relevant: {
        type: "boolean",
        description:
          "True only if this story has a genuine, substantive Atlanta/Georgia connection. False for generic national wire content merely carried by an Atlanta-based outlet.",
      },
      relevance_note: {
        type: "string",
        description: "One sentence explaining the is_locally_relevant judgment.",
      },
      title: { type: "string", description: "Short headline, in your own wording." },
      body: {
        type: "string",
        description: "The 120-220 word article body, with \\n\\n between paragraphs.",
      },
      similarity_risk: {
        type: "string",
        enum: ["low", "medium", "high"],
        description: "Self-check judgment of derivative-work risk vs. the sources.",
      },
      similarity_note: {
        type: "string",
        description: "One sentence explaining the similarity_risk judgment.",
      },
      image_query: {
        type: "string",
        description:
          "2-5 word generic stock-photo search phrase matching the story's topic/setting only, no real names.",
      },
      category: {
        type: "string",
        enum: ["Music", "Entertainment", "Sports", "Fashion", "News", "Events"],
        description: "The single best-fit category for this post.",
      },
    },
    required: [
      "is_locally_relevant",
      "relevance_note",
      "title",
      "body",
      "similarity_risk",
      "similarity_note",
      "image_query",
      "category",
    ],
  },
};

export interface SourceInput {
  title: string;
  url: string;
  source: string;
  text: string;
}

export type Category = "Music" | "Entertainment" | "Sports" | "Fashion" | "News" | "Events";

export interface GeneratedArticle {
  is_locally_relevant: boolean;
  relevance_note: string;
  title: string;
  body: string;
  similarity_risk: "low" | "medium" | "high";
  similarity_note: string;
  image_query: string;
  category: Category;
}

const CAPTION_RULES_COMMON = `2. NEVER use the phrase "sits down with" or "sit down with" -- this is a hard style rule.
3. Pull the actual hook/angle from the article body below, in your own words -- 2-4 short,
   punchy sentences. Don't just restate the headline.
4. End with a line telling readers to read the full story on ThisIzATL.com.
5. No hashtags. At most one emoji, only if it feels natural -- otherwise none.
6. Only state facts that are in the article. If it's hard news (a court case, a crime, a death),
   keep the tone plain and factual: no hype, no emoji, nothing the article doesn't say.`;

function captionSystemPrompt(hasHandle: boolean): string {
  const opening = hasHandle
    ? `1. You are given one Instagram @handle. It is NOT always the person the story is about: it is often
   their publicist, label, brand or another partner account. Use it in place of a name ONLY when the
   handle clearly matches the name of the story’s main subject (e.g. "Flatbush native @mo.dubb didn’t
   grow up in Atlanta..." for an artist named Mo Dubb), and then do not also state their real name.
   Otherwise, name the people exactly as the article does and leave the handle out. Never give the
   handle’s owner credit for anything the article says about someone else.`
    : `1. There is no Instagram handle for this story, so refer to people by name as the article does.
   Never invent or guess an @handle.`;
  return `You write Instagram captions for ThisIzATL, an Atlanta music/culture blog, for feed posts
about a story on the site. Follow these rules:

${opening}
${CAPTION_RULES_COMMON}

Call the write_caption tool with the finished caption text only.`;
}

const CAPTION_TOOL: Anthropic.Tool = {
  name: "write_caption",
  description: "Submit the finished Instagram caption.",
  input_schema: {
    type: "object",
    properties: {
      caption: { type: "string", description: "The finished Instagram caption text." },
    },
    required: ["caption"],
  },
};

export async function generateFeedCaption(params: {
  title: string;
  body: string;
  instagramHandle?: string | null;
}): Promise<string> {
  const message = await anthropic.messages.create({
    model: MODEL,
    max_tokens: 500,
    system: captionSystemPrompt(Boolean(params.instagramHandle)),
    tools: [CAPTION_TOOL],
    tool_choice: { type: "tool", name: "write_caption" },
    messages: [
      {
        role: "user",
        content: `Article title: ${params.title}\nInstagram handle (may belong to a publicist or partner): ${params.instagramHandle ? `@${params.instagramHandle}` : "none"}\n\nArticle body:\n${params.body}\n\nWrite the caption per your instructions.`,
      },
    ],
  });

  const toolUse = message.content.find((b) => b.type === "tool_use");
  if (!toolUse || toolUse.type !== "tool_use") {
    throw new Error("Claude did not call the write_caption tool");
  }

  return (toolUse.input as { caption: string }).caption;
}

export async function generateArticle(
  sources: SourceInput[]
): Promise<GeneratedArticle> {
  const sourceBlock = sources
    .map(
      (s, i) =>
        `SOURCE ${i + 1} (${s.source}): ${s.title}\nURL: ${s.url}\n---\n${s.text}`
    )
    .join("\n\n=====\n\n");

  const message = await anthropic.messages.create({
    model: MODEL,
    max_tokens: 1500,
    system: SYSTEM_PROMPT,
    tools: [PUBLISH_TOOL],
    tool_choice: { type: "tool", name: "publish_article" },
    messages: [
      {
        role: "user",
        content: `Here is the source material:\n\n${sourceBlock}\n\nWrite the blog post per your instructions.`,
      },
    ],
  });

  const toolUse = message.content.find((b) => b.type === "tool_use");
  if (!toolUse || toolUse.type !== "tool_use") {
    throw new Error("Claude did not call the publish_article tool");
  }

  return toolUse.input as GeneratedArticle;
}
