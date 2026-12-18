"use client";

import { DotGlobe } from "@/components/dot-globe";
import { library as morphLibrary } from "@/lib/library";
import { DEFAULT_MODEL, MODEL_OPTIONS } from "@/lib/models";
import type { MonidReceipt, VideoMetaEvent } from "@/lib/monid";
import { ThemeProvider, type Theme } from "@openuidev/intelligent-ui-library";
import { Renderer } from "@openuidev/react-lang";
import {
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Code2,
  ExternalLink,
  History,
  Loader2,
  Maximize2,
  Minimize2,
  Moon,
  Play,
  RotateCcw,
  Search,
  Sun,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

interface SavedWorkspace {
  id: string;
  input: string;
  createdAt: string;
  video: VideoMetaEvent | null;
  code: string;
  receipts: MonidReceipt[];
  totalCostUsd: number;
  model: string;
}

interface DiscoveredEndpoint {
  provider: string;
  endpoint: string;
  description: string;
  priceUsd: number;
  tags: string[];
  health: string;
  freeAlternative: string | null;
}

interface ChapterPoint {
  seconds: number;
  label: string;
}

const STORAGE_KEY = "morph.workspaces.v2";
const EMPTY_WORKSPACES: SavedWorkspace[] = [];
let cachedRawWorkspaces: string | null = null;
let cachedParsedWorkspaces: SavedWorkspace[] = EMPTY_WORKSPACES;
const workspaceListeners = new Set<() => void>();

function subscribeWorkspaces(cb: () => void) {
  workspaceListeners.add(cb);
  return () => workspaceListeners.delete(cb);
}

function getWorkspacesSnapshot(): SavedWorkspace[] {
  if (typeof window === "undefined") return EMPTY_WORKSPACES;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRawWorkspaces) return cachedParsedWorkspaces;
    cachedRawWorkspaces = raw;
    if (!raw) {
      cachedParsedWorkspaces = EMPTY_WORKSPACES;
      return cachedParsedWorkspaces;
    }
    const parsed = JSON.parse(raw) as SavedWorkspace[];
    cachedParsedWorkspaces = Array.isArray(parsed) ? parsed : EMPTY_WORKSPACES;
    return cachedParsedWorkspaces;
  } catch {
    return EMPTY_WORKSPACES;
  }
}

function getServerWorkspacesSnapshot(): SavedWorkspace[] {
  return EMPTY_WORKSPACES;
}

const LIGHT_OPENUI_THEME: Theme = {
  intelligentCanvas: "#f4f4f5",
  intelligentSurface: "#ffffff",
  intelligentSurfaceStrong: "#f4f4f5",
  intelligentHover: "#f4f4f5",
  intelligentPressed: "#e4e4e7",
  intelligentInk: "#18181b",
  intelligentInkHover: "#09090b",
  intelligentOnInk: "#ffffff",
  intelligentMuted: "#52525b",
  intelligentFaint: "#71717a",
  intelligentBorder: "rgba(24, 24, 27, 0.12)",
  intelligentBorderStrong: "rgba(24, 24, 27, 0.24)",
  intelligentRangeTrack: "#e4e4e7",
  intelligentRangeThumb: "#18181b",
  intelligentFocus: "#18181b",
  intelligentRadiusSm: "2px",
  intelligentRadiusMd: "2px",
  intelligentRadiusLg: "3px",
  intelligentRadiusXl: "4px",
  intelligentChart1: "#18181b",
  intelligentChart2: "#52525b",
  intelligentChart3: "#71717a",
  intelligentChart4: "#a1a1aa",
  intelligentChart5: "#27272a",
  intelligentChart6: "#3f3f46",
  intelligentMono: "var(--font-mono), ui-monospace, SFMono-Regular, Menlo, monospace",
  intelligentFont: "var(--font-sans), Inter, system-ui, sans-serif",
};

const DARK_OPENUI_THEME: Theme = {
  intelligentCanvas: "#0e0e11",
  intelligentSurface: "#141418",
  intelligentSurfaceStrong: "#1c1c22",
  intelligentHover: "#1e1e24",
  intelligentPressed: "#27272f",
  intelligentInk: "#f4f4f5",
  intelligentInkHover: "#ffffff",
  intelligentOnInk: "#09090b",
  intelligentMuted: "#a1a1aa",
  intelligentFaint: "#71717a",
  intelligentBorder: "rgba(244, 244, 245, 0.12)",
  intelligentBorderStrong: "rgba(244, 244, 245, 0.26)",
  intelligentRangeTrack: "#27272a",
  intelligentRangeThumb: "#f4f4f5",
  intelligentFocus: "#f4f4f5",
  intelligentRadiusSm: "2px",
  intelligentRadiusMd: "2px",
  intelligentRadiusLg: "3px",
  intelligentRadiusXl: "4px",
  intelligentChart1: "#f4f4f5",
  intelligentChart2: "#a1a1aa",
  intelligentChart3: "#71717a",
  intelligentChart4: "#52525b",
  intelligentChart5: "#d4d4d8",
  intelligentChart6: "#e4e4e7",
  intelligentMono: "var(--font-mono), ui-monospace, SFMono-Regular, Menlo, monospace",
  intelligentFont: "var(--font-sans), Inter, system-ui, sans-serif",
};

