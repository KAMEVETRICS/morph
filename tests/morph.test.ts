import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { createParser, type LibraryJSONSchema } from "@openuidev/lang-core";
import {
  condenseTranscript,
  countInteractiveControls,
  extractRedditKeywords,
  extractTikTokUrl,
  extractYouTubeId,
  parseChaptersFromCode,
  parseYouTubeInput,
  rankSearchHits,
  stripDuplicateTimestamp,
} from "../src/lib/input-helpers.ts";
import { PREBUILT_DEMOS } from "../src/lib/prebuilt-demos.ts";
import {
  computeRemainingSeconds,
  createEmptyControls,
  duplicateWorkspaceInList,
  makeStableId,
  normalizeSavedWorkspace,
  readWorkspacesFromStorage,
  renameWorkspaceInList,
  upsertWorkspaceInList,
  writeWorkspacesToStorage,
  type SavedWorkspace,
  type StorageLike,
} from "../src/lib/workspace-store.ts";

describe("Input classification & URL helpers", () => {
  it("treats plain 11-letter words as topics instead of YouTube IDs", () => {
    for (const word of [
      "photography",
      "programming",
      "Programming",
      "PROGRAMMING",
      "development",
      "electricity",
    ]) {
      assert.equal(extractYouTubeId(word), null, `Expected "${word}" to be classified as a topic`);
      assert.equal(parseYouTubeInput(word), null);
    }
  });

  it("extracts YouTube IDs from standard, short, mobile, shorts, and live URLs", () => {
    assert.deepEqual(parseYouTubeInput("https://www.youtube.com/watch?v=HkXojFU_LrE&t=42"), {
      id: "HkXojFU_LrE",
      fromBareId: false,
    });
    assert.deepEqual(parseYouTubeInput("https://youtu.be/VFIOSWy93H0?si=abc"), {
      id: "VFIOSWy93H0",
      fromBareId: false,
    });
    assert.deepEqual(parseYouTubeInput("https://m.youtube.com/shorts/jZLMxZb_uAc"), {
      id: "jZLMxZb_uAc",
      fromBareId: false,
    });
    assert.deepEqual(parseYouTubeInput("HkXojFU_LrE"), {
      id: "HkXojFU_LrE",
      fromBareId: true,
    });
  });

  it("supports vt.tiktok.com, vm.tiktok.com, standard TikTok URLs, and numeric IDs", () => {
    assert.equal(
      extractTikTokUrl("check this https://vt.tiktok.com/ZSNexample1/ out"),
      "https://vt.tiktok.com/ZSNexample1/",
    );
    assert.equal(
      extractTikTokUrl("https://vm.tiktok.com/ZM8xyz123/"),
      "https://vm.tiktok.com/ZM8xyz123/",
    );
    assert.equal(
      extractTikTokUrl("https://www.tiktok.com/@chef/video/7312345678901234567"),
      "https://www.tiktok.com/@chef/video/7312345678901234567",
    );
    assert.equal(extractTikTokUrl("7312345678901234567"), "7312345678901234567");
  });

  it("keeps both product model names in Reddit comparison queries", () => {
    const kw = extractRedditKeywords(
      "Sony WH-1000XM5 vs Bose QuietComfort Ultra review — cross-check long-term owner complaints on Reddit",
    );
    assert.match(kw, /sony/i);
    assert.match(kw, /wh-1000xm5/i);
    assert.match(kw, /bose/i);
    assert.match(kw, /quietcomfort/i);
    assert.match(kw, /ultra/i);
  });

  it("ranks topic search matches by relevance ahead of raw view count", () => {
    const hits = [
      {
        id: "aaaaaaaaaaa",
        url: "https://www.youtube.com/watch?v=aaaaaaaaaaa",
        title: "Top 10 Tech Gadgets You Must Buy in 2026",
        channel: "MegaTech",
        views: 12_000_000,
        durationSeconds: 720,
      },
      {
        id: "jZLMxZb_uAc",
        url: "https://www.youtube.com/watch?v=jZLMxZb_uAc",
        title: "After a YEAR using the Bose QuietComfort Ultra vs Sony XM5",
        channel: "NorbReviews",
        views: 87_277,
        durationSeconds: 827,
      },
    ];
    const ranked = rankSearchHits(hits, "Sony XM5 vs Bose QuietComfort Ultra review");
    assert.equal(ranked[0].id, "jZLMxZb_uAc");
  });
});

