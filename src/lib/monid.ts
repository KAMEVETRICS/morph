import type { SearchVideoHit } from "./input-helpers";

const MONID_API_BASE = process.env.MONID_API_BASE_URL ?? "https://api.monid.ai";
const CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_DYNAMIC_COST_USD = 0.02;

export interface MonidReceipt {
  id: string;
  runId: string;
  provider: string;
  endpoint: string;
  purpose: string;
  status: "COMPLETED" | "FAILED" | "BLOCKED" | "TIMED_OUT" | "STOPPED" | "CACHED";
  latencyMs: number;
  costUsd: number;
  cached: boolean;
  summary: string;
  timestamp: string;
}

export interface VideoMetaEvent {
  platform: "youtube" | "tiktok";
  videoId: string;
  url: string;
  title: string;
  channel: string;
  durationSeconds?: number;
  views?: number;
  likes?: number;
  thumbnailUrl?: string;
}

export interface SourceEvidenceMeta {
  hasTranscript: boolean;
  transcriptSegmentCount: number;
  hasComments: boolean;
  commentCount: number;
  hasReddit: boolean;
  redditCount: number;
  /** Compact grounded digest retained for follow-up refinements & variant switches. */
  sourceContext?: string;
}

export interface MorphRequestHooks {
  onReceipt?: (receipt: MonidReceipt) => void;
  onStatus?: (message: string) => void;
  onVideo?: (video: VideoMetaEvent) => void;
  onAlternatives?: (hits: SearchVideoHit[]) => void;
  onSourceMeta?: (meta: SourceEvidenceMeta) => void;
}

interface CacheEntry {
  expiresAt: number;
  output: unknown;
  runId: string;
  costUsd: number;
  summary: string;
}

const monidCache = new Map<string, CacheEntry>();

function getMonidKey(): string {
  const key = process.env.MONID_API_KEY?.trim();
  if (!key) {
    throw new Error("MONID_API_KEY is missing from environment variables.");
  }
  return key;
}

async function monidFetch<T = Record<string, unknown>>(
  method: "GET" | "POST",
  path: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const res = await fetch(`${MONID_API_BASE}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${getMonidKey()}`,
      "Content-Type": "application/json",
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal,
  });

  const text = await res.text();
  let json: unknown;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`Monid ${path} returned non-JSON (${res.status}): ${text.slice(0, 200)}`);
  }

  if (!res.ok) {
    const errMsg =
      (json as { error?: { message?: string }; message?: string })?.error?.message ??
      (json as { message?: string })?.message ??
      text.slice(0, 200);
    throw new Error(`Monid ${path} failed (${res.status}): ${errMsg}`);
  }

  return json as T;
}

export interface MonidDiscoverItem {
  provider: string;
  endpoint: string;
  description?: string;
  label?: string;
  tags?: string[];
  price?: {
    type?: string;
    amount?: { value?: number; currency?: string };
  };
  metrics?: { status?: string; medianRunTimeMs?: number };
  alternatives?: Array<{
    endpoint: string;
    label?: string;
    tags?: string[];
    price?: { amount?: { value?: number; currency?: string } };
  }>;
}