const MODE_PRESETS = [
  { id: "auto", label: "Auto", hint: "" },
  {
    id: "kitchen",
    label: "Kitchen",
    hint: "KITCHEN MODE with reactive servings/weight Sliders, live scaled Table, StepFlow (with seconds & durationSec timers), and CommentErrata",
  },
  {
    id: "lab",
    label: "Interactive Lab",
    hint: "INTERACTIVE LAB with SegmentedControl views, StepFlow, copyable Code blocks, monochrome Svg diagram, FlipQuizCard checks, and CommentErrata",
  },
  {
    id: "verdict",
    label: "Buyer Verdict",
    hint: "BUYER VERDICT with priority Sliders, CompareMeter gauges (Hype vs Reality), comparison Table, Chart, CommentErrata, and Reddit MonidSourceCard cross-check",
  },
  {
    id: "study",
    label: "Study Studio",
    hint: "STUDY STUDIO with 3 FlipQuizCard interactive questions, Flashcard deck, StepFlow concept breakdown, and Celebration on completion",
  },
  {
    id: "checklist",
    label: "Execution",
    hint: "EXECUTION CHECKLIST with StepFlow guided stepper, Checkbox(lineThrough: true) quick tasks, and live Timers",
  },
];

const SHOWCASE_DEMOS = [
  {
    index: "01",
    mode: "KITCHEN MODE",
    presetId: "kitchen",
    title: "Neapolitan Pizza Dough",
    subtitle: "Interactive dough calculator, guided StepFlow, timers & viewer fixes.",
    input: "How to make authentic Neapolitan pizza dough at home recipe",
  },
  {
    index: "02",
    mode: "INTERACTIVE LAB",
    presetId: "lab",
    title: "Rust Ownership Explained",
    subtitle: "Step-by-step lab, copyable code, diagram, live quiz & comment gotchas.",
    input: "Rust ownership and borrowing explained tutorial",
  },
  {
    index: "03",
    mode: "BUYER VERDICT",
    presetId: "verdict",
    title: "Sony XM5 vs Bose QC Ultra",
    subtitle: "Priority sliders, CompareMeter gauges & live Reddit owner cross-check.",
    input: "Sony WH-1000XM5 vs Bose QuietComfort Ultra review — cross-check long-term owner complaints on Reddit",
  },
];

const VARIANT_TABS = [
  { id: "primary", label: "Workspace", prompt: null },
  {
    id: "quiz",
    label: "Quiz & Drill",
    prompt:
      "Transform this video into an interactive STUDY STUDIO with 3 FlipQuizCard multiple-choice checks, a Flashcard carousel, and TimestampJump links to each answer.",
  },
  {
    id: "checklist",
    label: "StepFlow",
    prompt:
      "Transform this video into a tight, distraction-free EXECUTION FLOW centered on one StepFlow guided stepper (with exact seconds and durationSec timers) plus Checkbox(lineThrough: true) prep items.",
  },
  {
    id: "reddit",
    label: "Reddit Check",
    prompt:
      "Call monid_reddit_crosscheck to verify the main claims, tips, and alternatives from this video against real Reddit threads. Add CompareMeter gauges (Video Claim vs Reddit Consensus) and MonidSourceCard links.",
  },
];

function formatDuration(seconds?: number): string {
  if (typeof seconds !== "number" || !Number.isFinite(seconds)) return "0:00";
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  return `${m}:${String(r).padStart(2, "0")}`;
}

function formatCompact(n?: number): string {
  if (typeof n !== "number" || !Number.isFinite(n)) return "";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

/** Extract clickable chapter timestamps directly from generated OpenUI Lang (TimestampJump calls). */
function parseChaptersFromCode(code: string): ChapterPoint[] {
  if (!code) return [];
  const regex = /TimestampJump\(\s*(\d+(?:\.\d+)?)\s*,\s*"([^"]+)"/g;
  const seen = new Map<number, string>();
  let m: RegExpExecArray | null;
  while ((m = regex.exec(code)) !== null) {
    const sec = Math.max(0, Math.floor(Number(m[1])));
    if (!seen.has(sec)) seen.set(sec, m[2]);
  }
  // Also pull seconds inside StepFlow objects if no TimestampJump yet
  if (seen.size === 0) {
    const stepRegex = /title:\s*"([^"]+)"[^}]*?seconds:\s*(\d+)/g;
    while ((m = stepRegex.exec(code)) !== null) {
      const sec = Math.max(0, Math.floor(Number(m[2])));
      if (!seen.has(sec)) seen.set(sec, m[1]);
    }
  }
  return Array.from(seen.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([seconds, label]) => ({ seconds, label }));
}

