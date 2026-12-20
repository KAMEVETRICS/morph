# morph. Video to Workspace Studio

**Live App:** https://morph-lovat-three.vercel.app/  
**Built for:** Burn The Chat · OpenUI Buildathon (Track 2: Application + Best Use of Monid)

Turn any YouTube or TikTok video (or any topic) into a working interactive workspace. **Monid** extracts video metadata, full-timeline timestamped transcripts, real viewer comments, and live Reddit cross-checks. **OpenUI** streams a bespoke, directly manipulable web application tailored to that video instead of a wall of text.

---

## Highlights

- **Instant Prebuilt Interactive Examples (Offline-Safe):** Open any of the 3 curated examples (`Neapolitan Pizza Dough`, `Rust Ownership Explained`, `Sony WH-1000XM5 vs. Bose QC Ultra`) with zero wait time, test the live dough-ball preview right on the launcher card, and click **Refresh from video** anytime to run a fresh live Monid + OpenUI build against that exact video.
- **Zero Chat Bubbles:** Every video morphs into the right working interface:
  - **Cooking / Recipe (`KITCHEN MODE`):** Reactive dough-ball, weight, and hydration sliders scaling ingredients live, guided steps with inline countdown timers, and viewer-mined tips and warnings.
  - **Coding / Tech Tutorial (`INTERACTIVE LAB`):** Interactive concept switcher, guided steps, copyable code blocks, instant multiple-choice quizzes, and viewer clarifications.
  - **Product Review / Comparison (`BUYER VERDICT`):** Priority weight sliders recomputing scores live, side-by-side comparison gauges with explicit evidence notes, comparison tables, and verified Reddit owner cross-checks.
- **Real Archive & Full State Persistence:** Every workspace saves its unique ID, custom version name, all generated views (`Workspace`, `Quiz & Drill`, `Guided Steps`, `Reddit Check`), reactive slider/input values, step progress, wall-clock running countdown timers, and quiz answers across view switches and page reloads. Name and save multiple versions of the same video.
- **Single-Mount Video Player & Chapter Sync:** Keeps one YouTube player mounted, seeks smoothly in-place without reloading the iframe, tracks real playback/paused state across chapter boundaries, supports `J`/`K` chapter stepping, and computes player ticks and toolbar counts from one canonical deduplicated chapter list.
- **Protected Delta Streaming & Undo:** Streams token deltas over SSE, preserves your previous working view if a refinement is cancelled or errors mid-stream, refines the active view with grounded source context, and exposes one-click **Undo edit**.
- **Full Monid Orchestration & Transparency:**
  - Parallel `sft/free/youtube/*`, `sft/free/tiktok/*` (including `vt.tiktok.com` and `vm.tiktok.com` short links), and `sft/free/reddit/*` ingestion ($0.0000/call on Monid's free tier) with 30-min TTL caching.
  - Relevance-first topic search ranking with a **Change video** alternative picker and full-timeline transcript windowing for long videos.
  - Expandable **Monid Receipts** with proportional latency bars, first-control vs. total timings, run IDs, and a built-in **Live Monid Discover Explorer** (`$0.02/call` cost cap).

---

## Verified Examples & Grounded Sources

### 01 · Kitchen Mode: Neapolitan Pizza Dough
- **Video:** *How to make Neapolitan Pizza Dough* by Pieter Städler (`5:48 · 5.6M views` · `youtube.com/watch?v=HkXojFU_LrE`)
- **Interactive Controls:** Reactive Dough Balls (`2–16`), Ball Weight (`180–320 g`), Hydration (`58–72%`), and Yeast Type (`Instant Dry` / `Fresh Yeast`) recalculating every gram live; 6-step guided sequence with wall-clock timers (`10:00`, `20:00`, `60:00`); 5 synced video chapters (`2:31`–`4:55`); verified viewer notes (`@xxltonik`, `@samirshah8240`); prebuilt `Quiz & Drill` and `Guided Steps` views.

### 02 · Interactive Lab: Rust Ownership Explained
- **Video:** *Understanding Ownership in Rust* by Let's Get Rusty (`25:30 · 379K views` · `youtube.com/watch?v=VFIOSWy93H0`)
- **Interactive Controls:** Concept switcher (`Move Semantics`, `Borrowing`, `Slices`) updating copyable Rust code live; 5-step Chapter 4 guided progression; side-by-side trade-off gauges with explicit video evidence; instant multiple-choice quizzes; 6 synced chapters (`0:40`–`18:34`); viewer tips (`@enderger5308`, `@Haitaish`).

### 03 · Buyer Verdict + Reddit: Sony WH-1000XM5 vs. Bose QC Ultra
- **Video:** *Bose Quietcomfort Ultra Headphones VS Sony WH-1000XM5 | New ANC KING??* by CEONTHEMAKING (`10:11 · 679.6K views` · `youtube.com/watch?v=Ii-GvoQr4lc`)
- **Verified Reddit Threads (via Monid `sft/free/reddit/search`):**
  - `r/headphones` (`1yda8dj`): headband discomfort & EQ fix
  - `r/SonyHeadphones` (`1ya83nd`): auto-ANC & pressure pops
  - `r/SonyHeadphones` (`1yg3bj8`): hinge durability concerns
  - `r/HeadphoneAdvice` (`1yhklva`): Sony XM5 vs. Bose QuietComfort owner comparisons
- **Interactive Controls:** Priority sliders (`ANC`, `Comfort`, `Battery`) dynamically recomputing the weighted recommendation, 3 evidence-tagged side-by-side comparison gauges, comparison table, 6 synced video chapters, and direct links to verified Reddit threads.

---

## Quick Start & Tests

```bash
git clone https://github.com/KAMEVETRICS/morph.git
cd morph
npm install
cp .env.example .env
# Add THESYS_API_KEY and MONID_API_KEY to .env
npm test
npm run typecheck
npm run lint
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), or try the deployed app directly at [https://morph-lovat-three.vercel.app/](https://morph-lovat-three.vercel.app/).
