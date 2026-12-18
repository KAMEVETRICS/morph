# morph. Video to Workspace Studio

**Live App:** https://morph-lovat-three.vercel.app/  
**Built for:** Burn The Chat · OpenUI Buildathon (Track 2: Application + Best Use of Monid)

Paste any YouTube or TikTok URL or type any topic. **Monid** extracts the video metadata, timestamped transcript, top viewer comments (mining real fixes, warnings, and errata), and live Reddit cross-checks. **OpenUI** streams a bespoke, directly manipulable web application tailored to that exact video instead of a wall of text.

---

## Highlights
- **Zero chat bubbles:** Every video morphs into the right working interface:
  - **Cooking / Recipe -> `KITCHEN MODE`**: Reactive serving/weight sliders scaling ingredients live, guided `StepFlow` with inline timers, and real viewer fixes from comments.
  - **Coding / Tech Tutorial -> `INTERACTIVE LAB`**: Tabbed views, `StepFlow`, copyable code blocks, monochrome architecture diagrams, instant `FlipQuizCard` checks, and comment-mined version gotchas.
  - **Product Review / Finance -> `BUYER VERDICT` / `CLAIM CHECKER`**: Priority sliders, clickable `CompareMeter` gauges, comparison tables, and live Reddit owner cross-checks.
- **Interactive Video Stage & Scrubber:** Clickable chapter ticks under the YouTube embed, `J`/`K` keyboard stepping, and `TimestampJump` pills that seek the pinned player to the exact second.
- **Full Monid Orchestration & Transparency:**
  - Parallel `sft/free/youtube/*`, `sft/free/tiktok/*`, and `sft/free/reddit/*` ingestion ($0.0000/call on Monid's free tier) with 30-min TTL caching.
  - Expandable **Monid Receipts** with proportional latency bars, run IDs, and cost totals.
  - Built-in **Live Monid Discover Explorer** to search Monid's catalog and click **Run & Inject into Workspace** (protected by a $0.02/call cost cap).
- **Extended OpenUI Library:** Extends `@openuidev/intelligent-ui-library` with `WorkspaceBanner`, `StepFlow`, `TimestampJump`, `CompareMeter`, `FlipQuizCard`, `CommentErrata`, `MonidSourceCard`, and `@SeekVideo`.

---

## Verified Live Test Examples

Each example below was run end-to-end against live Monid endpoints and OpenUI Gateway (`google/gemini-4-hydrogen-free`) with zero console or rendering errors:

### 01 · Kitchen Mode: Neapolitan Pizza Dough
- **Prompt / Demo Card:** `How to make authentic Neapolitan pizza dough at home recipe`
- **Resolved Video (via Monid):** *How to make Neapolitan Pizza Dough* by Pieter Städler (`5:48 · 5.6M views` · `youtube.com/watch?v=HkXojFU_LrE`)
- **Live Monid Receipts (`4 calls · $0.0000`):**
  - `sft/free/youtube/search`: `5 videos found`
  - `sft/free/youtube/video`: video metadata & duration
  - `sft/free/youtube/transcript`: `96` timestamped transcript segments
  - `sft/free/youtube/comments`: `18` top viewer comments
- **Generated Interactive Workspace Verified:**
  - Reactive **Dough Calculator** sliders (`Number of Pizzas` / `Dough Balls` + `Hydration %` + flour/yeast toggles) live-scaling ingredient weights (dragging `4 -> 6 balls` scaled `Tipo 00 Flour` from `595 g -> 892 g` and total dough from `1,000 g -> 1,500 g` with zero extra LLM calls).
  - **Live Kitchen Timers** (`Kneading`, `Bulk Rest`, `Ball Proof`) counting down with Start/Pause/Reset.
  - **6 clickable `TimestampJump` pills** (`0:00`, `2:31`, `2:51`, `3:55`, `4:32`, `4:55`); clicking `2:51 · 10% Flour Buffer` synced the pinned YouTube embed to `start=171`.
  - **Real Viewer `CommentErrata` cards:** `@xxltonik · ▲ 398` (*"Don't drop yeast into plain salted water!"*) and `@samirshah8240 · ▲ 69` (*"Cold ferment option works great"*).

### 02 · Interactive Lab: Rust Ownership Explained
- **Prompt / Demo Card:** `Rust ownership and borrowing explained tutorial`
- **Resolved Video (via Monid):** *Understanding Ownership in Rust* by Let's Get Rusty (`25:30 · 378.7K views`)
- **Live Monid Receipts (`4 calls · $0.0000`):**
  - `sft/free/youtube/search` (`3 videos found`, Run ID `01MA33036GV81F39298NPVBJ0T`), `video`, `transcript` (`825` timestamped segments), `comments` (`18` viewer comments).
  - **Live Monid `DISCOVER` Tab Verified:** Searching Monid's catalog directly from the rail returned 6 live endpoints with prices and one-click `Run & Inject into Workspace` actions.
- **Generated Interactive Workspace Verified:**
  - **Guided `StepFlow`** (`Chapter 4: Ownership & Borrowing`, 5 steps): clicking `Done & Next` incremented completion `00 / 05 (0%) -> 01 / 05 (20%)`, checked Step 1, and advanced to `2. Stack vs. Heap`.
  - **Interactive Chapter Scrubber (`6 KEY CHAPTERS`):** Clicking `Next chapter (J)` synced the player to `0:40` and highlighted the active `TimestampJump` pill.
  - **2 `CompareMeter` gauges** (`Ownership vs. Garbage Collection: 95/100 vs 85/100`, `Safety vs. Manual C/C++: 95/100 vs 35/100`), copyable Rust `Code` blocks, **3 zero-latency `FlipQuizCard` checks** (clicking Option `B` revealed instant green `Correct.` + explanation), and **3 real `CommentErrata` insights** (`@enderger5308`, `@Haitaish`, `@teenspirit1`).

### 03 · Buyer Verdict + Reddit: Sony WH-1000XM5 vs Bose QC Ultra
- **Prompt / Demo Card:** `Sony WH-1000XM5 vs Bose QuietComfort Ultra review, cross-check long-term owner complaints on Reddit`
- **Monid Pipeline:** Runs parallel YouTube ingestion (`search`, `video`, `transcript`, `comments`) alongside live `sft/free/reddit/search` cross-checking to surface **Hype vs. Owner Reality** `CompareMeter` gauges and grounded `MonidSourceCard` links.

---

## Quick Start

```bash
git clone https://github.com/KAMEVETRICS/morph.git
cd morph
npm install
cp .env.example .env
# Add THESYS_API_KEY and MONID_API_KEY to .env
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), or try the deployed app directly at [https://morph-lovat-three.vercel.app/](https://morph-lovat-three.vercel.app/).
