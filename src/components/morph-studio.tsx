"use client";

import { DotGlobe } from "@/components/dot-globe";
import { WorkspaceRuntimeContext } from "@/components/workspace-context";
import { SingleMountYouTubePlayer, type SeekCommand } from "@/components/youtube-player";
import {
  countInteractiveControls,
  formatTimestamp,
  parseChaptersFromCode,
  stripOpenUiFences,
  type ChapterPoint,
  type SearchVideoHit,
} from "@/lib/input-helpers";
import { library as morphLibrary } from "@/lib/library";
import { DEFAULT_MODEL, MODEL_OPTIONS } from "@/lib/models";
import type { MonidReceipt, SourceEvidenceMeta, VideoMetaEvent } from "@/lib/monid";
import { PREBUILT_DEMOS, type PrebuiltDemoSpec } from "@/lib/prebuilt-demos";
import {
  createEmptyControls,
  createWorkspaceId,
  deleteWorkspaceFromList,
  duplicateWorkspaceInList,
  getServerWorkspacesSnapshot,
  getWorkspacesSnapshot,
  renameWorkspaceInList,
  saveWorkspacesBrowser,
  subscribeWorkspaces,
  upsertWorkspaceInList,
  type SavedWorkspace,
  type WorkspaceControlState,
} from "@/lib/workspace-store";
import { ThemeProvider, type Theme } from "@openuidev/intelligent-ui-library";
import { Renderer } from "@openuidev/react-lang";
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Code2,
  CopyPlus,
  ExternalLink,
  History,
  Loader2,
  Maximize2,
  Minimize2,
  Moon,
  Pencil,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  Sun,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

interface DiscoveredEndpoint {
  provider: string;
  endpoint: string;
  description: string;
  priceUsd: number;
  tags: string[];
  health: string;
  freeAlternative: string | null;
}

interface LastRunRequest {
  input: string;
  modeHint?: string;
  isFollowUp?: boolean;
  variantId?: string;
  videoUrl?: string;
  skipCache?: boolean;
}

interface UndoSnapshot {
  variantId: string;
  previousCode: string;
  label: string;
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
    hint: "KITCHEN MODE with reactive servings/weight Sliders, live scaled Table, StepFlow (with stable ids, seconds & durationSec timers), and grounded CommentErrata",
  },
  {
    id: "lab",
    label: "Tutorial Lab",
    hint: "INTERACTIVE LAB with SegmentedControl views, StepFlow, copyable Code blocks, monochrome Svg diagram, FlipQuizCard checks with stable ids, and grounded CommentErrata",
  },
  {
    id: "verdict",
    label: "Buyer Verdict",
    hint: "BUYER VERDICT with priority Sliders, CompareMeter gauges with basis & evidence, comparison Table, Chart, grounded CommentErrata, and Reddit MonidSourceCard cross-check",
  },
  {
    id: "study",
    label: "Study Studio",
    hint: "STUDY STUDIO with 3 FlipQuizCard interactive questions (with stable ids), Flashcard deck, StepFlow concept breakdown, and Celebration on completion",
  },
  {
    id: "checklist",
    label: "Guided Steps",
    hint: "EXECUTION CHECKLIST with StepFlow guided stepper (with stable ids), Checkbox(lineThrough: true) quick tasks, and live Timers",
  },
];

const VARIANT_TABS = [
  { id: "primary", label: "Workspace", prompt: null },
  {
    id: "quiz",
    label: "Quiz & Drill",
    prompt:
      "Transform this video into an interactive STUDY STUDIO with 3 FlipQuizCard multiple-choice checks (each with a unique stable id), a Flashcard carousel, and TimestampJump links to each answer (only if captions exist).",
  },
  {
    id: "checklist",
    label: "Guided Steps",
    prompt:
      "Transform this video into a tight, distraction-free EXECUTION FLOW centered on one StepFlow guided stepper (with stable ids, exact seconds if captions exist, and durationSec timers) plus Checkbox(lineThrough: true) prep items.",
  },
  {
    id: "reddit",
    label: "Reddit Check",
    prompt:
      "Call monid_reddit_crosscheck to verify the main claims, tips, and alternatives from this video against real Reddit threads. Add CompareMeter gauges (with clear basis & evidence='reddit') and MonidSourceCard links citing only real URLs returned by Monid.",
  },
];