describe("Long-video transcript coverage", () => {
  it("preserves middle timestamps and key steps across a 30-minute video", () => {
    const segments = [];
    for (let sec = 0; sec < 1800; sec += 15) {
      const marker =
        sec === 1020
          ? "CRITICAL_MIDPOINT_STEP_AT_17_MIN calibrate tension screw clockwise."
          : `Explanation segment at minute ${Math.floor(sec / 60)} second ${sec % 60} with detailed walkthrough instructions and context for learners.`;
      segments.push({ start: sec, text: marker });
    }
    const condensed = condenseTranscript({ segments }, 8_000);
    assert.ok(condensed.length <= 8_000);
    assert.match(condensed, /\[0:00/, "Preserves opening window");
    assert.match(condensed, /CRITICAL_MIDPOINT_STEP_AT_17_MIN/, "Preserves key step at minute 17");
    assert.match(condensed, /2[5-9]:\d\d/, "Preserves closing window");
  });
});

describe("Chapter synchronization & duplicate timestamp stripping", () => {
  it("keeps player chapter count and toolbar chapter count strictly equal", () => {
    const sampleCode = `root = Col([j1, j2, j3, j4])
j1 = TimestampJump(101, "1:41 — Flour buffer trick")
j2 = TimestampJump(101, "Duplicate 1:41 reference")
j3 = TimestampJump(235, "Bench kneading")
j4 = TimestampJump(295, "[4:55] Shaping balls")`;

    const chapters = parseChaptersFromCode(sampleCode);
    const badges = countInteractiveControls(sampleCode, chapters);
    assert.equal(chapters.length, 3);
    assert.ok(badges.includes("3 chapters"));
    assert.equal(chapters[0].label, "Flour buffer trick");
    assert.equal(chapters[2].label, "Shaping balls");
    assert.equal(stripDuplicateTimestamp("1:41: Dissolve yeast", 101), "Dissolve yeast");
  });
});

describe("Archive persistence, timers, quiz answers, and versioning", () => {
  it("persists slider state, step completion, running timers, and quiz answers across reload", () => {
    const backing = new Map<string, string>();
    const storage: StorageLike = {
      getItem: (k) => backing.get(k) ?? null,
      setItem: (k, v) => {
        backing.set(k, v);
      },
    };

    const startMs = 1_700_000_000_000;
    const controls = createEmptyControls();
    controls.openuiByVariant.primary = { $balls: 9, $hydration: 68 };
    controls.stepFlows["pizza-stepflow"] = {
      currentIdx: 1,
      completedIds: ["pizza-salt-water"],
      timers: {
        "pizza-yeast-knead": { endAtMs: startMs + 600_000, pausedRemainingSec: null },
      },
    };
    controls.quizzes["pizza-quiz-1"] = 2;

    const pizza = PREBUILT_DEMOS[0];
    const ws: SavedWorkspace = {
      id: "ws-pizza-test",
      name: "Friday 9-Ball Pizza",
      input: pizza.input,
      createdAt: new Date(startMs).toISOString(),
      updatedAt: new Date(startMs).toISOString(),
      video: pizza.video,
      alternatives: [],
      sourceMeta: pizza.sourceMeta,
      activeVariant: "primary",
      variants: { ...pizza.variants },
      controls,
      receipts: pizza.receipts,
      totalCostUsd: 0,
      model: "google/gemini-4-hydrogen-free",
    };

    writeWorkspacesToStorage(storage, upsertWorkspaceInList([], ws));
    const reloaded = readWorkspacesFromStorage(storage);
    assert.equal(reloaded.length, 1);
    assert.equal(reloaded[0].controls.openuiByVariant.primary.$balls, 9);
    assert.deepEqual(reloaded[0].controls.stepFlows["pizza-stepflow"].completedIds, [
      "pizza-salt-water",
    ]);
    assert.equal(reloaded[0].controls.quizzes["pizza-quiz-1"], 2);

    // 45 seconds elapsed while away -> 555 seconds remaining
    const timerCheck = computeRemainingSeconds(
      reloaded[0].controls.stepFlows["pizza-stepflow"].timers["pizza-yeast-knead"],
      startMs + 45_000,
    );
    assert.equal(timerCheck.running, true);
    assert.equal(timerCheck.remaining, 555);

    // Rename & save a second version of the same video
    const renamed = renameWorkspaceInList(reloaded, "ws-pizza-test", "Saturday 9-Ball Pizza");
    assert.equal(renamed[0].name, "Saturday 9-Ball Pizza");
    const { list: versioned, copy } = duplicateWorkspaceInList(
      renamed,
      renamed[0],
      "Sunday Cold Ferment",
    );
    assert.equal(versioned.length, 2);
    assert.notEqual(copy.id, "ws-pizza-test");
    assert.equal(versioned[0].name, "Sunday Cold Ferment");
  });

  it("migrates legacy v2 archive records cleanly", () => {
    const legacy = normalizeSavedWorkspace({
      id: "HkXojFU_LrE",
      input: "Neapolitan Pizza",
      createdAt: "2026-12-18T00:00:00.000Z",
      video: PREBUILT_DEMOS[0].video,
      code: PREBUILT_DEMOS[0].variants.primary,
      receipts: [],
      totalCostUsd: 0,
      model: "google/gemini-4-hydrogen-free",
    });
    assert.ok(legacy);
    assert.equal(legacy.activeVariant, "primary");
    assert.ok(legacy.variants.primary.includes("WorkspaceBanner"));
    assert.equal(makeStableId("step", "Mix Water"), makeStableId("step", "Mix Water"));
  });
});

describe("Prebuilt interactive examples OpenUI Lang validation", () => {
  const specPath = path.resolve(process.cwd(), "src/generated/spec.json");
  const rawSpec = JSON.parse(fs.readFileSync(specPath, "utf8")) as {
    schema: LibraryJSONSchema;
  };
  const parser = createParser(rawSpec.schema);

  for (const demo of PREBUILT_DEMOS) {
    for (const [variantId, code] of Object.entries(demo.variants)) {
      it(`parses ${demo.id} (${variantId}) with zero OpenUI errors`, () => {
        const res = parser.parse(code);
        assert.ok(res.root, `Expected root element for ${demo.id}/${variantId}`);
        assert.deepEqual(
          res.meta.errors,
          [],
          `Unexpected OpenUI parse errors in ${demo.id}/${variantId}: ${JSON.stringify(res.meta.errors)}`,
        );

        // Derived calculations must NOT be declared as $-state variables so slider changes recompute live
        if (demo.id === "demo-pizza" && variantId === "primary") {
          const declKeys = Object.keys(res.stateDeclarations ?? {});
          assert.ok(declKeys.includes("$balls"), "Expected $balls state declaration");
          assert.ok(!declKeys.includes("$totalDough"), "totalDough must be a derived expression, not a $state var");
          assert.ok(!declKeys.includes("$flour"), "flour must be a derived expression, not a $state var");
        }
        if (demo.id === "demo-headphones" && variantId === "primary") {
          const declKeys = Object.keys(res.stateDeclarations ?? {});
          assert.ok(declKeys.includes("$wAnc"), "Expected $wAnc state declaration");
          assert.ok(!declKeys.includes("$sonyWeighted"), "sonyWeighted must be a derived expression");
          assert.ok(!declKeys.includes("$boseWeighted"), "boseWeighted must be a derived expression");
        }

        // Verify chapter counts agree
        const chapters = parseChaptersFromCode(code);
        const badges = countInteractiveControls(code, chapters);
        if (chapters.length > 0) {
          const expected = `${chapters.length} ${chapters.length === 1 ? "chapter" : "chapters"}`;
          assert.ok(badges.includes(expected), `Expected toolbar badge "${expected}"`);
        }
      });
    }
  }
});
