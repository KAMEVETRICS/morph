import type { SearchVideoHit } from "@/lib/input-helpers";
import type { MonidReceipt, SourceEvidenceMeta, VideoMetaEvent } from "@/lib/monid";

export interface StepTimerState {
  /** Wall-clock epoch ms when running countdown finishes; null if paused or idle. */
  endAtMs: number | null;
  /** Seconds remaining when paused; null if idle or running. */
  pausedRemainingSec: number | null;
}

export interface StepFlowControlState {
  currentIdx: number;
  completedIds: string[];
  timers: Record<string, StepTimerState>;
}

export interface WorkspaceControlState {
  /** Per-variant OpenUI reactive `$variable` / form state from `<Renderer onStateUpdate>`. */
  openuiByVariant: Record<string, Record<string, unknown>>;
  /** Persisted StepFlow state keyed by stable flow ID. */
  stepFlows: Record<string, StepFlowControlState>;
  /** Persisted FlipQuizCard selected option index keyed by stable quiz ID. */
  quizzes: Record<string, number | null>;
  /** Persisted CompareMeter focus state keyed by stable meter ID. */
  compareMeters: Record<string, "both" | "left" | "right">;
}

export interface SavedWorkspace {
  id: string;
  name: string;
  input: string;
  createdAt: string;
  updatedAt: string;
  video: VideoMetaEvent | null;
  alternatives: SearchVideoHit[];
  sourceMeta: SourceEvidenceMeta | null;
  activeVariant: string;
  variants: Record<string, string>;
  controls: WorkspaceControlState;
  receipts: MonidReceipt[];
  totalCostUsd: number;
  model: string;
  isPrebuilt?: boolean;
  prebuiltId?: string;
}

export const STORAGE_KEY = "morph.workspaces.v3";
const LEGACY_STORAGE_KEY = "morph.workspaces.v2";
const MAX_SAVED_WORKSPACES = 20;

export function createEmptyControls(): WorkspaceControlState {
  return {
    openuiByVariant: {},
    stepFlows: {},
    quizzes: {},
    compareMeters: {},
  };
}

/** Deterministic FNV-1a hash + readable slug so steps/quizzes always get stable IDs. */
export function makeStableId(prefix: string, raw: string, fallbackIndex?: number): string {
  const normalized = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 28);
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(36).slice(0, 6);
  const suffix = normalized || (fallbackIndex !== undefined ? String(fallbackIndex) : "item");
  return `${prefix}-${suffix}-${hex}`;
}

export function computeRemainingSeconds(
  timer: StepTimerState | undefined,
  nowMs: number = Date.now(),
): { remaining: number | null; running: boolean } {
  if (!timer) return { remaining: null, running: false };
  if (typeof timer.endAtMs === "number") {
    const diff = Math.max(0, Math.ceil((timer.endAtMs - nowMs) / 1000));
    return { remaining: diff, running: diff > 0 };
  }
  if (typeof timer.pausedRemainingSec === "number") {
    return { remaining: Math.max(0, Math.floor(timer.pausedRemainingSec)), running: false };
  }
  return { remaining: null, running: false };
}

export function normalizeSavedWorkspace(raw: unknown): SavedWorkspace | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === "string" && obj.id.trim() ? obj.id : `ws-${Date.now()}`;
  const video = (obj.video && typeof obj.video === "object" ? obj.video : null) as VideoMetaEvent | null;
  const input = typeof obj.input === "string" ? obj.input : video?.title ?? "Untitled Workspace";
  const name =
    typeof obj.name === "string" && obj.name.trim()
      ? obj.name
      : video?.title || input || "Untitled Workspace";

  // Migrate legacy v2 records that only stored `code`
  let variants: Record<string, string> = {};
  if (obj.variants && typeof obj.variants === "object") {
    for (const [k, v] of Object.entries(obj.variants as Record<string, unknown>)) {
      if (typeof v === "string" && v.trim()) variants[k] = v;
    }
  }
  if (Object.keys(variants).length === 0 && typeof obj.code === "string" && obj.code.trim()) {
    variants = { primary: obj.code };
  }
  if (Object.keys(variants).length === 0) return null;

  const activeVariant =
    typeof obj.activeVariant === "string" && variants[obj.activeVariant]
      ? obj.activeVariant
      : variants.primary
        ? "primary"
        : Object.keys(variants)[0];

  const rawControls = (obj.controls && typeof obj.controls === "object"
    ? obj.controls
    : {}) as Partial<WorkspaceControlState>;

  const controls: WorkspaceControlState = {
    openuiByVariant:
      rawControls.openuiByVariant && typeof rawControls.openuiByVariant === "object"
        ? rawControls.openuiByVariant
        : {},
    stepFlows:
      rawControls.stepFlows && typeof rawControls.stepFlows === "object"
        ? rawControls.stepFlows
        : {},
    quizzes:
      rawControls.quizzes && typeof rawControls.quizzes === "object"
        ? rawControls.quizzes
        : {},
    compareMeters:
      rawControls.compareMeters && typeof rawControls.compareMeters === "object"
        ? rawControls.compareMeters
        : {},
  };

  const createdAt = typeof obj.createdAt === "string" ? obj.createdAt : new Date().toISOString();
  const updatedAt = typeof obj.updatedAt === "string" ? obj.updatedAt : createdAt;

  return {
    id,
    name,
    input,
    createdAt,
    updatedAt,
    video,
    alternatives: Array.isArray(obj.alternatives) ? (obj.alternatives as SearchVideoHit[]) : [],
    sourceMeta:
      obj.sourceMeta && typeof obj.sourceMeta === "object"
        ? (obj.sourceMeta as SourceEvidenceMeta)
        : null,
    activeVariant,
    variants,
    controls,
    receipts: Array.isArray(obj.receipts) ? (obj.receipts as MonidReceipt[]) : [],
    totalCostUsd: typeof obj.totalCostUsd === "number" ? obj.totalCostUsd : 0,
    model: typeof obj.model === "string" ? obj.model : "",
    isPrebuilt: Boolean(obj.isPrebuilt),
    prebuiltId: typeof obj.prebuiltId === "string" ? obj.prebuiltId : undefined,
  };
}

