"use client";

import { useWorkspaceRuntime } from "@/components/workspace-context";
import { formatTimestamp, stripDuplicateTimestamp } from "@/lib/input-helpers";
import { computeRemainingSeconds, makeStableId } from "@/lib/workspace-store";
import { defineAction, defineComponent } from "@openuidev/react-lang";
import { useEffect, useMemo, useState } from "react";
import { z } from "zod";

function formatLikes(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

export const SeekVideoAction = defineAction({
  name: "SeekVideo",
  description: "Jump the pinned video player to a specific second timestamp and start playing.",
  params: z.object({
    seconds: z.number().describe("Timestamp in seconds to seek to."),
  }),
});

export const WorkspaceBanner = defineComponent({
  name: "WorkspaceBanner",
  description:
    "Editorial architectural top banner announcing the morphed workspace mode (e.g. 'KITCHEN MODE', 'INTERACTIVE LAB', 'CLAIM CHECKER', 'WORKOUT COACH', 'BUYER VERDICT'). Place once at the very top of root Col.",
  props: z.object({
    mode: z.string().describe("Short uppercase mode label, e.g. 'KITCHEN MODE' or 'INTERACTIVE LAB'."),
    title: z.string().describe("Crisp title of the interactive workspace."),
    subtitle: z.string().describe("One-line explanation of what the user can manipulate in this workspace."),
    channel: z.string().optional().describe("Creator or channel name."),
    duration: z.string().optional().describe("Video duration like '12:40'."),
    sourceSummary: z
      .string()
      .optional()
      .describe("Short grounding summary explaining what came from video, comments, Reddit, or AI estimates."),
  }),
  component: ({ props }) => {
    return (
      <div className="mc-banner">
        <div className="mc-banner-meta">
          <span className="mc-mode-tag">{props.mode}</span>
          {props.channel ? (
            <span className="mc-meta-text">
              {props.channel}
              {props.duration ? ` · ${props.duration}` : ""}
            </span>
          ) : null}
        </div>
        <h2 className="mc-banner-title">{props.title}</h2>
        <p className="mc-banner-sub">{props.subtitle}</p>
        {props.sourceSummary ? (
          <div className="mc-banner-source">{props.sourceSummary}</div>
        ) : null}
      </div>
    );
  },
});

function TimestampJumpView({
  seconds,
  label,
  note,
}: {
  seconds: number;
  label: string;
  note?: string;
}) {
  const { playback, seekTo } = useWorkspaceRuntime();
  const secs = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const cleanLabel = stripDuplicateTimestamp(label, secs);
  const formatted = formatTimestamp(secs);

  const isExternalTikTok = playback.isExternalOnly && playback.platform === "tiktok";
  const isCurrentChapter =
    !isExternalTikTok &&
    playback.activeChapterSec !== null &&
    Math.abs(playback.activeChapterSec - secs) <= 2;

  const stateLabel = isExternalTikTok
    ? "Open on TikTok"
    : isCurrentChapter
      ? playback.isPlaying
        ? "PLAYING"
        : "AT CHAPTER"
      : "SEEK";

  const handleClick = () => {
    if (isExternalTikTok && playback.externalUrl) {
      window.open(playback.externalUrl, "_blank", "noopener,noreferrer");
      return;
    }
    seekTo(secs);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`mc-ts-btn ${isCurrentChapter ? "is-active" : ""}`}
    >
      <span className="mc-ts-pill">▸ {formatted}</span>
      <span className="mc-ts-body">
        <span className="mc-ts-label">{cleanLabel}</span>
        {note ? <span className="mc-ts-note">{note}</span> : null}
      </span>
      <span className="mc-ts-state">{stateLabel}</span>
    </button>
  );
}

export const TimestampJump = defineComponent({
  name: "TimestampJump",
  description:
    "Clickable video timestamp jump button that seeks the pinned video player straight to the exact second. Only render when transcript captions exist. Never repeat the formatted timestamp inside label.",
  props: z.object({
    seconds: z.number().describe("Exact timestamp in seconds from the transcript."),
    label: z.string().describe("Short label of what happens at this moment (without repeating the timestamp)."),
    note: z.string().optional().describe("Optional brief detail or quote from this moment."),
  }),
  component: ({ props }) => (
    <TimestampJumpView seconds={props.seconds} label={props.label} note={props.note} />
  ),
});

