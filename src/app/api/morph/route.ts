import { morphGraph } from "@/agent";
import { resolveRequestedModel } from "@/lib/models";
import type { MonidReceipt, MorphRequestHooks, VideoMetaEvent } from "@/lib/monid";
import {
  crosscheckRedditViaMonid,
  extractTikTokUrl,
  extractYouTubeId,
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
  currentVideo?: VideoMetaEvent | null;
  previousCode?: string;
}

function extractChunkText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    let out = "";
    for (const part of content) {
      if (typeof part === "string") out += part;
      else if (part && typeof part === "object" && "type" in part && (part as { type?: string }).type === "text") {
        const text = (part as { text?: unknown }).text;
        if (typeof text === "string") out += text;
      }
    }
    return out;
  }
  return "";
}

function stripFences(raw: string): string {
  return raw.replace(/^```(?:openui|openui-lang|text)?\s*\n?/i, "").replace(/\n?```\s*$/, "");
}

function extractRedditKeywords(input: string, title?: string): string {
  const stop = new Set([
    "how", "to", "make", "the", "a", "an", "at", "in", "on", "for", "with", "of", "and", "or",
    "vs", "review", "cross", "check", "reddit", "long", "term", "owner", "complaints", "tutorial",
    "explained", "authentic", "home", "recipe", "video", "youtube", "tiktok", "best", "guide",
  ]);
  const words = `${input} ${title ?? ""}`
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !stop.has(w));
  const unique = Array.from(new Set(words));
  return unique.slice(0, 3).join(" ");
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
      };

      try {
        const isFollowUp = Boolean(body.currentVideo && body.previousCode);
        let userPrompt = rawInput;

        if (!isFollowUp) {
          // Deterministic Monid ingestion BEFORE OpenUI generation:
          // guarantees live video embed, real transcript timestamps, real viewer comments, and live Monid receipts!
          let targetVideo = extractTikTokUrl(rawInput) ?? extractYouTubeId(rawInput);

          if (!targetVideo) {
            const cleanQuery = rawInput.split(/[—–|]/)[0]?.trim() || rawInput;
            try {
              const hits = await searchVideosViaMonid(cleanQuery, {
                limit: 5,
                signal: request.signal,
                hooks,
              });
              if (hits.length > 0) {
                // Prefer high-views tutorial/explainer under 35 minutes so transcript is dense and crisp
                const preferred =
                  hits
                    .filter((h) => h.durationSeconds === 0 || (h.durationSeconds >= 90 && h.durationSeconds <= 2100))
                    .sort((a, b) => b.views - a.views)[0] ?? hits[0];
                targetVideo = preferred.url;
              }
            } catch (searchErr) {
              send("status", {
                message: `YouTube search warning (${searchErr instanceof Error ? searchErr.message : "retry"}) — continuing...`,
              });
            }
          }

          let bundle: IngestedVideoBundle | null = null;
          let redditData: Awaited<ReturnType<typeof crosscheckRedditViaMonid>> | null = null;

          if (targetVideo) {
            const wantsReddit = /\b(reddit|review|vs|compare|verdict|claim|fact|worth|buy)\b/i.test(rawInput);
            const ingestPromise = ingestVideoViaMonid(targetVideo, {
              signal: request.signal,
              hooks,
            });
            const redditPromise = wantsReddit
              ? crosscheckRedditViaMonid(extractRedditKeywords(rawInput), {
                  postedWithin: "all-time",
                  fetchTopThreadComments: false,
                  signal: request.signal,
                  hooks,
                }).catch(() => null)
              : Promise.resolve(null);

            const [ingested, reddit] = await Promise.all([ingestPromise, redditPromise]);
            bundle = ingested;
            redditData = reddit;
          }

          if (bundle) {
            send("status", { message: "Synthesizing live interactive OpenUI workspace..." });
            const parts = [
              `User request: ${rawInput}`,
              body.modeHint ? `Preferred workspace style hint: ${body.modeHint}` : "",
              `## LIVE VIDEO DATA ALREADY INGESTED VIA MONID (DO NOT RE-INGEST THIS VIDEO)`,
              `- Platform: ${bundle.video.platform}`,
              `- Title: ${bundle.video.title}`,
              `- Channel: ${bundle.video.channel}`,
              `- Duration: ${bundle.durationFormatted ?? "Unknown"}`,
              `- URL: ${bundle.video.url}`,
              bundle.description ? `\n### Video Description\n${bundle.description}` : "",
              `\n### Timestamped Transcript (use these exact integer seconds in TimestampJump)\n${bundle.transcript || "(No captions returned; synthesize from title, description & comments.)"}`,
              `\n### Top Real Viewer Comments (mine real fixes, warnings, tips & pushback for CommentErrata — NEVER invent fake comment authors)\n${JSON.stringify(bundle.topComments)}`,
              redditData && redditData.posts.length > 0
                ? `\n### Live Reddit Cross-Check via Monid (render MonidSourceCard using these real URLs)\n${JSON.stringify(redditData.posts)}`
                : "",
              `\nNow output ONLY pure, valid OpenUI Lang starting with \`root = Col(...)\` that transforms this exact video into a richly interactive workspace.`,
            ];
            userPrompt = parts.filter(Boolean).join("\n");
          }
        } else {
          send("status", { message: "Morphing workspace..." });
          userPrompt = [
            `Active video already loaded: "${body.currentVideo!.title}" by ${body.currentVideo!.channel} (${body.currentVideo!.url}).`,
            `User wants to transform or refine the current interactive workspace: "${rawInput}"`,
            `Previous OpenUI Lang workspace (preserve real video facts, timestamps, and viewer comments while applying the user's transformation):`,
            body.previousCode!.slice(0, 6500),
            `If the user asked for Reddit verification or extra Monid data, call the relevant Monid tool first, then output ONLY pure OpenUI Lang starting with \`root = Col(...)\`.`,
          ].join("\n\n");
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

        let accumulated = "";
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
            send("status", { message: "Streaming live OpenUI workspace..." });
          }

          accumulated += delta;
          send("chunk", { text: stripFences(accumulated) });
        }

        if (!accumulated.trim()) {
          send("error", {
            message: "The model completed without generating an OpenUI workspace. Please try again.",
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
