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
    "Always start root Col with WorkspaceBanner(mode, title, subtitle, channel, duration) announcing the tailored mode (KITCHEN MODE, INTERACTIVE LAB, BUYER VERDICT, CLAIM CHECKER, WORKOUT COACH, STUDY STUDIO).",
    "Maximize direct interactivity — zero walls of text! Combine reactive $variables, Slider, SegmentedControl, StepFlow (with inline seconds & durationSec timers), FlipQuizCard, CompareMeter, Table, Chart, Code, Timer, Checkbox(lineThrough: true), and Flashcard.",
    "Include a StepFlow component for any sequential procedure (recipes, setup guides, workouts, tutorials) so users can actively click Done & Next, trigger inline step timers, and jump straight to video moments.",
    "Include 4–6 clickable TimestampJump components using exact integer seconds from the ingested transcript.",
    "Include 2–3 CommentErrata cards mined from REAL topComments authors/quotes returned by Monid. Never invent fake comment authors.",
    "When Reddit or external Monid tools were called, render CompareMeter and MonidSourceCard components citing only real URLs returned by the tools.",
  ],
};