interface StepItem {
  id?: string;
  title: string;
  detail: string;
  seconds?: number;
  durationSec?: number;
}

function StepFlowView({
  id,
  title,
  steps,
}: {
  id?: string;
  title: string;
  steps: StepItem[];
}) {
  const { controls, updateControls, playback, seekTo } = useWorkspaceRuntime();
  const safeSteps = useMemo(() => (Array.isArray(steps) ? steps : []), [steps]);

  const flowId = useMemo(
    () => (id?.trim() ? id.trim() : makeStableId("flow", title || "steps")),
    [id, title],
  );

  const stepIds = useMemo(
    () =>
      safeSteps.map((s, idx) =>
        s.id?.trim() ? s.id.trim() : makeStableId("step", `${flowId}:${s.title}:${idx}`, idx),
      ),
    [flowId, safeSteps],
  );

  const flowState = controls.stepFlows[flowId];
  const currentIdx = flowState?.currentIdx ?? 0;
  const completedIds = useMemo(() => flowState?.completedIds ?? [], [flowState?.completedIds]);
  const timers = useMemo(() => flowState?.timers ?? {}, [flowState?.timers]);

  const clampedIdx = Math.min(Math.max(0, currentIdx), Math.max(0, safeSteps.length - 1));
  const step = safeSteps[clampedIdx];
  const activeStepId = stepIds[clampedIdx];
  const stepDuration =
    step?.durationSec && step.durationSec > 0 ? Math.floor(step.durationSec) : null;

  // Tick wall clock whenever ANY step timer in this flow is actively running
  const hasAnyRunningTimer = Object.values(timers).some((t) => typeof t?.endAtMs === "number");
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!hasAnyRunningTimer) return;
    const intervalId = window.setInterval(() => {
      setNowMs(Date.now());
    }, 500);
    return () => window.clearInterval(intervalId);
  }, [hasAnyRunningTimer]);

  const updateFlowState = (
    updater: (cur: {
      currentIdx: number;
      completedIds: string[];
      timers: Record<string, { endAtMs: number | null; pausedRemainingSec: number | null }>;
    }) => {
      currentIdx: number;
      completedIds: string[];
      timers: Record<string, { endAtMs: number | null; pausedRemainingSec: number | null }>;
    },
  ) => {
    updateControls((prev) => {
      const existing = prev.stepFlows[flowId] ?? {
        currentIdx: 0,
        completedIds: [],
        timers: {},
      };
      return {
        ...prev,
        stepFlows: {
          ...prev.stepFlows,
          [flowId]: updater(existing),
        },
      };
    });
  };

  if (!step || !activeStepId) return null;

  const { remaining, running } = computeRemainingSeconds(timers[activeStepId], nowMs);
  const displayTimer = remaining !== null ? remaining : stepDuration;

  const completedSet = new Set(completedIds);
  const validCompletedCount = stepIds.filter((sid) => completedSet.has(sid)).length;
  const isDone = completedSet.has(activeStepId);
  const allDone = safeSteps.length > 0 && validCompletedCount >= safeSteps.length;
  const pct = safeSteps.length > 0 ? Math.round((validCompletedCount / safeSteps.length) * 100) : 0;

  const selectStep = (idx: number) => {
    updateFlowState((cur) => ({
      ...cur,
      currentIdx: Math.max(0, Math.min(idx, safeSteps.length - 1)),
    }));
  };

  const toggleDone = (advance: boolean) => {
    updateFlowState((cur) => {
      const exists = cur.completedIds.includes(activeStepId);
      const nextCompleted = exists
        ? advance
          ? cur.completedIds
          : cur.completedIds.filter((sid) => sid !== activeStepId)
        : [...cur.completedIds, activeStepId];
      const nextIdx =
        advance && clampedIdx < safeSteps.length - 1 ? clampedIdx + 1 : cur.currentIdx;
      return {
        ...cur,
        currentIdx: nextIdx,
        completedIds: nextCompleted,
      };
    });
  };

  const handleToggleTimer = () => {
    if (stepDuration === null) return;
    const now = Date.now();
    setNowMs(now);
    updateFlowState((cur) => {
      const curTimer = cur.timers[activeStepId];
      const state = computeRemainingSeconds(curTimer, now);
      if (state.running && state.remaining !== null) {
        return {
          ...cur,
          timers: {
            ...cur.timers,
            [activeStepId]: { endAtMs: null, pausedRemainingSec: state.remaining },
          },
        };
      }
      const startSeconds =
        state.remaining !== null && state.remaining > 0 ? state.remaining : stepDuration;
      return {
        ...cur,
        timers: {
          ...cur.timers,
          [activeStepId]: { endAtMs: now + startSeconds * 1000, pausedRemainingSec: null },
        },
      };
    });
  };

  const handleResetTimer = () => {
    updateFlowState((cur) => {
      const nextTimers = { ...cur.timers };
      delete nextTimers[activeStepId];
      return { ...cur, timers: nextTimers };
    });
  };

  const isExternalTikTok = playback.isExternalOnly && playback.platform === "tiktok";

  return (
    <div className="mc-stepflow" data-flow-id={flowId}>
      <div className="mc-stepflow-head">
        <div>
          <div className="mc-eyebrow">GUIDED STEPS</div>
          <div className="mc-stepflow-title">{title}</div>
        </div>
        <div className="mc-stepflow-counter">
          <span>
            {String(validCompletedCount).padStart(2, "0")} / {String(safeSteps.length).padStart(2, "0")} DONE
          </span>
          <span className="mc-pct">{pct}%</span>
        </div>
      </div>

      <div className="mc-progress-track">
        <div className="mc-progress-fill" style={{ width: `${pct}%` }} />
      </div>

      <div className="mc-step-rail" role="tablist" aria-label={title}>
        {safeSteps.map((s, idx) => {
          const sid = stepIds[idx];
          const done = completedSet.has(sid);
          const active = idx === clampedIdx;
          const stepTimerState = computeRemainingSeconds(timers[sid], nowMs);
          return (
            <button
              key={sid}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => selectStep(idx)}
              className={`mc-step-tab ${active ? "is-active" : ""} ${done ? "is-done" : ""}`}
            >
              <span className="mc-step-num">{done ? "✓" : String(idx + 1).padStart(2, "0")}</span>
              <span className="mc-step-tab-label">{s.title}</span>
              {stepTimerState.running && stepTimerState.remaining !== null ? (
                <span className="mc-step-live-timer">{formatTimestamp(stepTimerState.remaining)}</span>
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="mc-step-stage">
        <div className="mc-step-stage-top">
          <span className="mc-step-kicker">
            STEP {String(clampedIdx + 1).padStart(2, "0")} OF {String(safeSteps.length).padStart(2, "0")}
          </span>
          <div className="mc-step-inline-actions">
            {typeof step.seconds === "number" ? (
              <button
                type="button"
                className="mc-mini-btn"
                onClick={() => {
                  if (isExternalTikTok && playback.externalUrl) {
                    window.open(playback.externalUrl, "_blank", "noopener,noreferrer");
                  } else {
                    seekTo(step.seconds!);
                  }
                }}
              >
                {isExternalTikTok ? "Open on TikTok ↗" : `▸ Watch ${formatTimestamp(step.seconds)}`}
              </button>
            ) : null}
            {displayTimer !== null ? (
              <div className="mc-inline-timer">
                <span className="mc-timer-readout">
                  {displayTimer === 0 ? "0:00 · DONE" : formatTimestamp(displayTimer)}
                </span>
                <button type="button" className="mc-mini-btn" onClick={handleToggleTimer}>
                  {running ? "Pause" : remaining !== null && remaining > 0 ? "Resume" : "Start Timer"}
                </button>
                {remaining !== null ? (
                  <button type="button" className="mc-mini-btn" onClick={handleResetTimer}>
                    Reset
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>

        <h3 className="mc-step-heading">{step.title}</h3>
        <p className="mc-step-detail">{step.detail}</p>

        <div className="mc-step-footer">
          <button
            type="button"
            className="mc-btn-ghost"
            disabled={clampedIdx === 0}
            onClick={() => selectStep(clampedIdx - 1)}
          >
            ‹ Previous
          </button>

          <div className="mc-step-footer-right">
            <button type="button" className="mc-btn-ghost" onClick={() => toggleDone(false)}>
              {isDone ? "Undo check" : "Mark done"}
            </button>
            {clampedIdx < safeSteps.length - 1 ? (
              <button type="button" className="mc-btn-solid" onClick={() => toggleDone(true)}>
                {isDone ? "Next step ▸" : "Done & Next ▸"}
              </button>
            ) : (
              <button type="button" className="mc-btn-solid" onClick={() => toggleDone(false)}>
                {allDone ? "✓ Completed" : "Finish flow ✓"}
              </button>
            )}
          </div>
        </div>

        {allDone ? (
          <div className="mc-complete-bar">
            <span>All {safeSteps.length} steps completed.</span>
            <button
              type="button"
              className="mc-mini-btn"
              onClick={() => {
                updateFlowState(() => ({ currentIdx: 0, completedIds: [], timers: {} }));
              }}
            >
              Reset all
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export const StepFlow = defineComponent({
  name: "StepFlow",
  description:
    "Interactive guided step-by-step execution player with persisted progress, clickable step rail, optional inline countdown timer (durationSec), and optional video timestamp seek button (seconds). Give stable id strings so progress survives edits.",
  props: z.object({
    title: z.string().describe("Section heading, e.g. 'Dough Preparation Flow' or 'Setup Sequence'."),
    steps: z
      .array(
        z.object({
          id: z.string().optional().describe("Stable slug ID for this step."),
          title: z.string().describe("Short step title."),
          detail: z.string().describe("Clear actionable instruction for this step."),
          seconds: z.number().optional().describe("Exact video timestamp in seconds for this step."),
          durationSec: z.number().optional().describe("Optional timer duration in seconds (e.g. 600 for 10 min)."),
        }),
      )
      .describe("Ordered list of 3–8 actionable steps."),
    id: z.string().optional().describe("Stable slug ID for this StepFlow instance."),
  }),
  component: ({ props }) => <StepFlowView id={props.id} title={props.title} steps={props.steps} />,
});

const EVIDENCE_LABELS: Record<string, string> = {
  video: "FROM VIDEO",
  comments: "FROM COMMENTS",
  reddit: "VIDEO + REDDIT",
  estimate: "AI ESTIMATE",
};

function CompareMeterView({
  id,
  label,
  leftLabel,
  leftScore,
  rightLabel,
  rightScore,
  note,
  basis,
  evidence,
}: {
  id?: string;
  label: string;
  leftLabel: string;
  leftScore: number;
  rightLabel: string;
  rightScore: number;
  note?: string;
  basis?: string;
  evidence?: "video" | "comments" | "reddit" | "estimate";
}) {
  const { controls, updateControls } = useWorkspaceRuntime();
  const meterId = useMemo(
    () => (id?.trim() ? id.trim() : makeStableId("meter", `${label}:${leftLabel}:${rightLabel}`)),
    [id, label, leftLabel, rightLabel],
  );
  const focus = controls.compareMeters[meterId] ?? "both";

  const setFocus = (next: "both" | "left" | "right") => {
    updateControls((prev) => ({
      ...prev,
      compareMeters: { ...prev.compareMeters, [meterId]: next },
    }));
  };

  const l = Math.max(0, Math.min(100, Math.round(Number(leftScore) || 0)));
  const r = Math.max(0, Math.min(100, Math.round(Number(rightScore) || 0)));
  const total = Math.max(1, l + r);
  const lPct = Math.round((l / total) * 100);
  const rPct = 100 - lPct;
  const badgeText = EVIDENCE_LABELS[evidence ?? "estimate"] ?? "AI ESTIMATE";

  return (
    <div className="mc-compare" data-meter-id={meterId}>
      <div className="mc-compare-head">
        <span className="mc-compare-label">{label}</span>
        <div className="mc-compare-meta">
          <span className="mc-provenance-pill">{badgeText}</span>
          <span className="mc-compare-hint">Click side to focus</span>
        </div>
      </div>

      <div className="mc-compare-sides">
        <button
          type="button"
          className={`mc-compare-side ${focus === "right" ? "is-dim" : ""}`}
          onClick={() => setFocus(focus === "left" ? "both" : "left")}
        >
          <span className="mc-compare-name">{leftLabel}</span>
          <span className="mc-compare-score">{l}/100</span>
        </button>
        <button
          type="button"
          className={`mc-compare-side is-right ${focus === "left" ? "is-dim" : ""}`}
          onClick={() => setFocus(focus === "right" ? "both" : "right")}
        >
          <span className="mc-compare-name">{rightLabel}</span>
          <span className="mc-compare-score">{r}/100</span>
        </button>
      </div>

      <div className="mc-compare-bar">
        <div
          className={`mc-compare-seg is-left ${focus === "right" ? "is-dim" : ""}`}
          style={{ width: `${focus === "left" ? 100 : focus === "right" ? 0 : lPct}%` }}
        />
        <div
          className={`mc-compare-seg is-right ${focus === "left" ? "is-dim" : ""}`}
          style={{ width: `${focus === "right" ? 100 : focus === "left" ? 0 : rPct}%` }}
        />
      </div>

      {note ? <div className="mc-compare-note">{note}</div> : null}
      <div className="mc-compare-basis">
        Score basis: {basis || "Synthesized relative rating from ingested video & discussion data."}
      </div>
    </div>
  );
}

export const CompareMeter = defineComponent({
  name: "CompareMeter",
  description:
    "Interactive side-by-side comparison gauge (0–100 scores) with clickable side focus and explicit evidence explanation. Always explain how the scores were derived via basis and evidence.",
  props: z.object({
    label: z.string().describe("Criterion label, e.g. 'Long-Term Durability' or 'Hype vs Reality'."),
    leftLabel: z.string().describe("Left contender or pole."),
    leftScore: z.number().describe("Score from 0 to 100."),
    rightLabel: z.string().describe("Right contender or pole."),
    rightScore: z.number().describe("Score from 0 to 100."),
    note: z.string().optional().describe("Concise takeaway explaining the gap."),
    id: z.string().optional().describe("Stable slug ID."),
    basis: z
      .string()
      .optional()
      .describe("Explicit explanation of what the 0-100 score is based on."),
    evidence: z
      .enum(["video", "comments", "reddit", "estimate"])
      .optional()
      .describe("Primary provenance of this score."),
  }),
  component: ({ props }) => <CompareMeterView {...props} />,
});

function FlipQuizCardView({
  id,
  question,
  options,
  correctIndex,
  explanation,
}: {
  id?: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}) {
  const { controls, updateControls } = useWorkspaceRuntime();
  const quizId = useMemo(
    () => (id?.trim() ? id.trim() : makeStableId("quiz", question || "check")),
    [id, question],
  );
  const picked = controls.quizzes[quizId] ?? null;

  const setPicked = (next: number | null) => {
    updateControls((prev) => ({
      ...prev,
      quizzes: { ...prev.quizzes, [quizId]: next },
    }));
  };

  const safeOpts = Array.isArray(options) ? options : [];
  const isCorrect = picked !== null && picked === correctIndex;

  return (
    <div className="mc-quiz" data-quiz-id={quizId}>
      <div className="mc-quiz-head">
        <span className="mc-eyebrow">INTERACTIVE CHECK</span>
        {picked !== null ? (
          <button type="button" className="mc-mini-btn" onClick={() => setPicked(null)}>
            Retry
          </button>
        ) : null}
      </div>
      <div className="mc-quiz-q">{question}</div>
      <div className="mc-quiz-opts">
        {safeOpts.map((opt, idx) => {
          const chosen = picked === idx;
          const right = idx === correctIndex;
          let cls = "mc-quiz-opt";
          if (picked !== null) {
            if (right) cls += " is-correct";
            else if (chosen) cls += " is-wrong";
            else cls += " is-muted";
          }
          return (
            <button
              key={`${idx}-${opt}`}
              type="button"
              className={cls}
              onClick={() => setPicked(idx)}
            >
              <span className="mc-quiz-key">{String.fromCharCode(65 + idx)}</span>
              <span className="mc-quiz-text">{opt}</span>
              {picked !== null && right ? <span className="mc-quiz-mark">✓</span> : null}
              {picked !== null && chosen && !right ? <span className="mc-quiz-mark">✕</span> : null}
            </button>
          );
        })}
      </div>
      {picked !== null ? (
        <div className={`mc-quiz-exp ${isCorrect ? "is-correct" : "is-wrong"}`}>
          <strong>{isCorrect ? "Correct." : "Not quite."}</strong> {explanation}
        </div>
      ) : null}
    </div>
  );
}

export const FlipQuizCard = defineComponent({
  name: "FlipQuizCard",
  description:
    "Instant interactive multiple-choice quiz card with persisted selection, immediate correctness feedback, and explanation reveal. Provide a stable id so answers persist across view switches and reloads.",
  props: z.object({
    question: z.string().describe("Concise check-for-understanding question."),
    options: z.array(z.string()).describe("2–4 answer choices."),
    correctIndex: z.number().int().describe("Zero-based index of the correct option."),
    explanation: z.string().describe("Short explanation shown after the user picks an option."),
    id: z.string().optional().describe("Stable slug ID for this question."),
  }),
  component: ({ props }) => <FlipQuizCardView {...props} />,
});

export const CommentErrata = defineComponent({
  name: "CommentErrata",
  description:
    "Viewer-mined correction, warning, bug fix, tip, or informative note extracted from real YouTube/TikTok comments via Monid. Only use 'correction' or 'fix' when the viewer genuinely corrects a claim or step; never tag pure praise as 'correction'. Omit completely when comments are missing.",
  props: z.object({
    category: z
      .enum(["fix", "warning", "tip", "correction", "note"])
      .describe(
        "fix = step/bug fix, warning = pitfall/safety, tip = upgrade/substitution, correction = genuine factual errata, note = useful viewer context.",
      ),
    headline: z.string().describe("Concise actionable takeaway from the viewer comment."),
    quote: z.string().optional().describe("Short verbatim snippet from the real comment (omit if unavailable)."),
    author: z.string().describe("Real comment author handle from Monid output."),
    likes: z.number().optional().describe("Comment like count if available."),
  }),
  component: ({ props }) => {
    const labels: Record<string, { label: string; dot: string }> = {
      fix: { label: "VIEWER FIX", dot: "#0284c7" },
      warning: { label: "GOTCHA / WARNING", dot: "#dc2626" },
      correction: { label: "ERRATA", dot: "#d97706" },
      tip: { label: "COMMUNITY TIP", dot: "#059669" },
      note: { label: "VIEWER NOTE", dot: "#52525b" },
    };
    const meta = labels[props.category] ?? labels.note;
    const cleanQuote = typeof props.quote === "string" ? props.quote.trim() : "";

    return (
      <div className="mc-errata">
        <div className="mc-errata-top">
          <span className="mc-errata-tag">
            <span className="mc-dot" style={{ background: meta.dot }} />
            <span>{meta.label}</span>
          </span>
          <span className="mc-meta-text">
            FROM COMMENTS · @{props.author}
            {typeof props.likes === "number" && props.likes > 0
              ? ` · ▲ ${formatLikes(props.likes)}`
              : ""}
          </span>
        </div>
        <div className="mc-errata-headline">{props.headline}</div>
        {cleanQuote ? <div className="mc-errata-quote">“{cleanQuote}”</div> : null}
      </div>
    );
  },
});

export const MonidSourceCard = defineComponent({
  name: "MonidSourceCard",
  description:
    "Grounded evidence card showing a real Reddit thread, web source, or cross-check fetched live via Monid. Never invent URLs — only pass exact URLs returned by Monid tools.",
  props: z.object({
    source: z.enum(["reddit", "youtube", "tiktok", "web"]).describe("Origin platform fetched via Monid."),
    title: z.string().describe("Thread title, subreddit, or source headline."),
    takeaway: z.string().describe("What this external source confirms, disputes, or adds."),
    url: z.string().optional().describe("Exact URL returned by Monid, if present."),
  }),
  component: ({ props }) => {
    const tag = `${(props.source ?? "web").toUpperCase()} · MONID`;
    return (
      <div className="mc-source">
        <div className="mc-source-top">
          <span className="mc-source-tag">{tag}</span>
          {props.url && /^https?:\/\//.test(props.url) ? (
            <a href={props.url} target="_blank" rel="noreferrer" className="mc-source-link">
              Open source ↗
            </a>
          ) : null}
        </div>
        <div className="mc-source-title">{props.title}</div>
        <div className="mc-source-takeaway">{props.takeaway}</div>
      </div>
    );
  },
});