function countInteractiveControls(code: string): string[] {
  if (!code) return [];
  const checks: Array<[string, string, RegExp]> = [
    ["slider", "sliders", /\bSlider\(/g],
    ["stepflow", "stepflows", /\bStepFlow\(/g],
    ["timer", "timers", /\bTimer\(/g],
    ["check", "checks", /\bCheckbox\(/g],
    ["quiz", "quizzes", /\bFlipQuizCard\(/g],
    ["meter", "meters", /\bCompareMeter\(/g],
    ["chart", "charts", /\bChart\(/g],
    ["chapter", "chapters", /\bTimestampJump\(/g],
    ["errata", "errata", /\bCommentErrata\(/g],
  ];
  const out: string[] = [];
  for (const [sing, plur, re] of checks) {
    const matches = code.match(re);
    if (matches && matches.length > 0) {
      out.push(`${matches.length} ${matches.length === 1 ? sing : plur}`);
    }
  }
  return out;
}

export default function MorphStudio() {
  // Default strictly to gallery-white light theme matching the design template
  const [themeMode, setThemeMode] = useState<"light" | "dark">("light");
  const [selectedModel, setSelectedModel] = useState<string>(DEFAULT_MODEL);
  const [selectedPreset, setSelectedPreset] = useState<string>("auto");
  const [inputValue, setInputValue] = useState("");
  const [refineValue, setRefineValue] = useState("");

  const [isStreaming, setIsStreaming] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [activeVideo, setActiveVideo] = useState<VideoMetaEvent | null>(null);
  const [seekSeconds, setSeekSeconds] = useState<number | null>(null);
  const [seekNonce, setSeekNonce] = useState(0);
  const [hoveredChapter, setHoveredChapter] = useState<ChapterPoint | null>(null);

  const [openuiCode, setOpenuiCode] = useState<string>("");
  const [activeVariant, setActiveVariant] = useState<string>("primary");
  const [variantCache, setVariantCache] = useState<Record<string, string>>({});

  const [receipts, setReceipts] = useState<MonidReceipt[]>([]);
  const [expandedReceiptId, setExpandedReceiptId] = useState<string | null>(null);
  const [totalCostUsd, setTotalCostUsd] = useState<number>(0);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);

  // Interactive Monid Catalog Explorer inside left rail
  const [railTab, setRailTab] = useState<"receipts" | "discover">("receipts");
  const [discoverQuery, setDiscoverQuery] = useState("");
  const [discoverLoading, setDiscoverLoading] = useState(false);
  const [discoveredTools, setDiscoveredTools] = useState<DiscoveredEndpoint[]>([]);
  const [discoverError, setDiscoverError] = useState<string | null>(null);

  // Studio layout controls
  const [railWidth, setRailWidth] = useState<number>(370);
  const [focusMode, setFocusMode] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const savedWorkspaces = useSyncExternalStore(
    subscribeWorkspaces,
    getWorkspacesSnapshot,
    getServerWorkspacesSnapshot,
  );

  const abortRef = useRef<AbortController | null>(null);
  const heroInputRef = useRef<HTMLInputElement | null>(null);
  const refineInputRef = useRef<HTMLInputElement | null>(null);
  const resizingRef = useRef(false);

  const chapters = useMemo(() => parseChaptersFromCode(openuiCode), [openuiCode]);
  const controlBadges = useMemo(() => countInteractiveControls(openuiCode), [openuiCode]);
  const hasWorkspace = Boolean(openuiCode || isStreaming || activeVideo || errorMessage);

  const persistWorkspace = useCallback((ws: SavedWorkspace) => {
    const prev = getWorkspacesSnapshot();
    const next = [ws, ...prev.filter((item) => item.id !== ws.id)].slice(0, 12);
    try {
      const serialized = JSON.stringify(next);
      window.localStorage.setItem(STORAGE_KEY, serialized);
      cachedRawWorkspaces = serialized;
      cachedParsedWorkspaces = next;
      workspaceListeners.forEach((fn) => fn());
    } catch {
      // ignore quota errors
    }
  }, []);

  const triggerSeek = useCallback((seconds: number) => {
    const secs = Math.max(0, Math.floor(seconds));
    setSeekSeconds(secs);
    setSeekNonce((n) => n + 1);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("morph:seek", { detail: { seconds: secs } }));
    }
  }, []);

  // Listen to custom seek events emitted by TimestampJump / StepFlow components
  useEffect(() => {
    const onSeek = (event: Event) => {
      const detail = (event as CustomEvent<{ seconds?: number }>).detail;
      if (typeof detail?.seconds === "number") {
        setSeekSeconds(Math.max(0, Math.floor(detail.seconds)));
        setSeekNonce((n) => n + 1);
      }
    };
    window.addEventListener("morph:seek", onSeek);
    return () => window.removeEventListener("morph:seek", onSeek);
  }, []);

  // Drag-resize split rail handler
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!resizingRef.current) return;
      const next = Math.max(300, Math.min(540, e.clientX - 24));
      setRailWidth(next);
    };
    const onUp = () => {
      if (resizingRef.current) {
        resizingRef.current = false;
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, []);

  // Keyboard shortcuts: / focuses input, Esc closes drawers, J/K step chapters
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const isTyping = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";

      if (e.key === "Escape") {
        setShowHistory(false);
        setShowCode(false);
        setFocusMode(false);
        return;
      }
      if (isTyping) return;

      if (e.key === "/") {
        e.preventDefault();
        if (hasWorkspace) refineInputRef.current?.focus();
        else heroInputRef.current?.focus();
      } else if ((e.key === "j" || e.key === "J") && chapters.length > 0 && hasWorkspace) {
        const cur = seekSeconds ?? -1;
        const next = chapters.find((c) => c.seconds > cur + 1) ?? chapters[0];
        triggerSeek(next.seconds);
      } else if ((e.key === "k" || e.key === "K") && chapters.length > 0 && hasWorkspace) {
        const cur = seekSeconds ?? Number.MAX_SAFE_INTEGER;
        const prev = [...chapters].reverse().find((c) => c.seconds < cur - 1) ?? chapters[chapters.length - 1];
        triggerSeek(prev.seconds);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [chapters, hasWorkspace, seekSeconds, triggerSeek]);

  const runMorph = useCallback(
    async (opts: {
      input: string;
      modeHint?: string;
      isFollowUp?: boolean;
      variantId?: string;
    }) => {
      const trimmed = opts.input.trim();
      if (!trimmed) return;

      const targetVariant = opts.variantId ?? "primary";

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setIsStreaming(true);
      setErrorMessage(null);
      setStatusMessage(
        opts.isFollowUp ? "Morphing workspace..." : "Routing live Monid ingestion...",
      );
      setLatencyMs(null);
      setActiveVariant(targetVariant);

      if (!opts.isFollowUp) {
        setOpenuiCode("");
        setVariantCache({});
        setReceipts([]);
        setTotalCostUsd(0);
        setActiveVideo(null);
        setSeekSeconds(null);
        setFocusMode(false);
      }

      let latestVideo: VideoMetaEvent | null = opts.isFollowUp ? activeVideo : null;
      let latestCode = "";
      const collectedReceipts: MonidReceipt[] = opts.isFollowUp ? [...receipts] : [];
      let latestCost = opts.isFollowUp ? totalCostUsd : 0;

      const presetObj = MODE_PRESETS.find((p) => p.id === selectedPreset);
      const effectiveHint = opts.modeHint || presetObj?.hint || undefined;

      try {
        const res = await fetch("/api/morph", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            input: trimmed,
            model: selectedModel,
            modeHint: effectiveHint,
            currentVideo: opts.isFollowUp ? activeVideo : null,
            previousCode: opts.isFollowUp ? (variantCache.primary || openuiCode) : undefined,
          }),
        });

        if (!res.ok) {
          const errJson = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errJson.error || `Request failed (${res.status})`);
        }

        const reader = res.body?.getReader();
        if (!reader) throw new Error("No response stream returned.");

        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const blocks = buffer.split("\n\n");
          buffer = blocks.pop() ?? "";

          for (const block of blocks) {
            const lines = block.split("\n");
            let eventType = "message";
            const dataLines: string[] = [];
            for (const line of lines) {
              if (line.startsWith("event:")) eventType = line.slice(6).trim();
              else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
            }
            if (dataLines.length === 0) continue;

            let payload: Record<string, unknown>;
            try {
              payload = JSON.parse(dataLines.join("\n")) as Record<string, unknown>;
            } catch {
              continue;
            }

            if (eventType === "status" && typeof payload.message === "string") {
              setStatusMessage(payload.message);
            } else if (eventType === "receipt") {
              const rcpt = payload as unknown as MonidReceipt;
              collectedReceipts.push(rcpt);
              latestCost += rcpt.costUsd ?? 0;
              setReceipts([...collectedReceipts]);
              setTotalCostUsd(latestCost);
            } else if (eventType === "video") {
              latestVideo = payload as unknown as VideoMetaEvent;
              setActiveVideo(latestVideo);
            } else if (eventType === "chunk" && typeof payload.text === "string") {
              latestCode = payload.text;
              setOpenuiCode(latestCode);
            } else if (eventType === "done") {
              if (typeof payload.totalLatencyMs === "number") {
                setLatencyMs(payload.totalLatencyMs);
              }
              setStatusMessage(null);
            } else if (eventType === "error" && typeof payload.message === "string") {
              setErrorMessage(payload.message);
              setStatusMessage(null);
            }
          }
        }

        if (latestCode.trim()) {
          setVariantCache((prev) => ({ ...prev, [targetVariant]: latestCode }));
          if (targetVariant === "primary") {
            persistWorkspace({
              id: latestVideo?.videoId || `ws-${Date.now()}`,
              input: latestVideo?.title || trimmed,
              createdAt: new Date().toISOString(),
              video: latestVideo,
              code: latestCode,
              receipts: collectedReceipts,
              totalCostUsd: latestCost,
              model: selectedModel,
            });
          }
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setErrorMessage(err instanceof Error ? err.message : String(err));
        }
        setStatusMessage(null);
      } finally {
        setIsStreaming(false);
      }
    },
    [
      activeVideo,
      openuiCode,
      persistWorkspace,
      receipts,
      selectedModel,
      selectedPreset,
      totalCostUsd,
      variantCache.primary,
    ],
  );

  const handleVariantSwitch = (tabId: string) => {
    if (isStreaming) return;
    if (variantCache[tabId]) {
      setActiveVariant(tabId);
      setOpenuiCode(variantCache[tabId]);
      return;
    }
    const tab = VARIANT_TABS.find((t) => t.id === tabId);
    if (tab?.prompt) {
      void runMorph({ input: tab.prompt, isFollowUp: true, variantId: tabId });
    }
  };

  const handleMonidDiscover = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = discoverQuery.trim();
    if (q.length < 2 || discoverLoading) return;
    setDiscoverLoading(true);
    setDiscoverError(null);
    try {
      const res = await fetch("/api/monid-discover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: q }),
      });
      const data = (await res.json()) as { results?: DiscoveredEndpoint[]; error?: string };
      if (!res.ok) throw new Error(data.error || `Discover failed (${res.status})`);
      setDiscoveredTools(data.results ?? []);
    } catch (err) {
      setDiscoverError(err instanceof Error ? err.message : String(err));
    } finally {
      setDiscoverLoading(false);
    }
  };

  const handleRendererAction = useCallback(
    (event: { type?: string; params?: Record<string, unknown>; humanFriendlyMessage?: string }) => {
      if (event.type === "SeekVideo") {
        const seconds = Number(event.params?.seconds);
        if (Number.isFinite(seconds)) triggerSeek(seconds);
        return;
      }
      const msg =
        event.humanFriendlyMessage ||
        (typeof event.params?.message === "string" ? event.params.message : "") ||
        (typeof event.params?.prompt === "string" ? event.params.prompt : "");
      if (msg.trim()) {
        void runMorph({ input: msg.trim(), isFollowUp: true, variantId: "primary" });
      }
    },
    [runMorph, triggerSeek],
  );

  const handleReset = () => {
    abortRef.current?.abort();
    setIsStreaming(false);
    setStatusMessage(null);
    setErrorMessage(null);
    setOpenuiCode("");
    setVariantCache({});
    setActiveVariant("primary");
    setActiveVideo(null);
    setReceipts([]);
    setTotalCostUsd(0);
    setLatencyMs(null);
    setSeekSeconds(null);
    setRefineValue("");
    setFocusMode(false);
    setShowCode(false);
  };

  const loadSaved = (ws: SavedWorkspace) => {
    abortRef.current?.abort();
    setIsStreaming(false);
    setErrorMessage(null);
    setStatusMessage(null);
    setActiveVideo(ws.video);
    setOpenuiCode(ws.code);
    setVariantCache({ primary: ws.code });
    setActiveVariant("primary");
    setReceipts(ws.receipts);
    setTotalCostUsd(ws.totalCostUsd);
    setSeekSeconds(null);
    setShowHistory(false);
  };

  const youtubeEmbedSrc = useMemo(() => {
    if (!activeVideo || activeVideo.platform !== "youtube") return null;
    const params = new URLSearchParams({ rel: "0", modestbranding: "1" });
    if (seekSeconds !== null) {
      params.set("start", String(seekSeconds));
      params.set("autoplay", "1");
    }
    return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(activeVideo.videoId)}?${params.toString()}`;
  }, [activeVideo, seekSeconds]);

  const maxLatency = useMemo(
    () => Math.max(500, ...receipts.map((r) => r.latencyMs || 0)),
    [receipts],
  );

  const videoDuration = activeVideo?.durationSeconds || Math.max(1, ...(chapters.map((c) => c.seconds + 20)));
  const progressPct =
    seekSeconds !== null && videoDuration > 0 ? Math.min(100, (seekSeconds / videoDuration) * 100) : 0;

  return (
    <ThemeProvider mode={themeMode} lightTheme={LIGHT_OPENUI_THEME} darkTheme={DARK_OPENUI_THEME}>
      <div className="morph-root" data-theme={themeMode}>
        {/* Minimal Architectural Top Bar */}
        <header className="morph-topbar">
          <div className="morph-topbar-left">
            <button type="button" onClick={handleReset} className="morph-brand">
              <span className="morph-brand-mark" aria-hidden="true" />
              <span className="morph-brand-name">morph.</span>
            </button>
            <span className="morph-divider-v" />
            <span className="morph-topbar-sub">OPENUI × MONID</span>

            {hasWorkspace ? (
              <button type="button" onClick={handleReset} className="morph-btn-frame">
                <RotateCcw size={12} />
                <span>New</span>
              </button>
            ) : null}
          </div>

          <div className="morph-topbar-right">
            <label className="morph-select-wrap" aria-label="Model">
              <select
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                className="morph-select"
              >
                {MODEL_OPTIONS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} {m.badge ? `· ${m.badge}` : ""}
                  </option>
                ))}
              </select>
            </label>

            {openuiCode ? (
              <>
                <button
                  type="button"
                  onClick={() => setFocusMode((v) => !v)}
                  className={`morph-btn-frame ${focusMode ? "is-active" : ""}`}
                  title={focusMode ? "Exit focus mode (Esc)" : "Expand workspace"}
                >
                  {focusMode ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
                  <span className="morph-hide-sm">{focusMode ? "Split" : "Focus"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowCode((v) => !v)}
                  className={`morph-btn-frame ${showCode ? "is-active" : ""}`}
                  title="Inspect OpenUI Lang"
                >
                  <Code2 size={12} />
                  <span className="morph-hide-sm">Source</span>
                </button>
              </>
            ) : null}

            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              className={`morph-btn-frame ${showHistory ? "is-active" : ""}`}
            >
              <History size={12} />
              <span className="morph-hide-sm">Archive</span>
              {savedWorkspaces.length > 0 ? (
                <span className="morph-badge-num">{savedWorkspaces.length}</span>
              ) : null}
            </button>

            <button
              type="button"
              onClick={() => setThemeMode((m) => (m === "light" ? "dark" : "light"))}
              className="morph-icon-frame"
              aria-label="Toggle light or dark theme"
            >
              {themeMode === "light" ? <Moon size={13} /> : <Sun size={13} />}
            </button>
          </div>
        </header>

        {/* Archive Slide-Over Drawer */}
        {showHistory ? (
          <div className="morph-drawer-backdrop" onClick={() => setShowHistory(false)}>
            <aside className="morph-drawer" onClick={(e) => e.stopPropagation()}>
              <div className="morph-drawer-head">
                <span>ARCHIVE / SAVED WORKSPACES</span>
                <button type="button" onClick={() => setShowHistory(false)} className="morph-icon-frame">
                  <X size={14} />
                </button>
              </div>
              {savedWorkspaces.length === 0 ? (
                <div className="morph-drawer-empty">
                  No workspaces saved yet. Enter a YouTube or TikTok link to generate your first live studio.
                </div>
              ) : (
                <div className="morph-drawer-list">
                  {savedWorkspaces.map((ws, i) => (
                    <button
                      key={ws.id}
                      type="button"
                      onClick={() => loadSaved(ws)}
                      className="morph-history-item"
                    >
                      <div className="morph-history-top">
                        <span className="morph-mono">{String(i + 1).padStart(2, "0")}</span>
                        <span className="morph-mono">${ws.totalCostUsd.toFixed(4)}</span>
                      </div>
                      <div className="morph-history-title">{ws.video?.title || ws.input}</div>
                      <div className="morph-history-meta">
                        <span>{ws.video?.channel || "Workspace"}</span>
                        <span>·</span>
                        <span>{ws.receipts.length} calls</span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </aside>
          </div>
        ) : null}

        {/* ================= LAUNCHER (GALLERY TEMPLATE) ================= */}
        {!hasWorkspace ? (
          <main className="morph-launcher">
            {/* Interactive 3D Dotted Globe Canvas */}
            <DotGlobe
              active={false}
              pulseCount={receipts.length}
              dark={themeMode === "dark"}
              className="morph-globe-canvas"
            />

            {/* Centered Hero Block inside the Globe */}
            <div className="morph-hero-center">
              <h1 className="morph-h1">Morph any video.</h1>
              <p className="morph-subtitle">
                Let&apos;s turn watch time into a live interactive workspace.
              </p>

              {/* Signature Double-Framed Architectural Input Box */}
              <div className="morph-input-outer">
                <form
                  className="morph-input-inner"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runMorph({ input: inputValue });
                  }}
                >
                  <input
                    ref={heroInputRef}
                    type="text"
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    placeholder="Paste YouTube, TikTok URL, or topic"
                    className="morph-hero-input"
                    autoFocus
                  />
                  <button
                    type="submit"
                    disabled={!inputValue.trim()}
                    className="morph-hero-submit"
                    aria-label="Morph video"
                  >
                    <Play size={11} fill="currentColor" strokeWidth={0} />
                  </button>
                </form>
              </div>

              {/* Crisp Mode Selector Strip */}
              <div className="morph-mode-strip" role="radiogroup" aria-label="Workspace mode">
                {MODE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    role="radio"
                    aria-checked={selectedPreset === preset.id}
                    className={`morph-mode-btn ${selectedPreset === preset.id ? "is-active" : ""}`}
                    onClick={() => setSelectedPreset(preset.id)}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Bottom Precision 3-Column Demo Strip */}
            <section className="morph-demos-bar" aria-label="Curated examples">
              <div className="morph-demos-grid">
                {SHOWCASE_DEMOS.map((demo) => {
                  const presetHint = MODE_PRESETS.find((p) => p.id === demo.presetId)?.hint;
                  return (
                    <button
                      key={demo.index}
                      type="button"
                      className="morph-demo-cell"
                      onClick={() => {
                        setInputValue(demo.input);
                        setSelectedPreset(demo.presetId);
                        void runMorph({ input: demo.input, modeHint: presetHint });
                      }}
                    >
                      <div className="morph-demo-head">
                        <span className="morph-mono">
                          {demo.index} / {demo.mode}
                        </span>
                        <ArrowUpRight size={14} className="morph-demo-arrow" />
                      </div>
                      <div className="morph-demo-title">{demo.title}</div>
                      <div className="morph-demo-sub">{demo.subtitle}</div>
                    </button>
                  );
                })}
              </div>
              <div className="morph-launcher-foot">
                <span>DRAG GLOBE TO SPIN · HOVER TO RIPPLE</span>
                <span>PRESS / TO FOCUS · LIVE MONID DATA</span>
              </div>
            </section>
          </main>
        ) : (
          /* ================= ACTIVE INTERACTIVE STUDIO ================= */
          <main
            className={`morph-stage ${focusMode ? "is-focus" : ""}`}
            style={
              focusMode
                ? undefined
                : { gridTemplateColumns: `${railWidth}px 10px minmax(0, 1fr)` }
            }
          >
            {/* Left Sticky Rail (kept mounted in Focus mode via CSS so video & state never reset) */}
            <aside className="morph-rail">
                {/* 01. Source Video + Interactive Scrubber */}
                <div className="morph-panel">
                  <div className="morph-panel-head">
                    <span>01 / SOURCE VIDEO</span>
                    {activeVideo?.url ? (
                      <a
                        href={activeVideo.url}
                        target="_blank"
                        rel="noreferrer"
                        className="morph-link-inline"
                      >
                        <span>OPEN</span>
                        <ExternalLink size={11} />
                      </a>
                    ) : null}
                  </div>

                  {youtubeEmbedSrc ? (
                    <div className="morph-video-frame">
                      <iframe
                        key={`${activeVideo?.videoId}-${seekNonce}`}
                        src={youtubeEmbedSrc}
                        title={activeVideo?.title || "YouTube player"}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    </div>
                  ) : activeVideo?.thumbnailUrl ? (
                    <a
                      href={activeVideo.url}
                      target="_blank"
                      rel="noreferrer"
                      className="morph-video-thumb"
                    >
                      <img src={activeVideo.thumbnailUrl} alt={activeVideo.title} />
                      <span className="morph-thumb-overlay">
                        <Play size={14} fill="currentColor" />
                        <span>WATCH ON {activeVideo.platform.toUpperCase()}</span>
                      </span>
                    </a>
                  ) : (
                    <div className="morph-video-loading">
                      <DotGlobe
                        active={isStreaming}
                        pulseCount={receipts.length}
                        dark={themeMode === "dark"}
                        className="morph-mini-globe"
                      />
                      <span className="morph-mono morph-loading-caption">
                        {isStreaming ? "RESOLVING VIA MONID..." : "AWAITING SOURCE"}
                      </span>
                    </div>
                  )}

                  {activeVideo ? (
                    <div className="morph-video-meta">
                      <div className="morph-video-title">{activeVideo.title}</div>
                      <div className="morph-video-stats">
                        <span>{activeVideo.channel}</span>
                        {activeVideo.durationSeconds ? (
                          <span>· {formatDuration(activeVideo.durationSeconds)}</span>
                        ) : null}
                        {activeVideo.views ? <span>· {formatCompact(activeVideo.views)} views</span> : null}
                      </div>
                    </div>
                  ) : null}

                  {/* Interactive Chapter Scrubber Bar */}
                  {chapters.length > 0 ? (
                    <div className="morph-scrubber">
                      <div className="morph-scrubber-head">
                        <span className="morph-mono">
                          {hoveredChapter
                            ? `${formatDuration(hoveredChapter.seconds)} · ${hoveredChapter.label}`
                            : seekSeconds !== null
                              ? `SYNCED · ${formatDuration(seekSeconds)}`
                              : `${chapters.length} KEY CHAPTERS (J/K)`}
                        </span>
                        <div className="morph-scrubber-nav">
                          <button
                            type="button"
                            className="morph-tiny-btn"
                            title="Previous chapter (K)"
                            onClick={() => {
                              const cur = seekSeconds ?? Number.MAX_SAFE_INTEGER;
                              const prev =
                                [...chapters].reverse().find((c) => c.seconds < cur - 1) ??
                                chapters[chapters.length - 1];
                              triggerSeek(prev.seconds);
                            }}
                          >
                            <ChevronLeft size={12} />
                          </button>
                          <button
                            type="button"
                            className="morph-tiny-btn"
                            title="Next chapter (J)"
                            onClick={() => {
                              const cur = seekSeconds ?? -1;
                              const next = chapters.find((c) => c.seconds > cur + 1) ?? chapters[0];
                              triggerSeek(next.seconds);
                            }}
                          >
                            <ChevronRight size={12} />
                          </button>
                        </div>
                      </div>
                      <div className="morph-scrubber-track">
                        <div className="morph-scrubber-fill" style={{ width: `${progressPct}%` }} />
                        {chapters.map((ch) => {
                          const leftPct = Math.min(98, Math.max(2, (ch.seconds / videoDuration) * 100));
                          const isCurrent = seekSeconds !== null && Math.abs(seekSeconds - ch.seconds) <= 2;
                          return (
                            <button
                              key={`${ch.seconds}-${ch.label}`}
                              type="button"
                              className={`morph-scrubber-tick ${isCurrent ? "is-active" : ""}`}
                              style={{ left: `${leftPct}%` }}
                              title={`${formatDuration(ch.seconds)} — ${ch.label}`}
                              onMouseEnter={() => setHoveredChapter(ch)}
                              onMouseLeave={() => setHoveredChapter(null)}
                              onClick={() => triggerSeek(ch.seconds)}
                            />
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </div>

                {/* 02. Monid Telemetry + Live Catalog Explorer */}
                <div className="morph-panel">
                  <div className="morph-panel-head">
                    <div className="morph-rail-tabs">
                      <button
                        type="button"
                        className={`morph-rail-tab ${railTab === "receipts" ? "is-active" : ""}`}
                        onClick={() => setRailTab("receipts")}
                      >
                        RECEIPTS ({receipts.length})
                      </button>
                      <button
                        type="button"
                        className={`morph-rail-tab ${railTab === "discover" ? "is-active" : ""}`}
                        onClick={() => setRailTab("discover")}
                      >
                        DISCOVER
                      </button>
                    </div>
                    <span className="morph-mono morph-cost-tag">${totalCostUsd.toFixed(4)}</span>
                  </div>

                  {railTab === "receipts" ? (
                    <>
                      {receipts.length === 0 ? (
                        <div className="morph-empty-note">
                          {isStreaming ? "Executing Monid endpoints..." : "No Monid runs yet."}
                        </div>
                      ) : (
                        <div className="morph-receipts-list">
                          {receipts.map((r) => {
                            const expanded = expandedReceiptId === r.id;
                            const barPct = Math.max(6, Math.round((r.latencyMs / maxLatency) * 100));
                            return (
                              <button
                                key={r.id}
                                type="button"
                                className={`morph-receipt-row ${expanded ? "is-open" : ""}`}
                                onClick={() => setExpandedReceiptId(expanded ? null : r.id)}
                              >
                                <div className="morph-receipt-top">
                                  <span className="morph-receipt-ep">
                                    {r.provider}
                                    {r.endpoint}
                                  </span>
                                  <span className={`morph-status-tag ${r.cached ? "is-cached" : r.status === "COMPLETED" ? "is-ok" : "is-fail"}`}>
                                    {r.cached ? "CACHE" : r.status === "COMPLETED" ? "OK" : r.status}
                                  </span>
                                </div>
                                <div className="morph-receipt-summary">{r.summary}</div>
                                <div className="morph-latency-bar">
                                  <div className="morph-latency-fill" style={{ width: `${barPct}%` }} />
                                </div>
                                {expanded ? (
                                  <div className="morph-receipt-detail">
                                    <div>Purpose: {r.purpose}</div>
                                    <div>
                                      Latency: {(r.latencyMs / 1000).toFixed(2)}s · Cost: ${r.costUsd.toFixed(4)}
                                    </div>
                                    <div className="morph-mono">Run ID: {r.runId}</div>
                                  </div>
                                ) : null}
                              </button>
                            );
                          })}
                        </div>
                      )}
                      {latencyMs ? (
                        <div className="morph-panel-foot">
                          <span>CLICK ANY ROW TO INSPECT</span>
                          <span>{(latencyMs / 1000).toFixed(1)}s TOTAL</span>
                        </div>
                      ) : null}
                    </>
                  ) : (
                    /* Interactive Monid Discover Explorer */
                    <div className="morph-discover-box">
                      <form onSubmit={handleMonidDiscover} className="morph-discover-form">
                        <Search size={13} className="morph-muted-ic" />
                        <input
                          type="text"
                          value={discoverQuery}
                          onChange={(e) => setDiscoverQuery(e.target.value)}
                          placeholder="Search Monid tools (e.g. nutrition, price)..."
                          className="morph-discover-input"
                        />
                        <button
                          type="submit"
                          disabled={discoverLoading || discoverQuery.trim().length < 2}
                          className="morph-discover-go"
                        >
                          {discoverLoading ? <Loader2 size={12} className="morph-spin" /> : "GO"}
                        </button>
                      </form>
                      {discoverError ? <div className="morph-err-mini">{discoverError}</div> : null}
                      {discoveredTools.length === 0 ? (
                        <div className="morph-empty-note">
                          Search Monid&apos;s live catalog and inject any endpoint straight into your workspace (capped at $0.02/call).
                        </div>
                      ) : (
                        <div className="morph-discover-list">
                          {discoveredTools.map((tool) => {
                            const ep = tool.freeAlternative ?? tool.endpoint;
                            const isFree = tool.tags.includes("free") || tool.freeAlternative !== null;
                            return (
                              <div key={`${tool.provider}-${tool.endpoint}`} className="morph-discover-item">
                                <div className="morph-discover-top">
                                  <span className="morph-receipt-ep">
                                    {tool.provider}
                                    {ep}
                                  </span>
                                  <span className="morph-mono morph-price-mini">
                                    {isFree ? "FREE" : `$${tool.priceUsd.toFixed(4)}`}
                                  </span>
                                </div>
                                <div className="morph-discover-desc">{tool.description}</div>
                                <button
                                  type="button"
                                  disabled={isStreaming}
                                  className="morph-inject-btn"
                                  onClick={() =>
                                    void runMorph({
                                      input: `Run Monid endpoint provider="${tool.provider}" endpoint="${ep}" using monid_run_discovered_tool with the right input for this video, then add the live findings as a MonidSourceCard or Table inside the workspace.`,
                                      isFollowUp: true,
                                      variantId: activeVariant,
                                    })
                                  }
                                >
                                  <span>Run &amp; Inject into Workspace ▸</span>
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </aside>

            {/* Drag-Resizable Split Handle */}
            <div
              className="morph-resizer"
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize video panel"
              onPointerDown={() => {
                resizingRef.current = true;
                document.body.style.cursor = "col-resize";
                document.body.style.userSelect = "none";
              }}
            />

            {/* Right Main Interactive Canvas */}
            <section className="morph-canvas-col">
              {/* Top Interactive Variant Tabs + Live Controls Counter */}
              <div className="morph-canvas-toolbar">
                <div className="morph-variant-tabs" role="tablist" aria-label="Workspace view">
                  {VARIANT_TABS.map((tab) => {
                    const isActive = activeVariant === tab.id;
                    const isCached = Boolean(variantCache[tab.id]);
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        disabled={isStreaming || (!openuiCode && tab.id !== "primary")}
                        className={`morph-variant-tab ${isActive ? "is-active" : ""}`}
                        onClick={() => handleVariantSwitch(tab.id)}
                      >
                        <span>{tab.label}</span>
                        {isCached && tab.id !== "primary" ? (
                          <span className="morph-cached-dot" title="Cached — instant switch" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>

                {controlBadges.length > 0 ? (
                  <div className="morph-controls-count" title="Live interactive components rendered">
                    {controlBadges.slice(0, 4).join(" · ")}
                  </div>
                ) : null}
              </div>

              {statusMessage ? (
                <div className="morph-status-bar">
                  <Loader2 size={13} className="morph-spin" />
                  <span>{statusMessage}</span>
                </div>
              ) : null}

              {errorMessage ? (
                <div className="morph-error-bar">
                  <strong>ERROR:</strong> {errorMessage}
                </div>
              ) : null}

              {/* Live OpenUI Rendered Workspace */}
              <div className="morph-workspace-surface">
                {openuiCode ? (
                  <Renderer
                    library={morphLibrary}
                    response={openuiCode}
                    isStreaming={isStreaming}
                    onAction={handleRendererAction}
                  />
                ) : isStreaming ? (
                  <div className="morph-stage-loading">
                    <DotGlobe
                      active={true}
                      pulseCount={receipts.length}
                      dark={themeMode === "dark"}
                      className="morph-stage-globe"
                    />
                    <div className="morph-stage-loading-text">
                      <div className="morph-stage-loading-title">Assembling workspace.</div>
                      <div className="morph-mono morph-stage-loading-sub">
                        {statusMessage || "Ingesting via Monid & streaming OpenUI Lang..."}
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Optional OpenUI Lang Source Inspector */}
              {showCode && openuiCode ? (
                <div className="morph-code-drawer">
                  <div className="morph-code-head">
                    <span>
                      OPENUI LANG · {openuiCode.split("\n").length} LINES · {openuiCode.length} CHARS
                    </span>
                    <button
                      type="button"
                      className="morph-btn-frame"
                      onClick={() => {
                        void navigator.clipboard.writeText(openuiCode);
                        setCopiedCode(true);
                        setTimeout(() => setCopiedCode(false), 1600);
                      }}
                    >
                      {copiedCode ? <Check size={12} /> : <Code2 size={12} />}
                      <span>{copiedCode ? "Copied" : "Copy"}</span>
                    </button>
                  </div>
                  <pre className="morph-code-pre">{openuiCode}</pre>
                </div>
              ) : null}

              {/* Double-Framed Bottom Tweak Command Bar */}
              <div className="morph-refine-outer">
                <form
                  className="morph-refine-inner"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!refineValue.trim() || isStreaming) return;
                    const q = refineValue;
                    setRefineValue("");
                    void runMorph({ input: q, isFollowUp: true, variantId: activeVariant });
                  }}
                >
                  <input
                    ref={refineInputRef}
                    type="text"
                    value={refineValue}
                    onChange={(e) => setRefineValue(e.target.value)}
                    disabled={isStreaming}
                    placeholder="Refine workspace — e.g. 'add a 10m timer', 'make gluten-free', 'compare on Reddit'..."
                    className="morph-refine-input"
                  />
                  <button
                    type="submit"
                    disabled={isStreaming || !refineValue.trim()}
                    className="morph-refine-submit"
                    aria-label="Apply workspace refinement"
                  >
                    {isStreaming ? (
                      <Loader2 size={12} className="morph-spin" />
                    ) : (
                      <Play size={10} fill="currentColor" strokeWidth={0} />
                    )}
                  </button>
                </form>
              </div>
            </section>
          </main>
        )}
      </div>
    </ThemeProvider>
  );
}
