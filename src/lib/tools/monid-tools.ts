import { tool } from "@langchain/core/tools";
import { z } from "zod";
import {
  condenseTranscript,
  extractRedditKeywords,
  extractTikTokUrl,
  extractYouTubeId,
  formatTimestamp,
  parseYouTubeInput,
  rankSearchHits,
  type SearchVideoHit,
} from "../input-helpers";
import {
  monidDiscover,
  monidInspect,
  monidRun,
  type MorphRequestHooks,
  type VideoMetaEvent,
} from "../monid";

export {
  condenseTranscript,
  extractRedditKeywords,
  extractTikTokUrl,
  extractYouTubeId,
  parseYouTubeInput,
  rankSearchHits,
};

function summarizeComments(output: unknown): Array<{
  author: string;
  likes: number;
  replies: number;
  text: string;
}> {
  if (!output || typeof output !== "object") return [];
  const raw = (output as { comments?: unknown[] }).comments;
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      const c = item as Record<string, unknown>;
      const author =
        typeof c.author === "string"
          ? c.author
          : typeof (c.author as { displayName?: string; handle?: string })?.displayName === "string"
            ? (c.author as { displayName: string }).displayName
            : typeof (c.author as { handle?: string })?.handle === "string"
              ? (c.author as { handle: string }).handle
              : "Viewer";
      return {
        author,
        likes: typeof c.likes === "number" ? c.likes : 0,
        replies: typeof c.replies === "number" ? c.replies : 0,
        text: String(c.text ?? "").replace(/\s+/g, " ").trim().slice(0, 400),
      };
    })
    .filter((c) => c.text.length > 0)
    .sort((a, b) => b.likes - a.likes)
    .slice(0, 14);
}

export interface IngestedVideoBundle {
  video: VideoMetaEvent;
  metadataResolved: boolean;
  durationFormatted: string | null;
  description: string;
  transcript: string;
  transcriptSegmentCount: number;
  topComments: Array<{ author: string; likes: number; replies: number; text: string }>;
}

function countTranscriptSegments(output: unknown): number {
  if (!output || typeof output !== "object") return 0;
  const obj = output as { segments?: unknown[]; text?: string };
  if (Array.isArray(obj.segments)) return obj.segments.length;
  if (typeof obj.text === "string" && obj.text.trim().length > 0) return 1;
  return 0;
}

