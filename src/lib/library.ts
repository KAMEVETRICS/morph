import {
  CommentErrata,
  CompareMeter,
  FlipQuizCard,
  MonidSourceCard,
  SeekVideoAction,
  StepFlow,
  TimestampJump,
  WorkspaceBanner,
} from "@/components/morph-components";
import {
  library as baseLibrary,
  promptOptions as basePromptOptions,
} from "@openuidev/intelligent-ui-library";

/**
 * Extended OpenUI component library for Morph — Video-to-Workspace Studio.
 * Entry point for `openui generate src/lib/library.ts --spec --out src/generated/spec.json`.
 */
export const library = baseLibrary.extend({
  components: {
    add: [
      WorkspaceBanner,
      StepFlow,
      TimestampJump,
      CompareMeter,
      FlipQuizCard,
      CommentErrata,
      MonidSourceCard,
    ],
  },
  actions: {
    add: [SeekVideoAction],
  },
});

export const promptOptions = {
  ...basePromptOptions,
  additionalRules: [
    ...(basePromptOptions.additionalRules ?? []),
    "Always start root Col with WorkspaceBanner(mode, title, subtitle, channel, duration, sourceSummary) announcing the tailored mode (KITCHEN MODE, INTERACTIVE LAB, BUYER VERDICT, CLAIM CHECKER, WORKOUT COACH, STUDY STUDIO) and what evidence grounded the page.",
    "Maximize direct interactivity — zero walls of text! Combine reactive $variables, Slider, SegmentedControl, StepFlow (with stable id, inline seconds & durationSec timers), FlipQuizCard (with stable id), CompareMeter (with basis & evidence), Table, Chart, Code, Timer, Checkbox(lineThrough: true), and Flashcard.",
    "Include a StepFlow component with stable slug ids for any sequential procedure (recipes, setup guides, workouts, tutorials) so users can actively click Done & Next, trigger inline step timers, and jump straight to video moments.",
    "When captions exist, include 4–6 unique clickable TimestampJump components spanning the full video using exact integer seconds, without repeating the timestamp inside label. When captions are missing, omit TimestampJump.",
    "When comments exist, include 2–3 CommentErrata cards mined from REAL topComments handles/quotes. Only use category 'correction' or 'fix' when the viewer genuinely corrects a claim or step — never tag pure praise as 'correction'. When comments are missing, omit CommentErrata.",
    "For every CompareMeter, provide a concise basis explaining the score and set evidence to 'video', 'comments', 'reddit', or 'estimate'.",
    "When Reddit or external Monid tools were called, render MonidSourceCard components citing only real URLs returned by the tools.",
  ],
};
