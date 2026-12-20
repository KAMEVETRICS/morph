import { morphGraph } from "@/agent";
import {
  extractRedditKeywords,
  extractTikTokUrl,
  parseYouTubeInput,
  rankSearchHits,
  type SearchVideoHit,
} from "@/lib/input-helpers";
import { resolveRequestedModel } from "@/lib/models";
import type {
  MonidReceipt,
  MorphRequestHooks,
  SourceEvidenceMeta,
  VideoMetaEvent,
} from "@/lib/monid";
import {
  crosscheckRedditViaMonid,
  ingestVideoViaMonid,
  searchVideosViaMonid,
  type IngestedVideoBundle,
} from "@/lib/tools/monid-tools";
import { HumanMessage } from "@langchain/core/messages";

export const runtime = "nodejs";
export const maxDuration = 120;

interface MorphRequestBody {
  input?: string;
  model?: unknown;
  modeHint?: string;
  videoUrl?: string;
  skipCache?: boolean;
  currentVideo?: VideoMetaEvent | null;
  previousCode?: string;
  activeVariant?: string;
  sourceContext?: string;
}

function extractChunkText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    let out = "";
    for (const part of content) {
      if (typeof part === "string") out += part;
      else if (
        part &&
        typeof part === "object" &&
        "type" in part &&
        (part as { type?: string }).type === "text"
      ) {
        const text = (part as { text?: unknown }).text;
        if (typeof text === "string") out += text;
      }
    }
    return out;
  }
  return "";
}

function buildCompactSourceContext(
  bundle: IngestedVideoBundle,
  redditData: Awaited<ReturnType<typeof crosscheckRedditViaMonid>> | null,
): string {
  const parts = [
    `Video: "${bundle.video.title}" by ${bundle.video.channel} (${bundle.video.url}, duration: ${bundle.durationFormatted ?? "Unknown"})`,
    bundle.transcript
      ? `Transcript excerpts:\n${bundle.transcript.slice(0, 3400)}`
      : "Transcript: unavailable (do not invent timestamps or quotes).",
    bundle.topComments.length > 0
      ? `Top real viewer comments:\n${JSON.stringify(bundle.topComments.slice(0, 8)).slice(0, 1400)}`
      : "Viewer comments: unavailable (do not invent CommentErrata).",
    redditData && redditData.posts.length > 0
      ? `Reddit threads:\n${JSON.stringify(redditData.posts.slice(0, 4)).slice(0, 900)}`
      : "",
  ];
  return parts.filter(Boolean).join("\n\n").slice(0, 6000);
}