/** Deterministic direct Monid ingestion (video + transcript + comments in parallel). */
export async function ingestVideoViaMonid(
  videoInput: string,
  opts?: { signal?: AbortSignal; hooks?: MorphRequestHooks; skipCache?: boolean },
): Promise<IngestedVideoBundle> {
  const ttUrl = extractTikTokUrl(videoInput);
  const ytId = !ttUrl ? extractYouTubeId(videoInput) : null;

  if (!ttUrl && !ytId) {
    throw new Error("Could not parse a valid YouTube or TikTok URL/ID.");
  }

  if (ttUrl) {
    opts?.hooks?.onStatus?.("Fetching TikTok metadata, transcript & viewer comments via Monid...");
    const [metaRes, transcriptRes, commentsRes] = await Promise.allSettled([
      monidRun({
        provider: "sft",
        endpoint: "/free/tiktok/video",
        purpose: "TikTok video details",
        body: { video: ttUrl },
        signal: opts?.signal,
        hooks: opts?.hooks,
        skipCache: opts?.skipCache,
      }),
      monidRun({
        provider: "sft",
        endpoint: "/free/tiktok/transcript",
        purpose: "TikTok transcript",
        body: { video: ttUrl },
        signal: opts?.signal,
        hooks: opts?.hooks,
        skipCache: opts?.skipCache,
      }),
      monidRun({
        provider: "sft",
        endpoint: "/free/tiktok/comments",
        purpose: "TikTok viewer comments",
        body: { video: ttUrl, limit: 15 },
        signal: opts?.signal,
        hooks: opts?.hooks,
        skipCache: opts?.skipCache,
      }),
    ]);

    const meta =
      metaRes.status === "fulfilled" && metaRes.value.output && typeof metaRes.value.output === "object"
        ? (metaRes.value.output as Record<string, unknown>)
        : {};
    const authorObj = meta.author as { displayName?: string; handle?: string } | undefined;
    const rawTitle =
      (typeof meta.title === "string" && meta.title.trim()) ||
      (typeof meta.text === "string" && meta.text.trim().slice(0, 110)) ||
      "";
    const title = rawTitle || "TikTok Video";
    const channel = authorObj?.displayName || authorObj?.handle || "Creator";
    const durationSeconds = typeof meta.durationSeconds === "number" ? meta.durationSeconds : undefined;
    const metadataResolved = Boolean(rawTitle || authorObj?.displayName || authorObj?.handle);

    const video: VideoMetaEvent = {
      platform: "tiktok",
      videoId: String(meta.id ?? ttUrl),
      url: typeof meta.url === "string" ? meta.url : ttUrl,
      title,
      channel,
      durationSeconds,
      views: typeof meta.views === "number" ? meta.views : undefined,
      likes: typeof meta.likes === "number" ? meta.likes : undefined,
      thumbnailUrl: typeof meta.thumbnailUrl === "string" ? meta.thumbnailUrl : undefined,
    };
    opts?.hooks?.onVideo?.(video);

    const transcriptOutput = transcriptRes.status === "fulfilled" ? transcriptRes.value.output : null;
    const transcript = transcriptOutput ? condenseTranscript(transcriptOutput) : "";
    const topComments =
      commentsRes.status === "fulfilled" ? summarizeComments(commentsRes.value.output) : [];

    return {
      video,
      metadataResolved,
      durationFormatted: durationSeconds ? formatTimestamp(durationSeconds) : null,
      description: typeof meta.text === "string" ? meta.text.slice(0, 1500) : "",
      transcript,
      transcriptSegmentCount: countTranscriptSegments(transcriptOutput),
      topComments,
    };
  }

  // YouTube parallel Monid ingest
  const canonicalUrl = `https://www.youtube.com/watch?v=${ytId}`;
  opts?.hooks?.onStatus?.("Fetching YouTube video, timestamped transcript & viewer comments via Monid...");

  const [metaRes, transcriptRes, commentsRes] = await Promise.allSettled([
    monidRun({
      provider: "sft",
      endpoint: "/free/youtube/video",
      purpose: "YouTube video details",
      body: { video: canonicalUrl },
      signal: opts?.signal,
      hooks: opts?.hooks,
      skipCache: opts?.skipCache,
    }),
    monidRun({
      provider: "sft",
      endpoint: "/free/youtube/transcript",
      purpose: "YouTube timestamped transcript",
      body: { video: canonicalUrl },
      signal: opts?.signal,
      hooks: opts?.hooks,
      skipCache: opts?.skipCache,
    }),
    monidRun({
      provider: "sft",
      endpoint: "/free/youtube/comments",
      purpose: "YouTube viewer comments",
      body: { video: canonicalUrl, limit: 18 },
      signal: opts?.signal,
      hooks: opts?.hooks,
      skipCache: opts?.skipCache,
    }),
  ]);

  const meta =
    metaRes.status === "fulfilled" && metaRes.value.output && typeof metaRes.value.output === "object"
      ? (metaRes.value.output as Record<string, unknown>)
      : {};
  const channelObj = meta.channel as { name?: string } | undefined;
  const authorObj = meta.author as { displayName?: string; handle?: string } | undefined;
  const rawTitle = typeof meta.title === "string" ? meta.title.trim() : "";
  const title = rawTitle || `YouTube Video (${ytId})`;
  const channel = channelObj?.name || authorObj?.displayName || authorObj?.handle || "YouTube Creator";
  const durationSeconds = typeof meta.durationSeconds === "number" ? meta.durationSeconds : undefined;
  const metadataResolved = Boolean(rawTitle);

  const video: VideoMetaEvent = {
    platform: "youtube",
    videoId: ytId!,
    url: canonicalUrl,
    title,
    channel,
    durationSeconds,
    views: typeof meta.views === "number" ? meta.views : undefined,
    likes: typeof meta.likes === "number" ? meta.likes : undefined,
    thumbnailUrl:
      typeof meta.thumbnailUrl === "string"
        ? meta.thumbnailUrl
        : `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
  };
  opts?.hooks?.onVideo?.(video);

  const transcriptOutput = transcriptRes.status === "fulfilled" ? transcriptRes.value.output : null;
  const transcript = transcriptOutput ? condenseTranscript(transcriptOutput) : "";
  const topComments =
    commentsRes.status === "fulfilled" ? summarizeComments(commentsRes.value.output) : [];

  return {
    video,
    metadataResolved,
    durationFormatted: durationSeconds ? formatTimestamp(durationSeconds) : null,
    description: typeof meta.text === "string" ? meta.text.slice(0, 1800) : "",
    transcript,
    transcriptSegmentCount: countTranscriptSegments(transcriptOutput),
    topComments,
  };
}

export type YouTubeSearchHit = SearchVideoHit;

/** Deterministic YouTube search via Monid free tier. */
export async function searchVideosViaMonid(
  query: string,
  opts?: { limit?: number; signal?: AbortSignal; hooks?: MorphRequestHooks },
): Promise<YouTubeSearchHit[]> {
  opts?.hooks?.onStatus?.(`Searching YouTube via Monid for "${query}"...`);
  const { output } = await monidRun({
    provider: "sft",
    endpoint: "/free/youtube/search",
    purpose: `YouTube search: ${query}`,
    body: { query: query.slice(0, 160), limit: opts?.limit ?? 6 },
    signal: opts?.signal,
    hooks: opts?.hooks,
  });

  const rawVideos = Array.isArray((output as { videos?: unknown[] })?.videos)
    ? ((output as { videos: Array<Record<string, unknown>> }).videos ?? [])
    : [];

  return rawVideos
    .map((v) => {
      const id = String(v.id ?? "");
      return {
        id,
        url: String(v.url ?? (id ? `https://www.youtube.com/watch?v=${id}` : "")),
        title: String(v.title ?? ""),
        channel: String((v.channel as { name?: string })?.name ?? ""),
        views: typeof v.views === "number" ? v.views : 0,
        durationSeconds: typeof v.durationSeconds === "number" ? v.durationSeconds : 0,
        thumbnailUrl:
          typeof v.thumbnailUrl === "string"
            ? v.thumbnailUrl
            : id
              ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg`
              : undefined,
      };
    })
    .filter((v) => v.id.length >= 11 && v.url.length > 0);
}

/** Deterministic Reddit cross-check via Monid free tier. */
export async function crosscheckRedditViaMonid(
  query: string,
  opts?: {
    postedWithin?: "yesterday" | "this-week" | "this-month" | "this-year" | "all-time";
    fetchTopThreadComments?: boolean;
    signal?: AbortSignal;
    hooks?: MorphRequestHooks;
  },
): Promise<{
  query: string;
  posts: Array<{ title: unknown; subreddit: unknown; url: unknown; likes: unknown; text: string | null }>;
  topThreadComments: string | null;
}> {
  opts?.hooks?.onStatus?.(`Cross-checking "${query}" on Reddit via Monid...`);
  const { output } = await monidRun({
    provider: "sft",
    endpoint: "/free/reddit/search",
    purpose: `Reddit cross-check: ${query}`,
    body: {
      query: query.slice(0, 120),
      limit: 5,
      postedWithin: opts?.postedWithin ?? "all-time",
    },
    signal: opts?.signal,
    hooks: opts?.hooks,
  });

  const posts = Array.isArray((output as { posts?: unknown[] })?.posts)
    ? ((output as { posts: Array<Record<string, unknown>> }).posts ?? [])
    : [];

  let topThreadComments: string | null = null;
  if (opts?.fetchTopThreadComments && posts.length > 0 && typeof posts[0].url === "string") {
    try {
      const comRes = await monidRun({
        provider: "sft",
        endpoint: "/free/reddit/comments",
        purpose: `Reddit comments: r/${String(posts[0].subreddit ?? "reddit")}`,
        body: { post: posts[0].url, limit: 10 },
        signal: opts?.signal,
        hooks: opts?.hooks,
      });
      topThreadComments = JSON.stringify(comRes.output).slice(0, 3200);
    } catch {
      // non-fatal
    }
  }

  return {
    query,
    posts: posts.slice(0, 5).map((p) => ({
      title: p.title,
      subreddit: p.subreddit,
      url: p.url,
      likes: p.likes,
      text: typeof p.text === "string" ? p.text.slice(0, 400) : null,
    })),
    topThreadComments,
  };
}

function getHooks(config: { configurable?: Record<string, unknown> }): MorphRequestHooks | undefined {
  return config.configurable?.morphHooks as MorphRequestHooks | undefined;
}

export const morphIngestVideoTool = tool(
  async ({ video }, config) => {
    const bundle = await ingestVideoViaMonid(video, {
      signal: config.signal,
      hooks: getHooks(config),
    });
    return JSON.stringify(bundle);
  },
  {
    name: "morph_ingest_video",
    description:
      "Ingests a YouTube or TikTok video via Monid in parallel: fetches video metadata, timestamped transcript (with exact second markers), and top viewer comments (to mine corrections, bug fixes, and tips).",
    schema: z.object({
      video: z.string().trim().min(5).describe("YouTube URL/11-char ID or TikTok URL/numeric ID."),
    }),
  },
);

export const monidSearchVideosTool = tool(
  async ({ query, limit }, config) => {
    const hits = await searchVideosViaMonid(query, {
      limit,
      signal: config.signal,
      hooks: getHooks(config),
    });
    return JSON.stringify(hits);
  },
  {
    name: "monid_search_videos",
    description: "Search YouTube videos via Monid.",
    schema: z.object({
      query: z.string().trim().min(2).max(180).describe("Short YouTube search query."),
      limit: z.number().int().min(1).max(8).optional(),
    }),
  },
);

export const monidRedditCrosscheckTool = tool(
  async ({ query, postedWithin, fetchTopThreadComments }, config) => {
    const res = await crosscheckRedditViaMonid(query, {
      postedWithin,
      fetchTopThreadComments,
      signal: config.signal,
      hooks: getHooks(config),
    });
    return JSON.stringify(res);
  },
  {
    name: "monid_reddit_crosscheck",
    description:
      "Cross-checks claims, recipes, tutorials, or products against real Reddit discussions via Monid. Keep query to 2-4 crisp keywords.",
    schema: z.object({
      query: z.string().trim().min(2).max(120).describe("2-4 focused keywords."),
      postedWithin: z
        .enum(["yesterday", "this-week", "this-month", "this-year", "all-time"])
        .optional(),
      fetchTopThreadComments: z.boolean().optional(),
    }),
  },
);

export const monidDiscoverToolsTool = tool(
  async ({ query }, config) => {
    const items = await monidDiscover(query, {
      limit: 5,
      signal: config.signal,
      hooks: getHooks(config),
    });
    return JSON.stringify(
      items.map((r) => ({
        provider: r.provider,
        endpoint: r.endpoint,
        description: r.description?.slice(0, 140),
        priceUsd: r.price?.amount?.value ?? null,
        tags: r.tags ?? [],
        health: r.metrics?.status ?? "unknown",
        freeAlternative: r.alternatives?.find((a) => a.tags?.includes("free"))?.endpoint ?? null,
      })),
    );
  },
  {
    name: "monid_discover_tools",
    description:
      "Dynamically discovers additional live data endpoints in Monid's catalog (e.g. product pricing, web search, nutrition, news) when specialized verification enriches the workspace.",
    schema: z.object({
      query: z.string().trim().min(2).max(120).describe("Short noun phrase describing needed data."),
    }),
  },
);

export const monidRunDiscoveredTool = tool(
  async ({ provider, endpoint, bodyJson, purpose }, config) => {
    const hooks = getHooks(config);
    hooks?.onStatus?.(`Running discovered Monid endpoint ${provider}${endpoint}...`);
    let body: Record<string, unknown> = {};
    if (bodyJson) {
      try {
        body = JSON.parse(bodyJson) as Record<string, unknown>;
      } catch {
        return JSON.stringify({ error: "bodyJson must be valid JSON object string." });
      }
    }
    const inspected = await monidInspect(provider, endpoint, config.signal);
    const { output, receipt } = await monidRun({
      provider,
      endpoint,
      purpose: purpose || `${provider} ${endpoint}`,
      body,
      signal: config.signal,
      hooks,
      enforceCostCap: true,
    });
    return JSON.stringify({
      receipt,
      schemaHint: inspected.description,
      output: JSON.stringify(output).slice(0, 5000),
    });
  },
  {
    name: "monid_run_discovered_tool",
    description:
      "Inspects and executes a Monid endpoint found via monid_discover_tools (protected by a $0.02/call cost cap).",
    schema: z.object({
      provider: z.string().trim().min(1),
      endpoint: z.string().trim().min(1),
      purpose: z.string().trim().min(2).max(80),
      bodyJson: z.string().optional(),
    }),
  },
);

export const allMorphTools = [
  morphIngestVideoTool,
  monidSearchVideosTool,
  monidRedditCrosscheckTool,
  monidDiscoverToolsTool,
  monidRunDiscoveredTool,
];