const FIRST_CONTROL_PATTERN =
  /\b(?:Slider|StepFlow|FlipQuizCard|SegmentedControl|Checkbox|CompareMeter|Timer|Input)\(/;

function formatCompact(n?: number): string {
  if (typeof n !== "number" || !Number.isFinite(n)) return "";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

/** Normalize OpenUI snapshot values so `$var` keys rehydrate cleanly as raw values. */
function normalizeOpenUiStateSnapshot(
  raw: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (k.startsWith("$") && v && typeof v === "object" && !Array.isArray(v) && "value" in v) {
      out[k] = (v as { value: unknown }).value;
    } else {
      out[k] = v;
    }
  }
  return out;
}

function findActiveChapterSec(chapters: ChapterPoint[], currentTime: number): number | null {
  if (chapters.length === 0) return null;
  let active: number | null = null;
  for (const ch of chapters) {
    if (ch.seconds <= currentTime + 1.5) {
      active = ch.seconds;
    } else {
      break;
    }
  }
  return active;
}

export default function MorphStudio() {
  // Default to gallery-white light theme
  const [themeMode, setThemeMode] = useState<"light" | "dark">("light");
  const [selectedModel, setSelectedModel] = useState<string>(DEFAULT_MODEL);
  const [selectedPreset, setSelectedPreset] = useState<string>("auto");
  const [inputValue, setInputValue] = useState("");
  const [refineValue, setRefineValue] = useState("");

  // Interactive miniature preview on the Pizza example card
  const [miniPizzaBalls, setMiniPizzaBalls] = useState<number>(6);
  const miniPizzaTotalG = miniPizzaBalls * 250;
  const miniPizzaFlourG = Math.round(miniPizzaTotalG / (1 + 0.65 + 0.03));

  // Workspace identity & persistence state
  const [workspaceId, setWorkspaceId] = useState<string>("");
  const [workspaceName, setWorkspaceName] = useState<string>("");
  const [workspaceInput, setWorkspaceInput] = useState<string>("");
  const [isPrebuiltWorkspace, setIsPrebuiltWorkspace] = useState<boolean>(false);
  const [prebuiltId, setPrebuiltId] = useState<string | undefined>(undefined);

  const [isStreaming, setIsStreaming] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastRequest, setLastRequest] = useState<LastRunRequest | null>(null);

  const [activeVideo, setActiveVideo] = useState<VideoMetaEvent | null>(null);
  const [alternatives, setAlternatives] = useState<SearchVideoHit[]>([]);
  const [showAlternatives, setShowAlternatives] = useState(false);
  const [sourceMeta, setSourceMeta] = useState<SourceEvidenceMeta | null>(null);

  // Real playback state from single-mounted YouTube player
  const [seekCommand, setSeekCommand] = useState<SeekCommand | null>(null);
  const [playbackTime, setPlaybackTime] = useState<number>(0);
  const [isVideoPlaying, setIsVideoPlaying] = useState<boolean>(false);
  const [hasSeekInteracted, setHasSeekInteracted] = useState<boolean>(false);
  const [hoveredChapter, setHoveredChapter] = useState<ChapterPoint | null>(null);

  // Committed vs streaming draft code so errors/aborts never clobber a good workspace
  const [openuiCode, setOpenuiCode] = useState<string>("");
  const [streamingDraftCode, setStreamingDraftCode] = useState<string>("");
  const [activeVariant, setActiveVariant] = useState<string>("primary");
  const [variantCache, setVariantCache] = useState<Record<string, string>>({});
  const [controls, setControls] = useState<WorkspaceControlState>(() => createEmptyControls());
  const [hydratedOpenUiState, setHydratedOpenUiState] = useState<Record<string, unknown> | undefined>(
    undefined,
  );
  const [rendererEpoch, setRendererEpoch] = useState<number>(0);
  const [undoSnapshot, setUndoSnapshot] = useState<UndoSnapshot | null>(null);

  const [receipts, setReceipts] = useState<MonidReceipt[]>([]);
  const [expandedReceiptId, setExpandedReceiptId] = useState<string | null>(null);
  const [totalCostUsd, setTotalCostUsd] = useState<number>(0);
  const [firstControlMs, setFirstControlMs] = useState<number | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);

  // Left rail & drawers
  const [railTab, setRailTab] = useState<"receipts" | "discover">("receipts");
  const [discoverQuery, setDiscoverQuery] = useState("");
  const [discoverLoading, setDiscoverLoading] = useState(false);
  const [discoveredTools, setDiscoveredTools] = useState<DiscoveredEndpoint[]>([]);
  const [discoverError, setDiscoverError] = useState<string | null>(null);
  const [mobileSourcesOpen, setMobileSourcesOpen] = useState(false);

  const [railWidth, setRailWidth] = useState<number>(370);
  const [focusMode, setFocusMode] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // Archive rename & save-version state
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState<string>("");
  const [newVersionName, setNewVersionName] = useState<string>("");

  const savedWorkspaces = useSyncExternalStore(
    subscribeWorkspaces,
    getWorkspacesSnapshot,
    getServerWorkspacesSnapshot,
  );

  const abortRef = useRef<AbortController | null>(null);
  const heroInputRef = useRef<HTMLInputElement | null>(null);
  const refineInputRef = useRef<HTMLInputElement | null>(null);
  const settingsWrapRef = useRef<HTMLDivElement | null>(null);
  const resizingRef = useRef(false);

  // Live workspace snapshot ref so edits auto-persist synchronously without stale closures
  const latestWorkspaceRef = useRef<{
    id: string;
    name: string;
    input: string;
    video: VideoMetaEvent | null;
    alternatives: SearchVideoHit[];
    sourceMeta: SourceEvidenceMeta | null;
    activeVariant: string;
    variants: Record<string, string>;
    controls: WorkspaceControlState;
    receipts: MonidReceipt[];
    totalCostUsd: number;
    model: string;
    isPrebuilt: boolean;
    prebuiltId?: string;
  }>({
    id: "",
    name: "",
    input: "",
    video: null,
    alternatives: [],
    sourceMeta: null,
    activeVariant: "primary",
    variants: {},
    controls: createEmptyControls(),
    receipts: [],
    totalCostUsd: 0,
    model: DEFAULT_MODEL,
    isPrebuilt: false,
    prebuiltId: undefined,
  });

  useEffect(() => {
    latestWorkspaceRef.current = {
      id: workspaceId,
      name: workspaceName,
      input: workspaceInput,
      video: activeVideo,
      alternatives,
      sourceMeta,
      activeVariant,
      variants: variantCache,
      controls,
      receipts,
      totalCostUsd,
      model: selectedModel,
      isPrebuilt: isPrebuiltWorkspace,
      prebuiltId,
    };
  }, [
    workspaceId,
    workspaceName,
    workspaceInput,
    activeVideo,
    alternatives,
    sourceMeta,
    activeVariant,
    variantCache,
    controls,
    receipts,
    totalCostUsd,
    selectedModel,
    isPrebuiltWorkspace,
    prebuiltId,
  ]);

  const persistCurrentWorkspace = useCallback(
    (overrides?: Partial<SavedWorkspace>) => {
      const cur = latestWorkspaceRef.current;
      const variants = overrides?.variants ?? cur.variants;
      if (!cur.id && !overrides?.id) return;
      if (Object.keys(variants).length === 0) return;

      const id = overrides?.id ?? cur.id;
      const existing = getWorkspacesSnapshot().find((w) => w.id === id);
      const now = new Date().toISOString();
      const ws: SavedWorkspace = {
        id,
        name: overrides?.name ?? (cur.name || cur.video?.title || cur.input || "Workspace"),
        input: overrides?.input ?? cur.input,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
        video: overrides?.video !== undefined ? overrides.video : cur.video,
        alternatives: overrides?.alternatives ?? cur.alternatives,
        sourceMeta: overrides?.sourceMeta !== undefined ? overrides.sourceMeta : cur.sourceMeta,
        activeVariant: overrides?.activeVariant ?? cur.activeVariant,
        variants,
        controls: overrides?.controls ?? cur.controls,
        receipts: overrides?.receipts ?? cur.receipts,
        totalCostUsd: overrides?.totalCostUsd ?? cur.totalCostUsd,
        model: overrides?.model ?? cur.model,
        isPrebuilt: overrides?.isPrebuilt ?? cur.isPrebuilt,
        prebuiltId: overrides?.prebuiltId ?? cur.prebuiltId,
      };
      const next = upsertWorkspaceInList(getWorkspacesSnapshot(), ws);
      saveWorkspacesBrowser(next);
    },
    [],
  );

  // Close settings popover on outside click
  useEffect(() => {
    if (!showSettings) return;
    const onPointerDown = (e: PointerEvent) => {
      if (settingsWrapRef.current && !settingsWrapRef.current.contains(e.target as Node)) {
        setShowSettings(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [showSettings]);

  const displayedCode = isStreaming && streamingDraftCode ? streamingDraftCode : openuiCode;
  const chapters = useMemo(() => parseChaptersFromCode(displayedCode), [displayedCode]);
  const controlBadges = useMemo(
    () => countInteractiveControls(displayedCode, chapters),
    [displayedCode, chapters],
  );
  const hasWorkspace = Boolean(displayedCode || isStreaming || activeVideo || errorMessage);

  const activeChapterSec = useMemo(() => {
    if (!hasSeekInteracted && !isVideoPlaying && playbackTime === 0) return null;
    return findActiveChapterSec(chapters, playbackTime);
  }, [chapters, hasSeekInteracted, isVideoPlaying, playbackTime]);

  const seekTo = useCallback((seconds: number) => {
    const secs = Math.max(0, Math.floor(seconds));
    setPlaybackTime(secs);
    setHasSeekInteracted(true);
    setSeekCommand((prev) => ({ seconds: secs, nonce: (prev?.nonce ?? 0) + 1 }));
  }, []);

  const handlePlaybackUpdate = useCallback(
    ({ currentTime, isPlaying }: { currentTime: number; isPlaying: boolean }) => {
      setPlaybackTime(currentTime);
      setIsVideoPlaying(isPlaying);
      if (isPlaying || currentTime > 0.5) {
        setHasSeekInteracted(true);
      }
    },
    [],
  );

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

  // Keyboard shortcuts: / focuses input, Esc closes drawers, J/K step chapters from real playback time
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const isTyping = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";

      if (e.key === "Escape") {
        setShowHistory(false);
        setShowCode(false);
        setShowSettings(false);
        setFocusMode(false);
        return;
      }
      if (isTyping) return;

      if (e.key === "/") {
        e.preventDefault();
        if (hasWorkspace) refineInputRef.current?.focus();
        else heroInputRef.current?.focus();
      } else if ((e.key === "j" || e.key === "J") && chapters.length > 0 && hasWorkspace) {
        const cur = hasSeekInteracted || isVideoPlaying ? playbackTime : -1;
        const next = chapters.find((c) => c.seconds > cur + 1.5) ?? chapters[0];
        seekTo(next.seconds);
      } else if ((e.key === "k" || e.key === "K") && chapters.length > 0 && hasWorkspace) {
        const cur = hasSeekInteracted || isVideoPlaying ? playbackTime : Number.MAX_SAFE_INTEGER;
        const prev =
          [...chapters].reverse().find((c) => c.seconds < cur - 1.5) ??
          chapters[chapters.length - 1];
        seekTo(prev.seconds);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [chapters, hasSeekInteracted, hasWorkspace, isVideoPlaying, playbackTime, seekTo]);

  // Persist custom component edits (StepFlow, FlipQuizCard, CompareMeter) immediately as they happen
  const updateControls = useCallback(
    (updater: (prev: WorkspaceControlState) => WorkspaceControlState) => {
      setControls((prev) => {
        const next = updater(prev);
        latestWorkspaceRef.current = { ...latestWorkspaceRef.current, controls: next };
        persistCurrentWorkspace({ controls: next });
        return next;
      });
    },
    [persistCurrentWorkspace],
  );

  // Persist OpenUI `$variables` & form inputs immediately without resetting hydratedOpenUiState
  const handleOpenUiStateUpdate = useCallback(
    (rawState: Record<string, unknown>) => {
      if (isStreaming) return;
      const normalized = normalizeOpenUiStateSnapshot(rawState);
      if (Object.keys(normalized).length === 0) return;

      const variantKey = latestWorkspaceRef.current.activeVariant || "primary";
      setControls((prev) => {
        const next: WorkspaceControlState = {
          ...prev,
          openuiByVariant: {
            ...prev.openuiByVariant,
            [variantKey]: {
              ...(prev.openuiByVariant[variantKey] ?? {}),
              ...normalized,
            },
          },
        };
        latestWorkspaceRef.current = { ...latestWorkspaceRef.current, controls: next };
        persistCurrentWorkspace({ controls: next });
        return next;
      });
    },
    [isStreaming, persistCurrentWorkspace],
  );

  const openPrebuiltDemo = useCallback(
    (demo: PrebuiltDemoSpec, initialVars?: Record<string, unknown>) => {
      abortRef.current?.abort();
      const wsId = createWorkspaceId();
      const initialControls = createEmptyControls();
      if (initialVars && Object.keys(initialVars).length > 0) {
        initialControls.openuiByVariant.primary = { ...initialVars };
      }

      setIsStreaming(false);
      setErrorMessage(null);
      setStatusMessage(null);
      setStreamingDraftCode("");
      setUndoSnapshot(null);

      setWorkspaceId(wsId);
      setWorkspaceName(demo.title);
      setWorkspaceInput(demo.input);
      setIsPrebuiltWorkspace(true);
      setPrebuiltId(demo.id);

      setActiveVideo(demo.video);
      setAlternatives(demo.alternatives);
      setShowAlternatives(false);
      setSourceMeta(demo.sourceMeta);
      setReceipts(demo.receipts);
      setTotalCostUsd(0);
      setFirstControlMs(0);
      setLatencyMs(0);

      setVariantCache({ ...demo.variants });
      setActiveVariant("primary");
      setOpenuiCode(demo.variants.primary);
      setControls(initialControls);
      setHydratedOpenUiState(initialControls.openuiByVariant.primary);
      setRendererEpoch((e) => e + 1);

      setPlaybackTime(0);
      setIsVideoPlaying(false);
      setHasSeekInteracted(false);
      setSeekCommand(null);
      setFocusMode(false);
      setShowCode(false);
      setShowHistory(false);
      setMobileSourcesOpen(false);

      const now = new Date().toISOString();
      const saved: SavedWorkspace = {
        id: wsId,
        name: demo.title,
        input: demo.input,
        createdAt: now,
        updatedAt: now,
        video: demo.video,
        alternatives: demo.alternatives,
        sourceMeta: demo.sourceMeta,
        activeVariant: "primary",
        variants: { ...demo.variants },
        controls: initialControls,
        receipts: demo.receipts,
        totalCostUsd: 0,
        model: selectedModel,
        isPrebuilt: true,
        prebuiltId: demo.id,
      };
      latestWorkspaceRef.current = {
        id: wsId,
        name: demo.title,
        input: demo.input,
        video: demo.video,
        alternatives: demo.alternatives,
        sourceMeta: demo.sourceMeta,
        activeVariant: "primary",
        variants: { ...demo.variants },
        controls: initialControls,
        receipts: demo.receipts,
        totalCostUsd: 0,
        model: selectedModel,
        isPrebuilt: true,
        prebuiltId: demo.id,
      };
      saveWorkspacesBrowser(upsertWorkspaceInList(getWorkspacesSnapshot(), saved));
    },
    [selectedModel],
  );

  const runMorph = useCallback(
    async (opts: LastRunRequest) => {
      const trimmed = opts.input.trim();
      if (!trimmed) return;

      const targetVariant = opts.variantId ?? "primary";
      const isFollowUp = Boolean(opts.isFollowUp);
      const isRefreshInPlace = Boolean(opts.videoUrl && activeVideo);
      setLastRequest(opts);

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const prevVariantId = activeVariant;
      const prevCodeForTarget = variantCache[targetVariant] || openuiCode;
      const prevGoodCode = openuiCode;
      const prevGoodVideo = activeVideo;
      const prevGoodSourceMeta = sourceMeta;
      const prevGoodReceipts = receipts;
      const prevGoodCost = totalCostUsd;

      const activeId = isFollowUp && workspaceId ? workspaceId : createWorkspaceId();

      setIsStreaming(true);
      setErrorMessage(null);
      setStatusMessage(
        isFollowUp
          ? targetVariant !== prevVariantId
            ? `Building ${VARIANT_TABS.find((t) => t.id === targetVariant)?.label ?? targetVariant} view...`
            : "Updating workspace..."
          : isRefreshInPlace
            ? "Refreshing live data from video..."
            : "Finding video & fetching live Monid data...",
      );
      setFirstControlMs(null);
      setLatencyMs(null);
      setStreamingDraftCode("");

      if (!isFollowUp && !isRefreshInPlace) {
        setWorkspaceId(activeId);
        setWorkspaceInput(trimmed);
        setIsPrebuiltWorkspace(false);
        setPrebuiltId(undefined);
        setOpenuiCode("");
        setVariantCache({});
        setActiveVariant("primary");
        setControls(createEmptyControls());
        setHydratedOpenUiState(undefined);
        setReceipts([]);
        setTotalCostUsd(0);
        setActiveVideo(null);
        setAlternatives([]);
        setShowAlternatives(false);
        setSourceMeta(null);
        setPlaybackTime(0);
        setIsVideoPlaying(false);
        setHasSeekInteracted(false);
        setSeekCommand(null);
        setUndoSnapshot(null);
        setFocusMode(false);
      } else {
        setActiveVariant(targetVariant);
      }

      const startedAt = performance.now();
      let firstControlRecorded = false;
      let rawAccumulated = "";
      let streamHadError = false;
      let streamCompleted = false;
      let rafPending = false;

      let latestVideo: VideoMetaEvent | null = isFollowUp ? activeVideo : null;
      let latestAlts: SearchVideoHit[] = isFollowUp ? alternatives : [];
      let latestSourceMeta: SourceEvidenceMeta | null = isFollowUp ? sourceMeta : null;
      const collectedReceipts: MonidReceipt[] = isFollowUp ? [...receipts] : [];
      let latestCost = isFollowUp ? totalCostUsd : 0;

      const presetObj = MODE_PRESETS.find((p) => p.id === selectedPreset);
      const effectiveHint = opts.modeHint || presetObj?.hint || undefined;

      const flushDraft = () => {
        rafPending = false;
        const clean = stripOpenUiFences(rawAccumulated);
        setStreamingDraftCode(clean);
        if (!firstControlRecorded && FIRST_CONTROL_PATTERN.test(clean)) {
          firstControlRecorded = true;
          setFirstControlMs(Math.round(performance.now() - startedAt));
        }
      };

      try {
        const res = await fetch("/api/morph", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            input: trimmed,
            model: selectedModel,
            modeHint: effectiveHint,
            videoUrl: opts.videoUrl,
            skipCache: opts.skipCache,
            currentVideo: isFollowUp ? activeVideo : null,
            activeVariant: targetVariant,
            previousCode: isFollowUp ? prevCodeForTarget : undefined,
            sourceContext: isFollowUp ? sourceMeta?.sourceContext : undefined,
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
              if (!isFollowUp) {
                setWorkspaceName(latestVideo.title || trimmed);
              }
            } else if (eventType === "alternatives" && Array.isArray(payload.hits)) {
              latestAlts = payload.hits as SearchVideoHit[];
              setAlternatives(latestAlts);
            } else if (eventType === "source_meta") {
              latestSourceMeta = payload as unknown as SourceEvidenceMeta;
              setSourceMeta(latestSourceMeta);
            } else if (eventType === "delta" && typeof payload.delta === "string") {
              rawAccumulated += payload.delta;
              if (!rafPending) {
                rafPending = true;
                window.requestAnimationFrame(flushDraft);
              }
            } else if (eventType === "chunk" && typeof payload.text === "string") {
              // Backwards compatibility fallback
              rawAccumulated = payload.text;
              if (!rafPending) {
                rafPending = true;
                window.requestAnimationFrame(flushDraft);
              }
            } else if (eventType === "done") {
              streamCompleted = true;
              if (typeof payload.totalLatencyMs === "number") {
                setLatencyMs(payload.totalLatencyMs);
              } else {
                setLatencyMs(Math.round(performance.now() - startedAt));
              }
              setStatusMessage(null);
            } else if (eventType === "error" && typeof payload.message === "string") {
              streamHadError = true;
              setErrorMessage(payload.message);
              setStatusMessage(null);
            }
          }
        }

        const finalCleanCode = stripOpenUiFences(rawAccumulated).trim();

        // Commit ONLY when stream finished cleanly with real OpenUI Lang content
        if (streamCompleted && !streamHadError && finalCleanCode) {
          if (!firstControlRecorded) {
            setFirstControlMs(Math.round(performance.now() - startedAt));
          }

          if (isFollowUp && prevCodeForTarget && prevCodeForTarget !== finalCleanCode) {
            setUndoSnapshot({
              variantId: targetVariant,
              previousCode: prevCodeForTarget,
              label: trimmed.slice(0, 48),
            });
          } else if (isRefreshInPlace && prevGoodCode) {
            setUndoSnapshot({
              variantId: "primary",
              previousCode: prevGoodCode,
              label: "Refresh from video",
            });
          }

          const nextVariants: Record<string, string> = isFollowUp
            ? { ...variantCache, [targetVariant]: finalCleanCode }
            : { primary: finalCleanCode };

          const nextControls = isFollowUp ? controls : createEmptyControls();
          const finalName =
            isFollowUp && workspaceName
              ? workspaceName
              : latestVideo?.title || trimmed;

          setStreamingDraftCode("");
          setOpenuiCode(finalCleanCode);
          setVariantCache(nextVariants);
          setActiveVariant(targetVariant);
          setWorkspaceId(activeId);
          setWorkspaceName(finalName);
          setWorkspaceInput(isFollowUp ? workspaceInput : trimmed);
          setIsPrebuiltWorkspace(false);
          setPrebuiltId(undefined);
          setHydratedOpenUiState(nextControls.openuiByVariant[targetVariant]);
          setRendererEpoch((e) => e + 1);

          const now = new Date().toISOString();
          const existing = getWorkspacesSnapshot().find((w) => w.id === activeId);
          const ws: SavedWorkspace = {
            id: activeId,
            name: finalName,
            input: isFollowUp ? workspaceInput : trimmed,
            createdAt: existing?.createdAt ?? now,
            updatedAt: now,
            video: latestVideo,
            alternatives: latestAlts,
            sourceMeta: latestSourceMeta,
            activeVariant: targetVariant,
            variants: nextVariants,
            controls: nextControls,
            receipts: collectedReceipts,
            totalCostUsd: latestCost,
            model: selectedModel,
            isPrebuilt: false,
          };
          latestWorkspaceRef.current = {
            id: ws.id,
            name: ws.name,
            input: ws.input,
            video: ws.video,
            alternatives: ws.alternatives,
            sourceMeta: ws.sourceMeta,
            activeVariant: ws.activeVariant,
            variants: ws.variants,
            controls: ws.controls,
            receipts: ws.receipts,
            totalCostUsd: ws.totalCostUsd,
            model: ws.model,
            isPrebuilt: false,
            prebuiltId: undefined,
          };
          saveWorkspacesBrowser(upsertWorkspaceInList(getWorkspacesSnapshot(), ws));
        } else {
          // Restore previous good version cleanly — never save partial/errored content
          setStreamingDraftCode("");
          if (isFollowUp || isRefreshInPlace) {
            setActiveVariant(prevVariantId);
            setOpenuiCode(prevGoodCode);
            setActiveVideo(prevGoodVideo);
            setSourceMeta(prevGoodSourceMeta);
            setReceipts(prevGoodReceipts);
            setTotalCostUsd(prevGoodCost);
          }
          if (!streamHadError) {
            setErrorMessage("Generation ended before completing. Your previous workspace was preserved.");
          }
        }
      } catch (err) {
        setStreamingDraftCode("");
        if (isFollowUp || isRefreshInPlace) {
          setActiveVariant(prevVariantId);
          setOpenuiCode(prevGoodCode);
          setActiveVideo(prevGoodVideo);
          setSourceMeta(prevGoodSourceMeta);
          setReceipts(prevGoodReceipts);
          setTotalCostUsd(prevGoodCost);
        }
        if ((err as Error).name === "AbortError") {
          setStatusMessage(null);
          setErrorMessage(
            prevGoodCode ? "Generation cancelled. Previous workspace preserved." : "Generation cancelled.",
          );
        } else {
          setErrorMessage(err instanceof Error ? err.message : String(err));
          setStatusMessage(null);
        }
      } finally {
        setIsStreaming(false);
        setStatusMessage(null);
      }
    },
    [
      activeVariant,
      activeVideo,
      alternatives,
      controls,
      openuiCode,
      receipts,
      selectedModel,
      selectedPreset,
      sourceMeta,
      totalCostUsd,
      variantCache,
      workspaceId,
      workspaceInput,
      workspaceName,
    ],
  );

  const handleCancelStream = () => {
    abortRef.current?.abort();
  };

  const handleUndoEdit = () => {
    if (!undoSnapshot || isStreaming) return;
    const { variantId, previousCode } = undoSnapshot;
    const nextVariants = { ...variantCache, [variantId]: previousCode };
    setVariantCache(nextVariants);
    setActiveVariant(variantId);
    setOpenuiCode(previousCode);
    setHydratedOpenUiState(controls.openuiByVariant[variantId]);
    setRendererEpoch((e) => e + 1);
    setUndoSnapshot(null);
    persistCurrentWorkspace({ activeVariant: variantId, variants: nextVariants });
  };

  const handleVariantSwitch = (tabId: string) => {
    if (isStreaming || tabId === activeVariant) return;
    if (variantCache[tabId]) {
      setActiveVariant(tabId);
      setOpenuiCode(variantCache[tabId]);
      setHydratedOpenUiState(controls.openuiByVariant[tabId]);
      setRendererEpoch((e) => e + 1);
      persistCurrentWorkspace({ activeVariant: tabId });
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
        if (Number.isFinite(seconds)) seekTo(seconds);
        return;
      }
      const msg =
        event.humanFriendlyMessage ||
        (typeof event.params?.message === "string" ? event.params.message : "") ||
        (typeof event.params?.prompt === "string" ? event.params.prompt : "");
      if (msg.trim()) {
        void runMorph({ input: msg.trim(), isFollowUp: true, variantId: activeVariant });
      }
    },
    [activeVariant, runMorph, seekTo],
  );

  // Pressing New starts a blank input with Auto selected
  const handleReset = () => {
    abortRef.current?.abort();
    setIsStreaming(false);
    setStatusMessage(null);
    setErrorMessage(null);
    setInputValue("");
    setSelectedPreset("auto");
    setWorkspaceId("");
    setWorkspaceName("");
    setWorkspaceInput("");
    setIsPrebuiltWorkspace(false);
    setPrebuiltId(undefined);
    setOpenuiCode("");
    setStreamingDraftCode("");
    setVariantCache({});
    setActiveVariant("primary");
    setControls(createEmptyControls());
    setHydratedOpenUiState(undefined);
    setActiveVideo(null);
    setAlternatives([]);
    setShowAlternatives(false);
    setSourceMeta(null);
    setReceipts([]);
    setTotalCostUsd(0);
    setFirstControlMs(null);
    setLatencyMs(null);
    setPlaybackTime(0);
    setIsVideoPlaying(false);
    setHasSeekInteracted(false);
    setSeekCommand(null);
    setRefineValue("");
    setUndoSnapshot(null);
    setFocusMode(false);
    setShowCode(false);
  };

  const loadSaved = (ws: SavedWorkspace) => {
    abortRef.current?.abort();
    setIsStreaming(false);
    setErrorMessage(null);
    setStatusMessage(null);
    setStreamingDraftCode("");
    setUndoSnapshot(null);

    const variantKey = ws.variants[ws.activeVariant]
      ? ws.activeVariant
      : ws.variants.primary
        ? "primary"
        : Object.keys(ws.variants)[0] || "primary";
    const code = ws.variants[variantKey] ?? "";

    setWorkspaceId(ws.id);
    setWorkspaceName(ws.name);
    setWorkspaceInput(ws.input);
    setIsPrebuiltWorkspace(Boolean(ws.isPrebuilt));
    setPrebuiltId(ws.prebuiltId);

    setActiveVideo(ws.video);
    setAlternatives(ws.alternatives ?? []);
    setShowAlternatives(false);
    setSourceMeta(ws.sourceMeta ?? null);
    setVariantCache({ ...ws.variants });
    setActiveVariant(variantKey);
    setOpenuiCode(code);
    setControls(structuredClone(ws.controls));
    setHydratedOpenUiState(ws.controls.openuiByVariant[variantKey]);
    setRendererEpoch((e) => e + 1);

    setReceipts(ws.receipts);
    setTotalCostUsd(ws.totalCostUsd);
    setPlaybackTime(0);
    setIsVideoPlaying(false);
    setHasSeekInteracted(false);
    setSeekCommand(null);
    setShowHistory(false);
  };

  const handleSaveAsVersion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId || Object.keys(variantCache).length === 0) return;
    const currentRecord = getWorkspacesSnapshot().find((w) => w.id === workspaceId);
    const base: SavedWorkspace = currentRecord ?? {
      id: workspaceId,
      name: workspaceName || activeVideo?.title || "Workspace",
      input: workspaceInput,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      video: activeVideo,
      alternatives,
      sourceMeta,
      activeVariant,
      variants: variantCache,
      controls,
      receipts,
      totalCostUsd,
      model: selectedModel,
      isPrebuilt: isPrebuiltWorkspace,
      prebuiltId,
    };
    const label = newVersionName.trim() || `${base.name} · v${savedWorkspaces.length + 1}`;
    const { list, copy } = duplicateWorkspaceInList(getWorkspacesSnapshot(), base, label);
    saveWorkspacesBrowser(list);
    setWorkspaceId(copy.id);
    setWorkspaceName(copy.name);
    setIsPrebuiltWorkspace(false);
    setNewVersionName("");
  };

  const handleCommitRename = (id: string) => {
    const clean = renameDraft.trim();
    if (clean) {
      saveWorkspacesBrowser(renameWorkspaceInList(getWorkspacesSnapshot(), id, clean));
      if (id === workspaceId) setWorkspaceName(clean);
    }
    setRenamingId(null);
    setRenameDraft("");
  };

  const handleDeleteWorkspace = (id: string) => {
    saveWorkspacesBrowser(deleteWorkspaceFromList(getWorkspacesSnapshot(), id));
  };

  const maxLatency = useMemo(
    () => Math.max(500, ...receipts.map((r) => r.latencyMs || 0)),
    [receipts],
  );

  const videoDuration =
    activeVideo?.durationSeconds || Math.max(1, ...chapters.map((c) => c.seconds + 20));
  const progressPct =
    (hasSeekInteracted || isVideoPlaying) && videoDuration > 0
      ? Math.min(100, (playbackTime / videoDuration) * 100)
      : 0;

  const isExternalTikTok = Boolean(activeVideo && activeVideo.platform === "tiktok");

  const runtimeContextValue = useMemo(
    () => ({
      controls,
      updateControls,
      playback: {
        currentTime: playbackTime,
        isPlaying: isVideoPlaying,
        hasInteracted: hasSeekInteracted,
        platform: activeVideo?.platform ?? ("youtube" as const),
        isExternalOnly: isExternalTikTok,
        externalUrl: activeVideo?.url,
        activeChapterSec,
      },
      seekTo,
    }),
    [
      activeChapterSec,
      activeVideo?.platform,
      activeVideo?.url,
      controls,
      hasSeekInteracted,
      isExternalTikTok,
      isVideoPlaying,
      playbackTime,
      seekTo,
      updateControls,
    ],
  );

  const currentModelLabel =
    MODEL_OPTIONS.find((m) => m.id === selectedModel)?.name ?? "Default model";

  return (
    <ThemeProvider mode={themeMode} lightTheme={LIGHT_OPENUI_THEME} darkTheme={DARK_OPENUI_THEME}>
      <WorkspaceRuntimeContext.Provider value={runtimeContextValue}>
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
              {displayedCode ? (
                <>
                  <button
                    type="button"
                    onClick={() => setFocusMode((v) => !v)}
                    className={`morph-btn-frame ${focusMode ? "is-active" : ""}`}
                    title={focusMode ? "Exit focus mode (Esc)" : "Expand workspace"}
                    aria-label={focusMode ? "Show split view" : "Expand workspace"}
                  >
                    {focusMode ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
                    <span className="morph-hide-sm">{focusMode ? "Split" : "Focus"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCode((v) => !v)}
                    className={`morph-btn-frame ${showCode ? "is-active" : ""}`}
                    title="Inspect OpenUI Lang"
                    aria-label="Inspect OpenUI source code"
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
                aria-label={`Open archive (${savedWorkspaces.length} saved)`}
              >
                <History size={12} />
                <span className="morph-hide-sm">Archive</span>
                {savedWorkspaces.length > 0 ? (
                  <span className="morph-badge-num">{savedWorkspaces.length}</span>
                ) : null}
              </button>

              {/* Settings Popover (Model selector tucked cleanly out of header clutter) */}
              <div className="morph-settings-wrap" ref={settingsWrapRef}>
                <button
                  type="button"
                  onClick={() => setShowSettings((v) => !v)}
                  className={`morph-icon-frame ${showSettings ? "is-active" : ""}`}
                  aria-label="Model settings"
                  aria-expanded={showSettings}
                  title={`Model: ${currentModelLabel}`}
                >
                  <Settings size={13} />
                </button>
                {showSettings ? (
                  <div className="morph-settings-pop" role="dialog" aria-label="Workspace settings">
                    <span className="morph-settings-label">GENERATION MODEL</span>
                    <label className="morph-select-wrap" aria-label="Select model">
                      <select
                        value={selectedModel}
                        onChange={(e) => setSelectedModel(e.target.value)}
                        className="morph-select"
                        style={{ width: "100%" }}
                      >
                        {MODEL_OPTIONS.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} {m.badge ? `· ${m.badge}` : ""}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="morph-settings-hint">
                      Used for live video builds, follow-up refinements, and Refresh from video.
                    </div>
                  </div>
                ) : null}
              </div>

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
              <aside
                className="morph-drawer"
                role="dialog"
                aria-label="Saved workspaces archive"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="morph-drawer-head">
                  <span>ARCHIVE / SAVED WORKSPACES</span>
                  <button
                    type="button"
                    onClick={() => setShowHistory(false)}
                    className="morph-icon-frame"
                    aria-label="Close archive"
                  >
                    <X size={14} />
                  </button>
                </div>

                {hasWorkspace && Object.keys(variantCache).length > 0 ? (
                  <form className="morph-drawer-save-ver" onSubmit={handleSaveAsVersion}>
                    <input
                      type="text"
                      value={newVersionName}
                      onChange={(e) => setNewVersionName(e.target.value)}
                      placeholder="Name a new version of this video..."
                      className="morph-rename-input"
                      aria-label="New version name"
                    />
                    <button type="submit" className="morph-btn-frame" title="Save copy as new version">
                      <CopyPlus size={12} />
                      <span>Save copy</span>
                    </button>
                  </form>
                ) : null}

                {savedWorkspaces.length === 0 ? (
                  <div className="morph-drawer-empty">
                    No workspaces saved yet. Open an example or paste a YouTube or TikTok link to
                    build your first workspace.
                  </div>
                ) : (
                  <div className="morph-drawer-list">
                    {savedWorkspaces.map((ws, i) => {
                      const isCurrent = ws.id === workspaceId;
                      const viewCount = Object.keys(ws.variants).length;
                      const isRenaming = renamingId === ws.id;
                      return (
                        <div
                          key={ws.id}
                          className={`morph-history-card ${isCurrent ? "is-current" : ""}`}
                        >
                          {isRenaming ? (
                            <form
                              className="morph-rename-form"
                              onSubmit={(e) => {
                                e.preventDefault();
                                handleCommitRename(ws.id);
                              }}
                            >
                              <input
                                type="text"
                                value={renameDraft}
                                onChange={(e) => setRenameDraft(e.target.value)}
                                className="morph-rename-input"
                                aria-label="Rename workspace"
                                autoFocus
                              />
                              <button
                                type="submit"
                                className="morph-icon-frame"
                                aria-label="Save new name"
                              >
                                <Check size={12} />
                              </button>
                              <button
                                type="button"
                                className="morph-icon-frame"
                                aria-label="Cancel rename"
                                onClick={() => setRenamingId(null)}
                              >
                                <X size={12} />
                              </button>
                            </form>
                          ) : (
                            <button
                              type="button"
                              onClick={() => loadSaved(ws)}
                              className="morph-history-open"
                            >
                              <div className="morph-history-top">
                                <span className="morph-mono">
                                  {String(i + 1).padStart(2, "0")}
                                  {ws.isPrebuilt ? " · EXAMPLE" : ""}
                                </span>
                                <span className="morph-mono">${ws.totalCostUsd.toFixed(4)}</span>
                              </div>
                              <div className="morph-history-title">{ws.name}</div>
                              <div className="morph-history-meta">
                                <span>{ws.video?.channel || "Workspace"}</span>
                                <span>·</span>
                                <span>
                                  {viewCount} {viewCount === 1 ? "view" : "views"}
                                </span>
                                <span>·</span>
                                <span>{ws.receipts.length} calls</span>
                              </div>
                            </button>
                          )}

                          {!isRenaming ? (
                            <div className="morph-history-actions">
                              <button
                                type="button"
                                className="mc-mini-btn"
                                aria-label={`Rename ${ws.name}`}
                                onClick={() => {
                                  setRenamingId(ws.id);
                                  setRenameDraft(ws.name);
                                }}
                              >
                                <Pencil size={10} style={{ display: "inline", marginRight: 4 }} />
                                Rename
                              </button>
                              <button
                                type="button"
                                className="mc-mini-btn"
                                aria-label={`Delete ${ws.name}`}
                                onClick={() => handleDeleteWorkspace(ws.id)}
                              >
                                <Trash2 size={10} style={{ display: "inline", marginRight: 4 }} />
                                Delete
                              </button>
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                )}
              </aside>
            </div>
          ) : null}

          {/* ================= LAUNCHER ================= */}
          {!hasWorkspace ? (
            <main className="morph-launcher">
              <DotGlobe
                active={false}
                pulseCount={receipts.length}
                dark={themeMode === "dark"}
                className="morph-globe-canvas"
              />

              <div className="morph-hero-center">
                <h1 className="morph-h1">Turn a video into something you can use.</h1>
                <p className="morph-subtitle">
                  Scale a recipe, follow a tutorial or quiz yourself on what you watched.
                </p>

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
                      aria-label="Build workspace"
                    >
                      <Play size={11} fill="currentColor" strokeWidth={0} />
                      <span>Build workspace</span>
                    </button>
                  </form>
                </div>

                {/* Mode Selector Strip (Auto default) */}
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

              {/* Prebuilt Interactive Examples Strip */}
              <section className="morph-demos-bar" aria-label="Prebuilt interactive examples">
                <div className="morph-demos-grid">
                  {PREBUILT_DEMOS.map((demo) => {
                    const isPizza = demo.id === "demo-pizza";
                    return (
                      <div
                        key={demo.id}
                        role="button"
                        tabIndex={0}
                        className="morph-demo-cell"
                        onClick={() =>
                          openPrebuiltDemo(
                            demo,
                            isPizza ? { $balls: miniPizzaBalls } : undefined,
                          )
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            openPrebuiltDemo(
                              demo,
                              isPizza ? { $balls: miniPizzaBalls } : undefined,
                            );
                          }
                        }}
                      >
                        <div className="morph-demo-head">
                          <span className="morph-mono">
                            {demo.index} / {demo.mode}
                          </span>
                          <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                            <span className="morph-demo-tag">PREBUILT EXAMPLE</span>
                            <ArrowUpRight size={14} className="morph-demo-arrow" />
                          </div>
                        </div>
                        <div className="morph-demo-title">{demo.title}</div>
                        <div className="morph-demo-sub">{demo.subtitle}</div>

                        {isPizza ? (
                          <div
                            className="morph-mini-preview"
                            onClick={(e) => e.stopPropagation()}
                            onKeyDown={(e) => e.stopPropagation()}
                          >
                            <div className="morph-mini-preview-top">
                              <span>TRY SCALING · {miniPizzaBalls} BALLS</span>
                              <span className="morph-mini-preview-val">
                                {miniPizzaFlourG.toLocaleString()} g flour ·{" "}
                                {miniPizzaTotalG.toLocaleString()} g dough
                              </span>
                            </div>
                            <div className="morph-mini-preview-controls">
                              <div className="morph-mini-pills" role="group" aria-label="Quick batch size">
                                {[4, 6, 9].map((n) => (
                                  <button
                                    key={n}
                                    type="button"
                                    className={`morph-mini-pill ${miniPizzaBalls === n ? "is-active" : ""}`}
                                    onClick={() => setMiniPizzaBalls(n)}
                                  >
                                    {n}
                                  </button>
                                ))}
                              </div>
                              <input
                                type="range"
                                min={2}
                                max={12}
                                step={1}
                                value={miniPizzaBalls}
                                onChange={(e) => setMiniPizzaBalls(Number(e.target.value))}
                                className="morph-mini-range"
                                aria-label="Preview pizza dough balls"
                              />
                            </div>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
                <div className="morph-launcher-foot">
                  <span>INSTANT PREBUILT EXAMPLES · OFFLINE-SAFE INTERACTIVE PREVIEWS</span>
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
              {/* Left Sticky Rail (via display:contents on mobile so video sits first, workspace second, sources third) */}
              <aside className="morph-rail">
                {/* 01. Source Video + Single-Mount Player + Chapter Scrubber */}
                <div className="morph-panel morph-video-panel">
                  <div className="morph-panel-head">
                    <span>01 / SOURCE VIDEO</span>
                    <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                      {activeVideo?.url ? (
                        <button
                          type="button"
                          disabled={isStreaming}
                          onClick={() =>
                            void runMorph({
                              input: workspaceInput || activeVideo.url,
                              videoUrl: activeVideo.url,
                              skipCache: true,
                            })
                          }
                          className="morph-link-inline"
                          title="Run a fresh live build from this exact video"
                        >
                          <RefreshCw size={11} />
                          <span>Refresh from video</span>
                        </button>
                      ) : null}
                      {activeVideo?.url ? (
                        <a
                          href={activeVideo.url}
                          target="_blank"
                          rel="noreferrer"
                          className="morph-link-inline"
                        >
                          <span>{isExternalTikTok ? "Open on TikTok" : "OPEN"}</span>
                          <ExternalLink size={11} />
                        </a>
                      ) : null}
                    </div>
                  </div>

                  {activeVideo?.platform === "youtube" ? (
                    <SingleMountYouTubePlayer
                      videoId={activeVideo.videoId}
                      title={activeVideo.title}
                      seekCommand={seekCommand}
                      onPlaybackUpdate={handlePlaybackUpdate}
                    />
                  ) : activeVideo?.thumbnailUrl ? (
                    <a
                      href={activeVideo.url}
                      target="_blank"
                      rel="noreferrer"
                      className="morph-video-thumb-bg"
                      role="img"
                      aria-label={activeVideo.title}
                      style={{ backgroundImage: `url("${activeVideo.thumbnailUrl}")` }}
                    >
                      <span className="morph-thumb-overlay">
                        <Play size={14} fill="currentColor" />
                        <span>{isExternalTikTok ? "Open on TikTok" : "Open source video"}</span>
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
                          <span>· {formatTimestamp(activeVideo.durationSeconds)}</span>
                        ) : null}
                        {activeVideo.views ? <span>· {formatCompact(activeVideo.views)} views</span> : null}
                      </div>
                    </div>
                  ) : null}

                  {/* Grounding / Evidence Summary Chips */}
                  {sourceMeta ? (
                    <div className="morph-evidence-row" aria-label="Evidence sources">
                      {isPrebuiltWorkspace ? (
                        <span className="morph-evidence-chip">PREBUILT EXAMPLE</span>
                      ) : null}
                      <span
                        className={`morph-evidence-chip ${sourceMeta.hasTranscript ? "" : "is-warn"}`}
                      >
                        {sourceMeta.hasTranscript
                          ? `TRANSCRIPT (${sourceMeta.transcriptSegmentCount})`
                          : "NO CAPTIONS"}
                      </span>
                      <span
                        className={`morph-evidence-chip ${sourceMeta.hasComments ? "" : "is-warn"}`}
                      >
                        {sourceMeta.hasComments
                          ? `COMMENTS (${sourceMeta.commentCount})`
                          : "COMMENTS OFF"}
                      </span>
                      {sourceMeta.hasReddit ? (
                        <span className="morph-evidence-chip">
                          REDDIT ({sourceMeta.redditCount})
                        </span>
                      ) : null}
                    </div>
                  ) : null}

                  {/* Alternative Video Picker ("Change video") */}
                  {alternatives.length > 1 ? (
                    <div>
                      <button
                        type="button"
                        className="mc-mini-btn"
                        onClick={() => setShowAlternatives((v) => !v)}
                        aria-expanded={showAlternatives}
                      >
                        {showAlternatives
                          ? "Hide alternatives"
                          : `Change video (${alternatives.length - 1} other matches)`}
                      </button>
                      {showAlternatives ? (
                        <div className="morph-alt-list">
                          {alternatives.map((hit) => {
                            const isSelected = activeVideo?.videoId === hit.id;
                            return (
                              <button
                                key={hit.id}
                                type="button"
                                disabled={isStreaming || isSelected}
                                className={`morph-alt-item ${isSelected ? "is-current" : ""}`}
                                onClick={() => {
                                  setShowAlternatives(false);
                                  void runMorph({
                                    input: workspaceInput || hit.title,
                                    videoUrl: hit.url,
                                  });
                                }}
                              >
                                <span className="morph-alt-title">{hit.title}</span>
                                <span className="morph-alt-meta">
                                  {hit.channel}
                                  {hit.durationSeconds
                                    ? ` · ${formatTimestamp(hit.durationSeconds)}`
                                    : ""}
                                  {hit.views ? ` · ${formatCompact(hit.views)} views` : ""}
                                  {isSelected ? " · ACTIVE" : ""}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  {/* Interactive Chapter Scrubber Bar (shares canonical `chapters` list with toolbar) */}
                  {chapters.length > 0 ? (
                    <div className="morph-scrubber">
                      <div className="morph-scrubber-head">
                        <span className="morph-mono">
                          {hoveredChapter
                            ? `${formatTimestamp(hoveredChapter.seconds)} · ${hoveredChapter.label}`
                            : hasSeekInteracted || isVideoPlaying
                              ? `${isVideoPlaying ? "PLAYING" : "PAUSED"} · ${formatTimestamp(playbackTime)}`
                              : `${chapters.length} KEY ${chapters.length === 1 ? "CHAPTER" : "CHAPTERS"} (J/K)`}
                        </span>
                        <div className="morph-scrubber-nav">
                          <button
                            type="button"
                            className="morph-tiny-btn"
                            title="Previous chapter (K)"
                            aria-label="Previous chapter"
                            onClick={() => {
                              const cur =
                                hasSeekInteracted || isVideoPlaying
                                  ? playbackTime
                                  : Number.MAX_SAFE_INTEGER;
                              const prev =
                                [...chapters].reverse().find((c) => c.seconds < cur - 1.5) ??
                                chapters[chapters.length - 1];
                              seekTo(prev.seconds);
                            }}
                          >
                            <ChevronLeft size={12} />
                          </button>
                          <button
                            type="button"
                            className="morph-tiny-btn"
                            title="Next chapter (J)"
                            aria-label="Next chapter"
                            onClick={() => {
                              const cur = hasSeekInteracted || isVideoPlaying ? playbackTime : -1;
                              const next =
                                chapters.find((c) => c.seconds > cur + 1.5) ?? chapters[0];
                              seekTo(next.seconds);
                            }}
                          >
                            <ChevronRight size={12} />
                          </button>
                        </div>
                      </div>
                      <div className="morph-scrubber-track">
                        <div className="morph-scrubber-fill" style={{ width: `${progressPct}%` }} />
                        {chapters.map((ch) => {
                          const leftPct = Math.min(
                            98,
                            Math.max(2, (ch.seconds / videoDuration) * 100),
                          );
                          const isCurrent =
                            activeChapterSec !== null &&
                            Math.abs(activeChapterSec - ch.seconds) <= 2;
                          return (
                            <button
                              key={`${ch.seconds}-${ch.label}`}
                              type="button"
                              className={`morph-scrubber-tick ${isCurrent ? "is-active" : ""}`}
                              style={{ left: `${leftPct}%` }}
                              title={`${formatTimestamp(ch.seconds)} — ${ch.label}`}
                              aria-label={`Jump to ${formatTimestamp(ch.seconds)} ${ch.label}`}
                              onMouseEnter={() => setHoveredChapter(ch)}
                              onMouseLeave={() => setHoveredChapter(null)}
                              onClick={() => seekTo(ch.seconds)}
                            />
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </div>

                {/* 02. Monid Telemetry + Live Catalog Explorer (Collapsed under "Sources" on mobile) */}
                <div className="morph-panel morph-sources-panel">
                  <div className="morph-panel-head">
                    <div className="morph-rail-tabs">
                      <button
                        type="button"
                        className={`morph-rail-tab ${railTab === "receipts" ? "is-active" : ""}`}
                        onClick={() => {
                          setRailTab("receipts");
                          setMobileSourcesOpen(true);
                        }}
                      >
                        RECEIPTS ({receipts.length})
                      </button>
                      <button
                        type="button"
                        className={`morph-rail-tab ${railTab === "discover" ? "is-active" : ""}`}
                        onClick={() => {
                          setRailTab("discover");
                          setMobileSourcesOpen(true);
                        }}
                      >
                        DISCOVER
                      </button>
                    </div>
                    <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                      <span className="morph-mono morph-cost-tag">${totalCostUsd.toFixed(4)}</span>
                      <button
                        type="button"
                        className="morph-mobile-sources-toggle"
                        aria-expanded={mobileSourcesOpen}
                        onClick={() => setMobileSourcesOpen((v) => !v)}
                      >
                        <span>Sources ({receipts.length})</span>
                        {mobileSourcesOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                      </button>
                    </div>
                  </div>

                  <div
                    className={`morph-sources-body ${mobileSourcesOpen ? "" : "is-collapsed-mobile"}`}
                  >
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
                              const barPct = Math.max(
                                6,
                                Math.round((r.latencyMs / maxLatency) * 100),
                              );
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
                                    <span
                                      className={`morph-status-tag ${r.cached ? "is-cached" : r.status === "COMPLETED" ? "is-ok" : "is-fail"}`}
                                    >
                                      {r.cached
                                        ? "CACHE"
                                        : r.status === "COMPLETED"
                                          ? "OK"
                                          : r.status}
                                    </span>
                                  </div>
                                  <div className="morph-receipt-summary">{r.summary}</div>
                                  <div className="morph-latency-bar">
                                    <div
                                      className="morph-latency-fill"
                                      style={{ width: `${barPct}%` }}
                                    />
                                  </div>
                                  {expanded ? (
                                    <div className="morph-receipt-detail">
                                      <div>Purpose: {r.purpose}</div>
                                      <div>
                                        Latency: {(r.latencyMs / 1000).toFixed(2)}s · Cost: $
                                        {r.costUsd.toFixed(4)}
                                      </div>
                                      <div className="morph-mono">Run ID: {r.runId}</div>
                                    </div>
                                  ) : null}
                                </button>
                              );
                            })}
                          </div>
                        )}
                        {latencyMs !== null || firstControlMs !== null ? (
                          <div className="morph-panel-foot">
                            <span>
                              {firstControlMs !== null
                                ? firstControlMs === 0
                                  ? "INSTANT PREBUILT"
                                  : `FIRST CONTROL ${(firstControlMs / 1000).toFixed(1)}s`
                                : "CLICK ANY ROW TO INSPECT"}
                            </span>
                            <span>
                              {latencyMs !== null && latencyMs > 0
                                ? `${(latencyMs / 1000).toFixed(1)}s TOTAL`
                                : "0.0s TOTAL"}
                            </span>
                          </div>
                        ) : null}
                      </>
                    ) : (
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
                            Search Monid&apos;s live catalog and inject any endpoint straight into
                            your workspace (capped at $0.02/call).
                          </div>
                        ) : (
                          <div className="morph-discover-list">
                            {discoveredTools.map((tool) => {
                              const ep = tool.freeAlternative ?? tool.endpoint;
                              const isFree =
                                tool.tags.includes("free") || tool.freeAlternative !== null;
                              return (
                                <div
                                  key={`${tool.provider}-${tool.endpoint}`}
                                  className="morph-discover-item"
                                >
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
                {/* Top Interactive Variant Tabs + Undo + Canonical Controls Counter */}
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
                          disabled={isStreaming || (!displayedCode && tab.id !== "primary")}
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

                  <div className="morph-toolbar-right">
                    {undoSnapshot && !isStreaming ? (
                      <button
                        type="button"
                        className="mc-mini-btn"
                        onClick={handleUndoEdit}
                        title={`Undo: ${undoSnapshot.label}`}
                      >
                        <Undo2 size={10} style={{ display: "inline", marginRight: 4 }} />
                        Undo edit
                      </button>
                    ) : null}
                    {controlBadges.length > 0 ? (
                      <div
                        className="morph-controls-count"
                        title="Live interactive components rendered"
                      >
                        {controlBadges.slice(0, 4).join(" · ")}
                      </div>
                    ) : null}
                  </div>
                </div>

                {/* Single Unified Progress Banner with Cancel */}
                {isStreaming && statusMessage ? (
                  <div className="morph-status-bar" role="status">
                    <div className="morph-status-left">
                      <Loader2 size={13} className="morph-spin" />
                      <span>{statusMessage}</span>
                    </div>
                    <div className="morph-status-actions">
                      <button type="button" className="mc-mini-btn" onClick={handleCancelStream}>
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : null}

                {/* Error / Cancelled Banner with Retry */}
                {errorMessage && !isStreaming ? (
                  <div className="morph-error-bar" role="alert">
                    <div>
                      <strong>Notice:</strong> {errorMessage}
                    </div>
                    <div className="morph-status-actions">
                      {lastRequest ? (
                        <button
                          type="button"
                          className="mc-mini-btn"
                          onClick={() => void runMorph(lastRequest)}
                        >
                          Retry
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="mc-mini-btn"
                        onClick={() => setErrorMessage(null)}
                        aria-label="Dismiss message"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                ) : null}

                {/* Live OpenUI Rendered Workspace */}
                <div className="morph-workspace-surface">
                  {displayedCode ? (
                    <Renderer
                      key={`${workspaceId}:${activeVariant}:${rendererEpoch}`}
                      library={morphLibrary}
                      response={displayedCode}
                      isStreaming={isStreaming}
                      initialState={hydratedOpenUiState}
                      onStateUpdate={handleOpenUiStateUpdate}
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
                        <div className="morph-stage-loading-title">Building workspace.</div>
                        <div className="morph-mono morph-stage-loading-sub">
                          Fetching transcript, comments &amp; assembling live controls
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>

                {/* Optional OpenUI Lang Source Inspector */}
                {showCode && displayedCode ? (
                  <div className="morph-code-drawer">
                    <div className="morph-code-head">
                      <span>
                        OPENUI LANG · {displayedCode.split("\n").length} LINES ·{" "}
                        {displayedCode.length} CHARS
                      </span>
                      <button
                        type="button"
                        className="morph-btn-frame"
                        onClick={() => {
                          void navigator.clipboard.writeText(displayedCode);
                          setCopiedCode(true);
                          setTimeout(() => setCopiedCode(false), 1600);
                        }}
                      >
                        {copiedCode ? <Check size={12} /> : <Code2 size={12} />}
                        <span>{copiedCode ? "Copied" : "Copy"}</span>
                      </button>
                    </div>
                    <pre className="morph-code-pre">{displayedCode}</pre>
                  </div>
                ) : null}

                {/* Double-Framed Bottom Refinement Bar */}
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
                      placeholder={
                        activeVariant === "quiz"
                          ? "Refine quiz — e.g. 'add a 4th question on fermentation'..."
                          : "Refine this view — e.g. 'add a 10m timer', 'make gluten-free', 'compare on Reddit'..."
                      }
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
      </WorkspaceRuntimeContext.Provider>
    </ThemeProvider>
  );
}