export function createWorkspaceId(): string {
  return `ws-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function readWorkspacesFromStorage(storage: StorageLike | null): SavedWorkspace[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(STORAGE_KEY) ?? storage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const normalized: SavedWorkspace[] = [];
    for (const item of parsed) {
      const ws = normalizeSavedWorkspace(item);
      if (ws) normalized.push(ws);
    }
    return normalized;
  } catch {
    return [];
  }
}

export function writeWorkspacesToStorage(
  storage: StorageLike | null,
  workspaces: SavedWorkspace[],
): SavedWorkspace[] {
  const trimmed = workspaces.slice(0, MAX_SAVED_WORKSPACES);
  if (!storage) return trimmed;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore quota errors
  }
  return trimmed;
}

export function upsertWorkspaceInList(
  prev: SavedWorkspace[],
  ws: SavedWorkspace,
): SavedWorkspace[] {
  const updated: SavedWorkspace = {
    ...ws,
    updatedAt: new Date().toISOString(),
  };
  return [updated, ...prev.filter((item) => item.id !== ws.id)].slice(0, MAX_SAVED_WORKSPACES);
}

export function renameWorkspaceInList(
  prev: SavedWorkspace[],
  id: string,
  newName: string,
): SavedWorkspace[] {
  const clean = newName.trim();
  if (!clean) return prev;
  return prev.map((item) =>
    item.id === id ? { ...item, name: clean, updatedAt: new Date().toISOString() } : item,
  );
}

export function duplicateWorkspaceInList(
  prev: SavedWorkspace[],
  source: SavedWorkspace,
  versionName: string,
): { list: SavedWorkspace[]; copy: SavedWorkspace } {
  const now = new Date().toISOString();
  const copy: SavedWorkspace = {
    ...structuredClone(source),
    id: createWorkspaceId(),
    name: versionName.trim() || `${source.name} (Copy)`,
    createdAt: now,
    updatedAt: now,
    isPrebuilt: false,
  };
  return {
    list: [copy, ...prev].slice(0, MAX_SAVED_WORKSPACES),
    copy,
  };
}

export function deleteWorkspaceFromList(prev: SavedWorkspace[], id: string): SavedWorkspace[] {
  return prev.filter((item) => item.id !== id);
}

const EMPTY_WORKSPACES: SavedWorkspace[] = [];
let cachedRawWorkspaces: string | null = null;
let cachedParsedWorkspaces: SavedWorkspace[] = EMPTY_WORKSPACES;
const workspaceListeners = new Set<() => void>();

export function subscribeWorkspaces(cb: () => void) {
  workspaceListeners.add(cb);
  return () => workspaceListeners.delete(cb);
}

function emitWorkspacesChange() {
  workspaceListeners.forEach((fn) => fn());
}

export function getWorkspacesSnapshot(): SavedWorkspace[] {
  if (typeof window === "undefined") return EMPTY_WORKSPACES;
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ?? window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (raw === cachedRawWorkspaces) return cachedParsedWorkspaces;
    cachedRawWorkspaces = raw;
    if (!raw) {
      cachedParsedWorkspaces = EMPTY_WORKSPACES;
      return cachedParsedWorkspaces;
    }
    cachedParsedWorkspaces = readWorkspacesFromStorage(window.localStorage);
    return cachedParsedWorkspaces;
  } catch {
    return EMPTY_WORKSPACES;
  }
}

export function getServerWorkspacesSnapshot(): SavedWorkspace[] {
  return EMPTY_WORKSPACES;
}

export function saveWorkspacesBrowser(next: SavedWorkspace[]): SavedWorkspace[] {
  const trimmed = next.slice(0, MAX_SAVED_WORKSPACES);
  if (typeof window !== "undefined") {
    try {
      const serialized = JSON.stringify(trimmed);
      window.localStorage.setItem(STORAGE_KEY, serialized);
      cachedRawWorkspaces = serialized;
      cachedParsedWorkspaces = trimmed;
      emitWorkspacesChange();
    } catch {
      // ignore storage quota errors
    }
  }
  return trimmed;
}
