# morph. — Video-to-Workspace Studio

**Built for Burn The Chat · OpenUI Buildathon (Track 2: Application + Best Use of Monid)**

Paste any YouTube or TikTok URL—or type any topic. **Monid** extracts the video metadata, timestamped transcript, top viewer comments (mining fixes, warnings, and errata), and live Reddit cross-checks. **OpenUI** streams a bespoke, directly manipulable web application tailored to that exact video instead of a wall of text.

## Highlights
- **Zero chat bubbles:** Every video morphs into the right working interface:
  - **Cooking / Recipe → `KITCHEN MODE`**: Reactive serving/weight sliders scaling ingredients live, guided `StepFlow` with inline timers, and real viewer fixes from comments.
  - **Coding / Tech Tutorial → `INTERACTIVE LAB`**: Tabbed views, `StepFlow`, copyable code blocks, monochrome architecture diagrams, instant `FlipQuizCard` checks, and comment-mined version gotchas.
  - **Product Review / Finance → `BUYER VERDICT` / `CLAIM CHECKER`**: Priority sliders, clickable `CompareMeter` gauges, comparison tables, and live Reddit owner cross-checks.
- **Interactive Video Stage & Scrubber:** Clickable chapter ticks under the YouTube embed, `J`/`K` keyboard stepping, and `TimestampJump` pills that seek the pinned player to the exact second.
- **Full Monid Orchestration & Transparency:**
  - Parallel `sft/free/youtube/*`, `sft/free/tiktok/*`, and `sft/free/reddit/*` ingestion ($0.0000/call on Monid's free tier) with 30-min TTL caching.
  - Expandable **Monid Receipts** with proportional latency bars, run IDs, and cost totals.
  - Built-in **Live Monid Discover Explorer** to search Monid's catalog and click **Run & Inject into Workspace** (protected by a $0.02/call cost cap).
- **Extended OpenUI Library:** Extends `@openuidev/intelligent-ui-library` with `WorkspaceBanner`, `StepFlow`, `TimestampJump`, `CompareMeter`, `FlipQuizCard`, `CommentErrata`, `MonidSourceCard`, and `@SeekVideo`.

## Quick Start

```bash
npm install
cp .env.example .env
# Add THESYS_API_KEY and MONID_API_KEY to .env
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).
