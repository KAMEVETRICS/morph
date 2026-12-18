"use client";

import { defineAction, defineComponent } from "@openuidev/react-lang";
import { useEffect, useState } from "react";
import { z } from "zod";

function formatSec(total: number): string {
  const s = Math.max(0, Math.floor(total));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function formatLikes(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

function dispatchSeek(seconds: number) {
  if (typeof window !== "undefined") {
    const secs = Math.max(0, Math.floor(seconds));
    window.dispatchEvent(new CustomEvent("morph:seek", { detail: { seconds: secs } }));
  }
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
  const secs = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const [active, setActive] = useState(false);

  useEffect(() => {
    const onSeek = (ev: Event) => {
      const target = (ev as CustomEvent<{ seconds?: number }>).detail?.seconds;
      setActive(typeof target === "number" && Math.abs(target - secs) <= 2);
    };
    window.addEventListener("morph:seek", onSeek);
    return () => window.removeEventListener("morph:seek", onSeek);
  }, [secs]);

  return (
    <button
      type="button"
      onClick={() => dispatchSeek(secs)}
      className={`mc-ts-btn ${active ? "is-active" : ""}`}
    >
      <span className="mc-ts-pill">▸ {formatSec(secs)}</span>
      <span className="mc-ts-body">
        <span className="mc-ts-label">{label}</span>
        {note ? <span className="mc-ts-note">{note}</span> : null}
      </span>
      <span className="mc-ts-state">{active ? "PLAYING" : "SEEK"}</span>
    </button>
  );
}

export const TimestampJump = defineComponent({
  name: "TimestampJump",
  description:
    "Clickable video timestamp jump button that seeks the pinned video player straight to the exact second. Use for key steps, chapters, demonstrations, or claims from the transcript.",
  props: z.object({
    seconds: z.number().describe("Exact timestamp in seconds from the transcript."),
    label: z.string().describe("Short label of what happens at this moment."),
    note: z.string().optional().describe("Optional brief detail or quote from this moment."),
  }),
  component: ({ props }) => (
    <TimestampJumpView seconds={props.seconds} label={props.label} note={props.note} />
  ),
});

interface StepItem {
  title: string;
  detail: string;
  seconds?: number;
  durationSec?: number;
}

function StepFlowView({ title, steps }: { title: string; steps: StepItem[] }) {
  const safeSteps = Array.isArray(steps) && steps.length > 0 ? steps : [];
  const [currentIdx, setCurrentIdx] = useState(0);
  const [completed, setCompleted] = useState<number[]>([]);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [running, setRunning] = useState(false);

  const clampedIdx = Math.min(currentIdx, Math.max(0, safeSteps.length - 1));
  const step = safeSteps[clampedIdx];
  const stepDuration = step?.durationSec && step.durationSec > 0 ? Math.floor(step.durationSec) : null;

  useEffect(() => {
    if (!running || remaining === null || remaining <= 0) return;
    const id = window.setInterval(() => {
      setRemaining((prev) => {
        if (prev === null || prev <= 1) {
          setRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, remaining]);

  const selectStep = (idx: number) => {
    setCurrentIdx(idx);
    setRunning(false);
    setRemaining(null);
  };

  if (!step) return null;

  const isDone = completed.includes(clampedIdx);
  const allDone = safeSteps.length > 0 && completed.length >= safeSteps.length;
  const pct = safeSteps.length > 0 ? Math.round((completed.length / safeSteps.length) * 100) : 0;

  const toggleDone = (advance: boolean) => {
    setCompleted((prev) => {
      if (prev.includes(clampedIdx)) return advance ? prev : prev.filter((i) => i !== clampedIdx);
      return [...prev, clampedIdx];
    });
    if (advance && clampedIdx < safeSteps.length - 1) {
      selectStep(clampedIdx + 1);
    }
  };

  const displayTimer = remaining !== null ? remaining : stepDuration;

  return (
    <div className="mc-stepflow">
      <div className="mc-stepflow-head">
        <div>
          <div className="mc-eyebrow">GUIDED EXECUTION</div>
          <div className="mc-stepflow-title">{title}</div>
        </div>
        <div className="mc-stepflow-counter">
          <span>
            {String(completed.length).padStart(2, "0")} / {String(safeSteps.length).padStart(2, "0")} DONE
          </span>
          <span className="mc-pct">{pct}%</span>
        </div>
      </div>

      <div className="mc-progress-track">
        <div className="mc-progress-fill" style={{ width: `${pct}%` }} />
      </div>

      <div className="mc-step-rail" role="tablist" aria-label={title}>
        {safeSteps.map((s, idx) => {
          const done = completed.includes(idx);
          const active = idx === clampedIdx;
          return (
            <button
              key={`${idx}-${s.title}`}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => selectStep(idx)}
              className={`mc-step-tab ${active ? "is-active" : ""} ${done ? "is-done" : ""}`}
            >
              <span className="mc-step-num">{done ? "✓" : String(idx + 1).padStart(2, "0")}</span>
              <span className="mc-step-tab-label">{s.title}</span>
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
                onClick={() => dispatchSeek(step.seconds!)}
              >
                ▸ Watch {formatSec(step.seconds)}
              </button>
            ) : null}
            {displayTimer !== null ? (
              <div className="mc-inline-timer">
                <span className="mc-timer-readout">
                  {displayTimer === 0 ? "0:00 · DONE" : formatSec(displayTimer)}
                </span>
                <button
                  type="button"
                  className="mc-mini-btn"
                  onClick={() => {
                    if (remaining === null || remaining === 0) {
                      setRemaining(stepDuration);
                      setRunning(true);
                    } else {
                      setRunning((r) => !r);
                    }
                  }}
                >
                  {running ? "Pause" : remaining && remaining > 0 ? "Resume" : "Start Timer"}
                </button>
                {remaining !== null ? (
                  <button
                    type="button"
                    className="mc-mini-btn"
                    onClick={() => {
                      setRunning(false);
                      setRemaining(null);
                    }}
                  >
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
                setCompleted([]);
                selectStep(0);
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
    "Interactive guided step-by-step execution player with live progress bar, clickable step rail, optional inline countdown timer (durationSec), and optional video timestamp seek button (seconds). Ideal for recipes, coding setups, tutorials, and workouts.",
  props: z.object({
    title: z.string().describe("Section heading, e.g. 'Dough Preparation Flow' or 'Setup Sequence'."),
    steps: z
      .array(
        z.object({
          title: z.string().describe("Short step title."),
          detail: z.string().describe("Clear actionable instruction for this step."),
          seconds: z.number().optional().describe("Exact video timestamp in seconds for this step."),
          durationSec: z.number().optional().describe("Optional timer duration in seconds (e.g. 600 for 10 min)."),
        }),
      )
      .describe("Ordered list of 3–8 actionable steps."),
  }),
  component: ({ props }) => <StepFlowView title={props.title} steps={props.steps} />,
});

function CompareMeterView({
  label,
  leftLabel,
  leftScore,
  rightLabel,
  rightScore,
  note,
}: {
  label: string;
  leftLabel: string;
  leftScore: number;
  rightLabel: string;
  rightScore: number;
  note?: string;
}) {
  const [focus, setFocus] = useState<"both" | "left" | "right">("both");
  const l = Math.max(0, Math.min(100, Math.round(leftScore)));
  const r = Math.max(0, Math.min(100, Math.round(rightScore)));
  const total = Math.max(1, l + r);
  const lPct = Math.round((l / total) * 100);
  const rPct = 100 - lPct;

  return (
    <div className="mc-compare">
      <div className="mc-compare-head">
        <span className="mc-compare-label">{label}</span>
        <span className="mc-compare-hint">Click a side to inspect</span>
      </div>

      <div className="mc-compare-sides">
        <button
          type="button"
          className={`mc-compare-side ${focus === "right" ? "is-dim" : ""}`}
          onClick={() => setFocus((f) => (f === "left" ? "both" : "left"))}
        >
          <span className="mc-compare-name">{leftLabel}</span>
          <span className="mc-compare-score">{l}/100</span>
        </button>
        <button
          type="button"
          className={`mc-compare-side is-right ${focus === "left" ? "is-dim" : ""}`}
          onClick={() => setFocus((f) => (f === "right" ? "both" : "right"))}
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
    </div>
  );
}

export const CompareMeter = defineComponent({
  name: "CompareMeter",
  description:
    "Interactive dual-pole comparison gauge (0–100 scores) with clickable side focus. Great for comparing Hype vs. Owner Reality, Product A vs. Product B, or video claim vs. Reddit consensus.",
  props: z.object({
    label: z.string().describe("Criterion label, e.g. 'Long-Term Durability' or 'Hype vs Reality'."),
    leftLabel: z.string().describe("Left contender or pole."),
    leftScore: z.number().describe("Score from 0 to 100."),
    rightLabel: z.string().describe("Right contender or pole."),
    rightScore: z.number().describe("Score from 0 to 100."),
    note: z.string().optional().describe("Concise takeaway explaining the gap."),
  }),
  component: ({ props }) => <CompareMeterView {...props} />,
});

function FlipQuizCardView({
  question,
  options,
  correctIndex,
  explanation,
}: {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const safeOpts = Array.isArray(options) ? options : [];
  const isCorrect = picked !== null && picked === correctIndex;

  return (
    <div className="mc-quiz">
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
    "Instant zero-latency interactive multiple-choice quiz card with immediate correctness feedback and explanation reveal. Use in tutorials, labs, explainers, and study studios.",
  props: z.object({
    question: z.string().describe("Concise check-for-understanding question."),
    options: z.array(z.string()).describe("2–4 answer choices."),
    correctIndex: z.number().int().describe("Zero-based index of the correct option."),
    explanation: z.string().describe("Short explanation shown after the user picks an option."),
  }),
  component: ({ props }) => <FlipQuizCardView {...props} />,
});

export const CommentErrata = defineComponent({
  name: "CommentErrata",
  description:
    "Viewer-mined correction, warning, bug fix, or pro-tip extracted from real YouTube/TikTok comments via Monid. Always cite real handles from topComments — never invent authors.",
  props: z.object({
    category: z
      .enum(["fix", "warning", "tip", "correction"])
      .describe("fix = bug/step fix, warning = safety/pitfall, tip = popular upgrade, correction = factual errata."),
    headline: z.string().describe("Concise actionable takeaway from the viewer comment."),
    quote: z.string().describe("Short verbatim or near-verbatim snippet from the real comment."),
    author: z.string().describe("Real comment author handle from Monid output."),
    likes: z.number().optional().describe("Comment like count if available."),
  }),
  component: ({ props }) => {
    const labels: Record<string, { label: string; dot: string }> = {
      fix: { label: "VIEWER FIX", dot: "#0284c7" },
      warning: { label: "GOTCHA / WARNING", dot: "#dc2626" },
      correction: { label: "ERRATA", dot: "#d97706" },
      tip: { label: "COMMUNITY TIP", dot: "#059669" },
    };
    const meta = labels[props.category] ?? labels.tip;

    return (
      <div className="mc-errata">
        <div className="mc-errata-top">
          <span className="mc-errata-tag">
            <span className="mc-dot" style={{ background: meta.dot }} />
            <span>{meta.label}</span>
          </span>
          <span className="mc-meta-text">
            @{props.author}
            {typeof props.likes === "number" && props.likes > 0
              ? ` · ▲ ${formatLikes(props.likes)}`
              : ""}
          </span>
        </div>
        <div className="mc-errata-headline">{props.headline}</div>
        <div className="mc-errata-quote">“{props.quote}”</div>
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