export async function monidDiscover(
  query: string,
  options?: { limit?: number; tags?: string[]; signal?: AbortSignal; hooks?: MorphRequestHooks },
): Promise<MonidDiscoverItem[]> {
  const startedAt = Date.now();
  options?.hooks?.onStatus?.(`Discovering Monid tools for "${query}"...`);
  const res = await monidFetch<{ results?: MonidDiscoverItem[]; data?: { results?: MonidDiscoverItem[] } }>(
    "POST",
    "/v1/discover",
    {
      query,
      limit: options?.limit ?? 6,
      ...(options?.tags?.length ? { tags: options.tags } : {}),
    },
    options?.signal,
  );
  const results = res.results ?? res.data?.results ?? [];
  options?.hooks?.onReceipt?.({
    id: `disc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    runId: "discover",
    provider: "monid",
    endpoint: "/v1/discover",
    purpose: `Discover: ${query}`,
    status: "COMPLETED",
    latencyMs: Date.now() - startedAt,
    costUsd: 0,
    cached: false,
    summary: `Found ${results.length} endpoint${results.length === 1 ? "" : "s"}`,
    timestamp: new Date().toISOString(),
  });
  return results;
}

export interface MonidInspectResult {
  provider: string;
  endpoint: string;
  description?: string;
  input?: {
    body?: Record<string, unknown>;
    queryParams?: Record<string, unknown>;
    pathParams?: Record<string, unknown>;
    bodyType?: string;
  };
  price?: {
    type?: string;
    amount?: { value?: number; currency?: string };
  };
  offer?: {
    label?: string;
    limits?: string;
  };
}

export async function monidInspect(
  provider: string,
  endpoint: string,
  signal?: AbortSignal,
): Promise<MonidInspectResult> {
  return monidFetch<MonidInspectResult>("POST", "/v1/inspect", { provider, endpoint }, signal);
}

interface RawAmount {
  value?: number;
  unit?: string;
}

interface RawRunResponse {
  runId?: string;
  id?: string;
  provider?: string;
  endpoint?: string;
  status?: string;
  output?: unknown;
  providerResponse?: { status?: number; httpStatus?: number };
  billing?: {
    reportedCost?: RawAmount;
    chargedAmount?: RawAmount;
    totalAmount?: RawAmount;
    cost?: RawAmount;
    amount?: RawAmount;
  };
  price?: {
    amount?: RawAmount;
  };
  cost?: RawAmount;
  error?: { message?: string };
}

function normalizeAmount(amt?: RawAmount): number | null {
  if (!amt || typeof amt.value !== "number" || !Number.isFinite(amt.value)) return null;
  if (amt.unit === "MICRO_DOLLAR") return amt.value / 1_000_000;
  if (amt.unit === "MILLI_DOLLAR") return amt.value / 1_000;
  if (amt.unit === "CENT") return amt.value / 100;
  return amt.value;
}

function extractCostUsd(run: RawRunResponse): number {
  const candidates = [
    run.billing?.chargedAmount,
    run.billing?.reportedCost,
    run.billing?.totalAmount,
    run.billing?.cost,
    run.billing?.amount,
    run.cost,
    run.price?.amount,
  ];
  for (const c of candidates) {
    const val = normalizeAmount(c);
    if (val !== null) return val;
  }
  return 0;
}

export async function monidRun(params: {
  provider: string;
  endpoint: string;
  purpose: string;
  body?: Record<string, unknown>;
  queryParams?: Record<string, unknown>;
  pathParams?: Record<string, unknown>;
  signal?: AbortSignal;
  hooks?: MorphRequestHooks;
  timeoutMs?: number;
  skipCache?: boolean;
  enforceCostCap?: boolean;
}): Promise<{ output: unknown; receipt: MonidReceipt }> {
  const {
    provider,
    endpoint,
    purpose,
    body,
    queryParams,
    pathParams,
    signal,
    hooks,
    timeoutMs = 35_000,
    skipCache = false,
    enforceCostCap = false,
  } = params;

  const cacheKey = JSON.stringify({ provider, endpoint, body, queryParams, pathParams });
  const now = Date.now();

  if (!skipCache) {
    const cached = monidCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      const receipt: MonidReceipt = {
        id: `rcpt-${now}-${Math.random().toString(36).slice(2, 6)}`,
        runId: cached.runId,
        provider,
        endpoint,
        purpose,
        status: "CACHED",
        latencyMs: 2,
        costUsd: 0,
        cached: true,
        summary: `Cache hit · ${cached.summary}`,
        timestamp: new Date().toISOString(),
      };
      hooks?.onReceipt?.(receipt);
      return { output: cached.output, receipt };
    }
  }

  if (enforceCostCap && !endpoint.startsWith("/free/")) {
    const inspected = await monidInspect(provider, endpoint, signal);
    const estPrice = inspected.price?.amount?.value ?? 0;
    if (estPrice > MAX_DYNAMIC_COST_USD) {
      throw new Error(
        `Blocked by Morph cost guard: ${provider} ${endpoint} estimated at $${estPrice.toFixed(4)} (cap $${MAX_DYNAMIC_COST_USD.toFixed(2)}).`,
      );
    }
  }

  const startedAt = Date.now();
  const input: Record<string, unknown> = {};
  if (body && Object.keys(body).length > 0) input.body = body;
  if (queryParams && Object.keys(queryParams).length > 0) input.queryParams = queryParams;
  if (pathParams && Object.keys(pathParams).length > 0) input.pathParams = pathParams;

  const reqPayload: Record<string, unknown> = { provider, endpoint };
  if (Object.keys(input).length > 0) reqPayload.input = input;

  let run = await monidFetch<RawRunResponse>("POST", "/v1/run", reqPayload, signal);
  const runId = run.runId ?? run.id ?? "sync";

  const terminal = new Set(["COMPLETED", "FAILED", "BLOCKED", "STOPPED", "TIMED_OUT"]);
  const deadline = startedAt + timeoutMs;
  let pollDelay = 650;

  while (!terminal.has(run.status ?? "") && Date.now() < deadline) {
    if (signal?.aborted) throw new Error("Monid run aborted");
    await new Promise((r) => setTimeout(r, pollDelay));
    pollDelay = Math.min(1800, Math.round(pollDelay * 1.25));
    run = await monidFetch<RawRunResponse>(
      "GET",
      `/v1/runs/${encodeURIComponent(runId)}`,
      undefined,
      signal,
    );
  }

  let output = run.output;
  if (
    output &&
    typeof output === "object" &&
    "data" in output &&
    output.data &&
    typeof output.data === "object" &&
    "download_link" in output.data &&
    typeof (output.data as { download_link?: unknown }).download_link === "string"
  ) {
    const dlRes = await fetch((output.data as { download_link: string }).download_link, { signal });
    if (dlRes.ok) {
      output = await dlRes.json();
    }
  }

  const latencyMs = Date.now() - startedAt;
  const costUsd = extractCostUsd(run);
  const status = (terminal.has(run.status ?? "") ? run.status : "TIMED_OUT") as MonidReceipt["status"];
  const httpStatus = run.providerResponse?.httpStatus ?? run.providerResponse?.status;
  const okProvider = !httpStatus || (httpStatus >= 200 && httpStatus < 300);

  let summary = okProvider ? "Data retrieved" : `Provider HTTP ${httpStatus}`;
  if (output && typeof output === "object") {
    const obj = output as Record<string, unknown>;
    if (Array.isArray(obj.segments)) summary = `${obj.segments.length} transcript segments`;
    else if (Array.isArray(obj.comments)) summary = `${obj.comments.length} viewer comments`;
    else if (Array.isArray(obj.posts)) summary = `${obj.posts.length} Reddit threads`;
    else if (Array.isArray(obj.videos)) summary = `${obj.videos.length} videos found`;
    else if (Array.isArray(obj.results)) summary = `${obj.results.length} results`;
    else if (typeof obj.title === "string") summary = obj.title.slice(0, 60);
  }

  const receipt: MonidReceipt = {
    id: `rcpt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    runId,
    provider,
    endpoint,
    purpose,
    status: okProvider ? status : "FAILED",
    latencyMs,
    costUsd,
    cached: false,
    summary,
    timestamp: new Date().toISOString(),
  };
  hooks?.onReceipt?.(receipt);

  if (status === "COMPLETED" && okProvider && output !== undefined) {
    monidCache.set(cacheKey, {
      expiresAt: Date.now() + CACHE_TTL_MS,
      output,
      runId,
      costUsd,
      summary,
    });
  }

  return { output, receipt };
}