export async function POST(request: Request) {
  let body: MorphRequestBody;
  try {
    body = (await request.json()) as MorphRequestBody;
  } catch {
    return Response.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const rawInput = typeof body.input === "string" ? body.input.trim() : "";
  if (!rawInput) {
    return Response.json({ error: "Please enter a YouTube/TikTok URL or topic." }, { status: 400 });
  }

  const model = resolveRequestedModel(body.model);
  if (!model) {
    return Response.json({ error: "Requested model is not available in Morph." }, { status: 400 });
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const startedAt = Date.now();
      let totalCostUsd = 0;
      let closed = false;

      const send = (event: string, data: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          closed = true;
        }
      };

      const hooks: MorphRequestHooks = {
        onStatus: (message: string) => send("status", { message }),
        onReceipt: (receipt: MonidReceipt) => {
          totalCostUsd += receipt.costUsd;
          send("receipt", receipt);
        },
        onVideo: (video: VideoMetaEvent) => send("video", video),
        onAlternatives: (hits: SearchVideoHit[]) => send("alternatives", { hits }),
        onSourceMeta: (meta: SourceEvidenceMeta) => send("source_meta", meta),
      };

      try {
        const isFollowUp = Boolean(body.currentVideo && body.previousCode && !body.videoUrl);
        let userPrompt = rawInput;

        if (!isFollowUp) {
          const explicitTarget = typeof body.videoUrl === "string" && body.videoUrl.trim()
            ? body.videoUrl.trim()
            : null;
          const ttUrl = explicitTarget
            ? extractTikTokUrl(explicitTarget)
            : extractTikTokUrl(rawInput);
          const ytMatch = !ttUrl
            ? parseYouTubeInput(explicitTarget ?? rawInput)
            : null;

          let targetVideo: string | null = ttUrl ?? ytMatch?.id ?? null;
          let bundle: IngestedVideoBundle | null = null;
          let redditData: Awaited<ReturnType<typeof crosscheckRedditViaMonid>> | null = null;

          const runTopicSearch = async (queryText: string): Promise<string | null> => {
            const cleanQuery = queryText.split(/[—–|]/)[0]?.trim() || queryText;
            try {
              const hits = await searchVideosViaMonid(cleanQuery, {
                limit: 6,
                signal: request.signal,
                hooks,
              });
              if (hits.length > 0) {
                const ranked = rankSearchHits(hits, cleanQuery);
                hooks.onAlternatives?.(ranked.slice(0, 5));
                return ranked[0].url;
              }
            } catch (searchErr) {
              send("status", {
                message: `YouTube search warning (${searchErr instanceof Error ? searchErr.message : "retry"}) — continuing...`,
              });
            }
            return null;
          };

          if (!targetVideo) {
            targetVideo = await runTopicSearch(rawInput);
          }

          const wantsReddit = /\b(reddit|review|vs\.?|versus|compare|verdict|claim|fact|worth|buy)\b/i.test(
            rawInput,
          );

          if (targetVideo) {
            const ingestPromise = ingestVideoViaMonid(targetVideo, {
              signal: request.signal,
              hooks,
              skipCache: Boolean(body.skipCache),
            });
            const redditQuery = extractRedditKeywords(rawInput);
            const redditPromise =
              wantsReddit && redditQuery
                ? crosscheckRedditViaMonid(redditQuery, {
                    postedWithin: "all-time",
                    fetchTopThreadComments: false,
                    signal: request.signal,
                    hooks,
                  }).catch(() => null)
                : Promise.resolve(null);

            const [ingested, reddit] = await Promise.all([ingestPromise, redditPromise]);
            bundle = ingested;
            redditData = reddit;

            // If a bare 11-char ID failed metadata resolution, treat it as a topic search instead.
            if (ytMatch?.fromBareId && !explicitTarget && !bundle.metadataResolved && !bundle.transcript) {
              send("status", { message: `Verifying "${rawInput}" as a topic search...` });
              const fallbackUrl = await runTopicSearch(rawInput);
              if (fallbackUrl) {
                bundle = await ingestVideoViaMonid(fallbackUrl, {
                  signal: request.signal,
                  hooks,
                  skipCache: Boolean(body.skipCache),
                });
              }
            }
          }

          if (bundle) {
            const hasTranscript = bundle.transcript.trim().length > 0;
            const hasComments = bundle.topComments.length > 0;
            const hasReddit = Boolean(redditData && redditData.posts.length > 0);
            const sourceContext = buildCompactSourceContext(bundle, redditData);

            hooks.onSourceMeta?.({
              hasTranscript,
              transcriptSegmentCount: bundle.transcriptSegmentCount,
              hasComments,
              commentCount: bundle.topComments.length,
              hasReddit,
              redditCount: redditData?.posts.length ?? 0,
              sourceContext,
            });

            send("status", { message: "Building interactive OpenUI workspace..." });

            const groundingDirectives = [
              hasTranscript
                ? "Transcript captions ARE available across the full video timeline. Cite exact integer seconds in TimestampJump and StepFlow steps."
                : "NO TRANSCRIPT CAPTIONS WERE RETURNED. Do NOT render TimestampJump components or invent timestamps/verbatim transcript quotes. Label any synthesized guidance clearly as AI estimate.",
              hasComments
                ? "Real viewer comments ARE available. Render 2-3 CommentErrata cards ONLY for genuine fixes, warnings, tips, or factual corrections from real handles in topComments. Never tag purely positive praise as 'correction' (ERRATA)."
                : "NO VIEWER COMMENTS WERE RETURNED (disabled or empty). Do NOT render CommentErrata cards or invent viewer handles or quotes.",
              hasReddit
                ? "Live Reddit cross-check threads ARE available. Render MonidSourceCard using ONLY exact URLs from the Reddit JSON below, and explain the evidence behind every CompareMeter score."
                : "",
            ].filter(Boolean);

            const parts = [
              `User request: ${rawInput}`,
              body.modeHint ? `Preferred workspace style hint: ${body.modeHint}` : "",
              `## LIVE VIDEO DATA ALREADY INGESTED VIA MONID (DO NOT RE-INGEST THIS VIDEO)`,
              `- Platform: ${bundle.video.platform}`,
              `- Title: ${bundle.video.title}`,
              `- Channel: ${bundle.video.channel}`,
              `- Duration: ${bundle.durationFormatted ?? "Unknown"}`,
              `- URL: ${bundle.video.url}`,
              `\n### Grounding Rules for This Run\n${groundingDirectives.map((d) => `- ${d}`).join("\n")}`,
              bundle.description ? `\n### Video Description\n${bundle.description}` : "",
              hasTranscript
                ? `\n### Timestamped Transcript (full-timeline coverage; use these exact integer seconds)\n${bundle.transcript}`
                : "\n### Timestamped Transcript\n(Unavailable for this video.)",
              hasComments
                ? `\n### Top Real Viewer Comments\n${JSON.stringify(bundle.topComments)}`
                : "\n### Top Real Viewer Comments\n(Unavailable for this video.)",
              hasReddit && redditData
                ? `\n### Live Reddit Cross-Check via Monid\n${JSON.stringify(redditData.posts)}`
                : "",
              `\nNow output ONLY pure, valid OpenUI Lang starting with \`root = Col(...)\` that transforms this exact video into a richly interactive workspace.`,
            ];
            userPrompt = parts.filter(Boolean).join("\n");
          }
        } else {
          send("status", {
            message:
              body.activeVariant && body.activeVariant !== "primary"
                ? `Updating ${body.activeVariant} view...`
                : "Refining workspace...",
          });

          userPrompt = [
            `Active video already loaded: "${body.currentVideo!.title}" by ${body.currentVideo!.channel} (${body.currentVideo!.url}).`,
            body.activeVariant
              ? `Target view being edited: "${body.activeVariant}". Preserve the purpose and structure of this view while applying the user's request.`
              : "",
            `User wants to transform or refine this view: "${rawInput}"`,
            body.sourceContext
              ? `Grounded video source context (keep facts, timestamps, and viewer comments faithful to this data):\n${body.sourceContext.slice(0, 5000)}`
              : "",
            `Current OpenUI Lang for this view (apply the requested change cleanly while preserving existing stable IDs, valid timestamps, and real viewer comments):`,
            body.previousCode!.slice(0, 7500),
            `If the user asked for Reddit verification or extra Monid data, call the relevant Monid tool first, then output ONLY pure OpenUI Lang starting with \`root = Col(...)\`.`,
          ]
            .filter(Boolean)
            .join("\n\n");
        }

        const eventStream = await morphGraph.stream(
          {
            messages: [new HumanMessage(userPrompt)],
            model,
          },
          {
            streamMode: "messages",
            signal: request.signal,
            configurable: { morphHooks: hooks },
          },
        );

        let totalChars = 0;
        let streamingStarted = false;

        for await (const tuple of eventStream) {
          const [chunk] = tuple as unknown as [Record<string, unknown>, Record<string, unknown>];
          if (!chunk) continue;

          const msgType =
            typeof (chunk as { _getType?: () => string })._getType === "function"
              ? (chunk as { _getType: () => string })._getType()
              : (chunk as { type?: string }).type;

          if (msgType !== "ai" && msgType !== "AIMessageChunk") continue;

          const toolCalls = (chunk as { tool_call_chunks?: unknown[] }).tool_call_chunks;
          if (Array.isArray(toolCalls) && toolCalls.length > 0) continue;

          const delta = extractChunkText((chunk as { content?: unknown }).content);
          if (!delta) continue;

          if (!streamingStarted) {
            streamingStarted = true;
            send("status", { message: "Streaming live workspace..." });
          }

          totalChars += delta.length;
          send("delta", { delta });
        }

        if (totalChars === 0) {
          send("error", {
            message: "The model completed without generating a workspace. Please try again.",
          });
        } else {
          send("done", {
            model,
            totalCostUsd: Number(totalCostUsd.toFixed(6)),
            totalLatencyMs: Date.now() - startedAt,
          });
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        send("error", { message });
      } finally {
        if (!closed) {
          closed = true;
          controller.close();
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
