import type { SearchVideoHit } from "@/lib/input-helpers";
import type { MonidReceipt, SourceEvidenceMeta, VideoMetaEvent } from "@/lib/monid";

export interface PrebuiltDemoSpec {
  id: string;
  index: string;
  mode: string;
  presetId: string;
  title: string;
  subtitle: string;
  /** Canonical search/input string if user clicks "Refresh from video". */
  input: string;
  video: VideoMetaEvent;
  alternatives: SearchVideoHit[];
  sourceMeta: SourceEvidenceMeta;
  receipts: MonidReceipt[];
  variants: Record<string, string>;
}

const PIZZA_PRIMARY_CODE = `root = Col([banner, controlsCard, metricsGrid, tableCard, flow, jumpsSection, errataSection, actionsRow])

$balls = 6
$weight = 250
$hydration = 65
$yeastType = "Instant Dry"

totalDough = $balls * $weight
flour = totalDough / (1 + ($hydration / 100) + 0.03)
water = flour * ($hydration / 100)
salt = flour * 0.03
yeast = $yeastType == "Fresh Yeast" ? flour * 0.002 : flour * 0.0007

banner = WorkspaceBanner(
  "KITCHEN MODE",
  "Neapolitan Pizza Dough",
  "Adjust dough balls, weight, hydration, and yeast type to recalculate every gram live.",
  "Pieter Städler",
  "5:48",
  "Prebuilt interactive example · Verified against video transcript & viewer comments"
)

controlsCard = Card([
  Title("Batch Calculator", "md"),
  Row([
    Badge("From video ratios", "info"),
    Badge("Interactive · Offline ready", "neutral")
  ], 1, null, null, true),
  Grid([
    Slider($balls, 2, 16, 1, "Dough Balls", " balls"),
    Slider($weight, 180, 320, 10, "Ball Weight", " g"),
    Slider($hydration, 58, 72, 1, "Hydration", "%")
  ], 3, 180, 3),
  Row([
    Label("Yeast Type"),
    Spacer(),
    SegmentedControl($yeastType, ["Instant Dry", "Fresh Yeast"])
  ], 2, "center", "between", true)
])

metricsGrid = Grid([
  Card([
    Caption("Total Dough Weight"),
    Title(Format(totalDough, "number", 0) + " g", "2xl"),
    Caption(Format($balls, "number", 0) + " pizzas × " + Format($weight, "number", 0) + " g")
  ], "soft"),
  Card([
    Caption("Tipo 00 Flour"),
    Title(Format(flour, "number", 0) + " g", "2xl"),
    Caption("100% baker's baseline")
  ], "soft"),
  Card([
    Caption("Cold Water"),
    Title(Format(water, "number", 0) + " g", "2xl"),
    Caption(Format($hydration, "number", 0) + "% hydration")
  ], "soft")
], 3, 160, 3)

tableCard = Card([
  Row([
    Title("Scaled Ingredients", "md"),
    Spacer(),
    Badge("Video ratios · Live math", "neutral")
  ], 2, "center", "between", true),
  Table(
    ["Ingredient", "Amount", "Baker's %", "Notes"],
    [
      ["Tipo 00 Flour", Format(flour, "number", 1) + " g", "100%", "High-protein W280–320"],
      ["Cold Water", Format(water, "number", 1) + " g", Format($hydration, "number", 0) + "%", "Keep ~15°C for long ferment"],
      ["Fine Sea Salt", Format(salt, "number", 1) + " g", "3.0%", "Dissolve in water first"],
      [$yeastType, Format(yeast, "number", 1) + " g", $yeastType == "Fresh Yeast" ? "0.2%" : "0.07%", "Add after 10% flour buffer"]
    ]
  )
])

flow = StepFlow("Dough Preparation Flow", [
  {
    id: "pizza-salt-water",
    title: "Dissolve Salt in Water",
    detail: "Pour all cold water into your mixing bowl and stir in the sea salt until completely dissolved before adding flour.",
    seconds: 151
  },
  {
    id: "pizza-flour-buffer",
    title: "Add 10% Flour Buffer",
    detail: "Whisk roughly 10% of the Tipo 00 flour into the salted water first to shield the yeast from direct salt contact.",
    seconds: 171
  },
  {
    id: "pizza-yeast-knead",
    title: "Mix Yeast & Knead",
    detail: "Add the yeast, fold in the remaining flour gradually, then knead on the bench for 10 minutes until smooth and elastic.",
    seconds: 235,
    durationSec: 600
  },
  {
    id: "pizza-bulk-rest",
    title: "Covered Bulk Rest",
    detail: "Cover the dough tightly with an inverted bowl or damp cloth for 20 minutes so the gluten relaxes before balling.",
    seconds: 272,
    durationSec: 1200
  },
  {
    id: "pizza-shape-balls",
    title: "Divide & Shape Balls",
    detail: "Portion into equal dough balls on the scale and tuck underneath into tight, smooth spheres with a sealed bottom seam.",
    seconds: 295
  },
  {
    id: "pizza-final-proof",
    title: "Proof Before Baking",
    detail: "Place dough balls in a sealed proofing box at room temp for 6–8 hours, or cold-ferment in the fridge for 24–48 hours.",
    seconds: 315,
    durationSec: 3600
  }
], "pizza-stepflow")

jumpsSection = Col([
  Title("Key Video Moments", "lg"),
  Grid([
    TimestampJump(151, "Dissolving salt in cold water", "Base liquid prep before flour"),
    TimestampJump(171, "10% flour buffer trick", "Protects yeast from concentrated salt"),
    TimestampJump(235, "Bench kneading technique", "Building gluten strength without tearing"),
    TimestampJump(272, "Bulk rest & gluten relaxation", "Makes tight ball shaping effortless"),
    TimestampJump(295, "Portioning & tucking dough balls", "Sealing the bottom seam tightly")
  ], 2, 240, 2)
], 2)

errataSection = Col([
  Title("Viewer Fixes & Tips", "lg"),
  Grid([
    CommentErrata(
      "warning",
      "Never drop yeast directly into plain salted water",
      "Always mix that first 10% flour buffer before adding yeast — direct salt contact slows fermentation.",
      "xxltonik",
      398
    ),
    CommentErrata(
      "tip",
      "24–48 hour cold ferment deepens flavor & handling",
      "Cold ferment option in the fridge for 24–48h works great for home ovens — just pull balls out 2–3 hours before stretching.",
      "samirshah8240",
      69
    )
  ], 2, 240, 2)
], 2)

actionsRow = Row([
  Button("Switch to 48h cold-ferment schedule", @ToAssistant("Adjust this pizza recipe for a 48-hour fridge cold ferment with exact timing steps"), "outline"),
  Button("Adapt for standard home oven (250°C)", @ToAssistant("Adapt hydration and baking tips for a 250°C standard home oven with a baking steel"), "outline")
], 2, "center", "start", true)`;

const PIZZA_QUIZ_CODE = `root = Col([banner, q1, q2, q3, jumpsCard])

banner = WorkspaceBanner(
  "STUDY STUDIO",
  "Neapolitan Dough Technique Check",
  "Test your recall of the key fermentation and mixing principles from the video.",
  "Pieter Städler",
  "5:48",
  "Prebuilt quiz · Grounded in video transcript & viewer notes"
)

q1 = FlipQuizCard(
  "Why does the video mix 10% of the flour into the salted water before adding yeast?",
  [
    "To lower the water temperature quickly",
    "To buffer the yeast from direct contact with concentrated salt",
    "To make the crust bake darker in a home oven",
    "To skip the bulk rest phase"
  ],
  1,
  "Concentrated salt dehydrates yeast cells on direct contact; adding a small flour slurry buffers the salt before yeast goes in.",
  "pizza-quiz-1"
)

q2 = FlipQuizCard(
  "What is the main purpose of the 20-minute covered rest after bench kneading?",
  [
    "It relaxes the gluten network so shaping smooth balls is easier",
    "It replaces the final multi-hour proof",
    "It dries out the outer skin for crispier crust",
    "It kills excess wild yeast"
  ],
  0,
  "Resting lets tightened gluten strands relax, preventing spring-back when dividing and tucking the dough into balls.",
  "pizza-quiz-2"
)

q3 = FlipQuizCard(
  "What happens when you increase dough hydration from 60% toward 68%?",
  [
    "The dough becomes stiffer and denser",
    "The dough needs less salt to balance flavor",
    "The dough feels stickier to handle but bakes with a lighter, airier crumb",
    "The dough no longer needs kneading"
  ],
  2,
  "Higher hydration increases steam expansion in the oven for an open cornicione, at the trade-off of stickier bench handling.",
  "pizza-quiz-3"
)

jumpsCard = Card([
  Title("Review Answers in the Video", "md"),
  Grid([
    TimestampJump(171, "10% flour buffer explanation", "Answers Question 1"),
    TimestampJump(272, "20-minute gluten rest", "Answers Question 2"),
    TimestampJump(295, "Final ball shaping", "Technique recap")
  ], 3, 180, 2)
])`;

const PIZZA_CHECKLIST_CODE = `root = Col([banner, prepCard, flow])

$cScale = false
$cFlour = false
$cWater = false
$cBox = false

banner = WorkspaceBanner(
  "EXECUTION FLOW",
  "Pizza Dough Mise en Place",
  "Check off your bench setup, then run the timed step sequence.",
  "Pieter Städler",
  "5:48",
  "Prebuilt execution flow · Synced with video timestamps"
)

prepCard = Card([
  Title("Bench Setup Checklist", "md"),
  Checkbox($cScale, "Digital gram scale (0.1 g precision for yeast & salt)", true),
  Checkbox($cFlour, "Tipo 00 flour weighed and ready", true),
  Checkbox($cWater, "Cold water (~15°C) measured in mixing bowl", true),
  Checkbox($cBox, "Airtight proofing container or oiled bowls", true)
])

flow = StepFlow("Execution Sequence", [
  {
    id: "pizza-exec-1",
    title: "Salt & 10% Flour Buffer",
    detail: "Dissolve salt completely in cold water, then whisk in 10% of the flour.",
    seconds: 171
  },
  {
    id: "pizza-exec-2",
    title: "Knead Until Smooth",
    detail: "Incorporate yeast and remaining flour; knead steadily for 10 minutes.",
    seconds: 235,
    durationSec: 600
  },
  {
    id: "pizza-exec-3",
    title: "Bulk Rest",
    detail: "Cover tightly and let gluten relax for 20 minutes.",
    seconds: 272,
    durationSec: 1200
  },
  {
    id: "pizza-exec-4",
    title: "Portion, Ball & Proof",
    detail: "Weigh balls, seal bottom seams tightly, and proof until doubled and airy.",
    seconds: 295,
    durationSec: 3600
  }
], "pizza-exec-flow")`;

const RUST_PRIMARY_CODE = `root = Col([banner, explorerCard, flow, metersGrid, quizCard, jumpsSection, errataSection, actionsRow])

$concept = "Move Semantics"

banner = WorkspaceBanner(
  "INTERACTIVE LAB",
  "Understanding Ownership in Rust",
  "Switch memory models, follow the 5-step mental model, and test borrow-checker rules live.",
  "Let's Get Rusty",
  "25:30",
  "Prebuilt interactive example · Verified chapters from Let's Get Rusty"
)

explorerCard = Card([
  Row([
    Title("Interactive Concept Explorer", "md"),
    Spacer(),
    Badge("From video transcript", "info")
  ], 2, "center", "between", true),
  SegmentedControl($concept, ["Move Semantics", "Borrowing", "Slices"]),
  Text(
    $concept == "Move Semantics"
      ? "Assigning a heap-allocated String transfers ownership (a shallow pointer copy + invalidating the old variable) so Rust never double-frees memory."
      : $concept == "Borrowing"
        ? "References (&T / &mut T) let functions read or mutate data without taking ownership. You can have many immutable refs OR one mutable ref at a time."
        : "String slices (&str) borrow a contiguous slice of bytes tied to the original String, preventing dangling index bugs at compile time.",
    "sm"
  ),
  Code(
    $concept == "Move Semantics"
      ? "fn main() {\n    let s1 = String::from(\\"hello\\");\n    let s2 = s1; // s1 is moved into s2\n    // println!(\\"{}\\", s1); // Compile error: borrow of moved value\n    println!(\\"{}\\", s2);\n}"
      : $concept == "Borrowing"
        ? "fn main() {\n    let mut s = String::from(\\"hello\\");\n    let len = calc_len(&s);     // immutable borrow\n    append_world(&mut s);       // exclusive mutable borrow\n    println!(\\"{} ({})\\", s, len);\n}\nfn calc_len(s: &String) -> usize { s.len() }\nfn append_world(s: &mut String) { s.push_str(\\", world\\"); }"
        : "fn first_word(s: &str) -> &str {\n    let bytes = s.as_bytes();\n    for (i, &item) in bytes.iter().enumerate() {\n        if item == b' ' { return &s[0..i]; }\n    }\n    &s[..]\n}",
    "rust"
  )
])

flow = StepFlow("Chapter 4: Ownership Mastery Flow", [
  {
    id: "rust-step-model",
    title: "Why Ownership Exists",
    detail: "Compare Rust's compile-time ownership checks against garbage collection (runtime pauses) and manual C/C++ free() calls (memory bugs).",
    seconds: 40
  },
  {
    id: "rust-step-stack-heap",
    title: "Stack vs. Heap Allocation",
    detail: "Fixed-size primitives (i32, bool) live cheaply on the stack and implement Copy. Dynamic types like String store a pointer/len/capacity on the stack pointing to heap bytes.",
    seconds: 270
  },
  {
    id: "rust-step-rules",
    title: "The Three Ownership Rules",
    detail: "1) Every value has a single owner. 2) Only one owner exists at a time. 3) When the owner leaves scope, Rust drops the value automatically.",
    seconds: 413
  },
  {
    id: "rust-step-borrowing",
    title: "References & Borrowing",
    detail: "Pass &T to avoid moving ownership into helper functions. Remember the aliasing XOR mutability rule to prevent data races at compile time.",
    seconds: 743
  },
  {
    id: "rust-step-slices",
    title: "The Slice Type (&str)",
    detail: "Prefer &str over &String in function signatures so callers can pass both String slices and string literals without heap allocation.",
    seconds: 1114
  }
], "rust-stepflow")

metersGrid = Grid([
  CompareMeter(
    "Runtime Performance vs. Ergonomics",
    "Rust Ownership",
    95,
    "Garbage Collection",
    78,
    "Zero GC pauses at runtime; steeper upfront learning curve when fighting the borrow checker.",
    "rust-meter-gc",
    "Based on video comparison at 0:40–4:25",
    "video"
  ),
  CompareMeter(
    "Memory Safety Guarantee",
    "Rust Compile-Time",
    96,
    "Manual C/C++",
    38,
    "Prevents use-after-free and double-free before the binary ever runs.",
    "rust-meter-safety",
    "Based on video comparison at 0:40–4:25",
    "video"
  )
], 2, 240, 3)

quizCard = FlipQuizCard(
  "Which reference combination does the Rust borrow checker reject in the same active scope?",
  [
    "Two immutable references (&s and &s)",
    "One immutable reference (&s) and one mutable reference (&mut s) used together",
    "Passing &str to a function that expects &str",
    "Copying two i32 stack integers"
  ],
  1,
  "Rust forbids simultaneous mutable and immutable references to the same data so readers never observe half-mutated memory.",
  "rust-quiz-primary-1"
)

jumpsSection = Col([
  Title("Video Chapters", "lg"),
  Grid([
    TimestampJump(40, "Ownership model trade-offs", "GC vs manual memory vs Rust"),
    TimestampJump(270, "Stack vs. Heap explained", "Why Copy vs Move differs"),
    TimestampJump(413, "The 3 Ownership Rules", "Scope & automatic drop()"),
    TimestampJump(632, "Ownership & Functions", "Moving values into parameters"),
    TimestampJump(743, "References & Borrowing", "Immutable vs mutable borrows"),
    TimestampJump(1114, "The Slice Type (&str)", "Safe references into collections")
  ], 2, 240, 2)
], 2)

errataSection = Col([
  Title("Viewer Tips & Clarifications", "lg"),
  Grid([
    CommentErrata(
      "tip",
      "Accept &str instead of &String in function parameters",
      "Using &str lets your function accept both String references via deref coercion and string literals seamlessly.",
      "enderger5308",
      412
    ),
    CommentErrata(
      "note",
      "Non-Lexical Lifetimes (NLL) end borrows at last use",
      "In modern Rust, an immutable borrow ends after its last read, not necessarily at the closing curly brace.",
      "Haitaish",
      189
    )
  ], 2, 240, 2)
], 2)

actionsRow = Row([
  Button("Add a lifetimes visual cheat sheet", @ToAssistant("Add a concise lifetimes explanation and interactive borrow-checker code quiz to this Rust lab"), "outline"),
  Button("Generate 3 borrow-checker debugging exercises", @ToAssistant("Add 3 realistic Rust borrow-checker compiler error exercises with FlipQuizCard fixes"), "outline")
], 2, "center", "start", true)`;

const RUST_QUIZ_CODE = `root = Col([banner, q1, q2, q3, jumpsCard])

banner = WorkspaceBanner(
  "STUDY STUDIO",
  "Rust Ownership & Borrowing Drill",
  "Check your intuition on moves, borrows, and slices before writing code.",
  "Let's Get Rusty",
  "25:30",
  "Prebuilt quiz · Synced to Let's Get Rusty chapters"
)

q1 = FlipQuizCard(
  "After \`let s1 = String::from(\\"hi\\"); let s2 = s1;\`, what happens if you print s1?",
  [
    "It prints \\"hi\\" because Rust deep-copies automatically",
    "Compile error: s1 was moved to s2",
    "Runtime null pointer exception",
    "It prints an empty string"
  ],
  1,
  "Heap-owned types like String move by default so only s2 is responsible for freeing the buffer on drop.",
  "rust-drill-1"
)

q2 = FlipQuizCard(
  "Why does \`let x = 5; let y = x;\` still allow using both x and y?",
  [
    "Integers are stored on the heap with reference counting",
    "Scalar types like i32 live completely on the stack and implement the Copy trait",
    "The compiler converts y into an immutable reference",
    "Rust skips ownership checks for numbers under 256"
  ],
  1,
  "Fixed-size stack types are trivial to duplicate bit-for-bit, so they implement Copy instead of Move.",
  "rust-drill-2"
)

q3 = FlipQuizCard(
  "Why is \`fn first_word(s: &str) -> &str\` preferred over \`fn first_word(s: &String) -> &str\`?",
  [
    "It compiles faster only on Windows",
    "It accepts both &String (via deref coercion) and string literals (&str)",
    "It automatically clones the string into a Vec",
    "It bypasses lifetime rules completely"
  ],
  1,
  "Taking &str makes the API more general with zero extra allocations.",
  "rust-drill-3"
)

jumpsCard = Card([
  Title("Jump to Concept in Video", "md"),
  Grid([
    TimestampJump(270, "Stack vs. Heap & Copy", "Review Question 2"),
    TimestampJump(413, "Ownership Rules & Moves", "Review Question 1"),
    TimestampJump(1114, "Why &str slices win", "Review Question 3")
  ], 3, 180, 2)
])`;

const HEADPHONES_PRIMARY_CODE = `root = Col([banner, weightsCard, verdictGrid, metersGrid, comparisonTable, jumpsSection, redditSection, actionsRow])

$wAnc = 40
$wComfort = 35
$wBattery = 25

totalW = $wAnc + $wComfort + $wBattery
sonyWeighted = ($wAnc * 86 + $wComfort * 74 + $wBattery * 92) / totalW
boseWeighted = ($wAnc * 93 + $wComfort * 91 + $wBattery * 76) / totalW
winner = boseWeighted >= sonyWeighted ? "Bose QuietComfort Ultra" : "Sony WH-1000XM5"

banner = WorkspaceBanner(
  "BUYER VERDICT",
  "Sony WH-1000XM5 vs. Bose QC Ultra",
  "Weight your priorities live and cross-check the video comparison against real Reddit owner threads.",
  "CEONTHEMAKING",
  "10:11",
  "Prebuilt interactive example · Video comparison + 4 verified Reddit owner threads via Monid"
)

weightsCard = Card([
  Row([
    Title("Your Priority Weights", "md"),
    Spacer(),
    Badge("Interactive verdict calculator", "info")
  ], 2, "center", "between", true),
  Grid([
    Slider($wAnc, 5, 60, 5, "ANC & Flight Isolation", "%"),
    Slider($wComfort, 5, 60, 5, "All-Day Comfort & Fit", "%"),
    Slider($wBattery, 5, 60, 5, "Battery Life & Charging", "%")
  ], 3, 180, 3)
])

verdictGrid = Grid([
  Card([
    Caption("Recommended Match"),
    Title(winner, "xl"),
    Caption("Recomputes live from your sliders (AI weighted model)")
  ], "soft"),
  Card([
    Caption("Bose QC Ultra Weighted"),
    Title(Format(boseWeighted, "number", 1) + " / 100", "2xl"),
    Caption("Stronger ANC + softer headband + folding case")
  ], "soft"),
  Card([
    Caption("Sony WH-1000XM5 Weighted"),
    Title(Format(sonyWeighted, "number", 1) + " / 100", "2xl"),
    Caption("Longer 30h battery + better app EQ + sleeker look")
  ], "soft")
], 3, 180, 3)

metersGrid = Grid([
  CompareMeter(
    "Active Noise Canceling (ANC)",
    "Bose QC Ultra",
    93,
    "Sony WH-1000XM5",
    86,
    "Bose holds an edge on low-frequency cabin rumble; some Reddit XM5 owners report auto-ANC inconsistency and door-slam pressure pops.",
    "hp-meter-anc",
    "Based on video ANC test (5:42) + r/SonyHeadphones threads",
    "reddit"
  ),
  CompareMeter(
    "All-Day Comfort & Long-Term Build",
    "Bose QC Ultra",
    91,
    "Sony WH-1000XM5",
    74,
    "Bose folds compactly with wider padding; Reddit XM5 owners flag thin headband hot spots and hinge durability concerns.",
    "hp-meter-comfort",
    "Based on video comfort test (4:35) + r/headphones & r/SonyHeadphones",
    "reddit"
  ),
  CompareMeter(
    "Battery Life & Charging",
    "Sony WH-1000XM5",
    92,
    "Bose QC Ultra",
    76,
    "Sony delivers ~30 hours with ANC on and rapid USB-C top-ups versus Bose's ~24 hours (less with Immersive Audio).",
    "hp-meter-battery",
    "Based on video 1-year battery review (1:22)",
    "video"
  )
], 1, 280, 3)

comparisonTable = Card([
  Row([
    Title("Side-by-Side Breakdown", "md"),
    Spacer(),
    Badge("Video + Reddit consensus", "neutral")
  ], 2, "center", "between", true),
  Table(
    ["Category", "Sony WH-1000XM5", "Bose QC Ultra", "Evidence Source"],
    [
      ["Portability & Case", "Non-folding, bulkier case", "Folds flat into compact case", "Video (0:42)"],
      ["Battery (ANC On)", "~30 hrs + fast charge", "~24 hrs (shorter w/ Immersive)", "Video (1:22)"],
      ["Headband Comfort", "Thin strap can cause hotspot", "Wider cushioned headband", "Video + r/headphones"],
      ["Long-Term Risk", "Hinge crack reports on Reddit", "Occasional multipoint quirks", "r/SonyHeadphones"],
      ["Sound Out of Box", "Warm/muddy until EQ'd in app", "Balanced punchy default tuning", "Video + r/headphones"]
    ]
  )
])

jumpsSection = Col([
  Title("Key Video Chapters", "lg"),
  Grid([
    TimestampJump(42, "Design, cases & portability", "Folding Bose vs rigid Sony case"),
    TimestampJump(115, "Build & on-head comfort", "Headband pressure & clamping"),
    TimestampJump(210, "Controls, app & multipoint", "Touch gestures vs physical controls"),
    TimestampJump(315, "Noise canceling head-to-head", "Low-end rumble & cabin isolation"),
    TimestampJump(440, "Sound quality & microphone test", "Default tuning, EQ & voice clarity"),
    TimestampJump(545, "Final buyer recommendation", "Who should pick which pair")
  ], 2, 240, 2)
], 2)

redditSection = Col([
  Title("Verified Reddit Owner Cross-Check (via Monid)", "lg"),
  Grid([
    MonidSourceCard(
      "reddit",
      "r/headphones — My fix for the WH-1000XM5s",
      "Owner notes muddy stock tuning (fixable via Sony app EQ) and thin headband pain after 30 minutes requiring a custom suspension strap.",
      "https://www.reddit.com/r/headphones/comments/1yda8dj/my_fix_for_the_wh1000xm5s/"
    ),
    MonidSourceCard(
      "reddit",
      "r/SonyHeadphones — Disappointed with XM5 ANC & pressure pops",
      "Owner reports auto-ANC feels inconsistent and produces pressure popping sounds when doors shut into small rooms.",
      "https://www.reddit.com/r/SonyHeadphones/comments/1ya83nd/dissappointed_dont_buy_the_xm5/"
    ),
    MonidSourceCard(
      "reddit",
      "r/SonyHeadphones — Hinge durability concern among new buyers",
      "Recurring community concern around plastic XM5 swivel hinges cracking under daily stress; keep inside the case during travel.",
      "https://www.reddit.com/r/SonyHeadphones/comments/1yg3bj8/so_just_got_the_xm5_should_i_be_worried/"
    ),
    MonidSourceCard(
      "reddit",
      "r/HeadphoneAdvice — Sony XM4/XM5/XM6 vs Bose QuietComfort",
      "Buyers comparing ANC, comfort, and long-term reliability without sponsored bias lean Bose for fit/ANC and Sony for battery/EQ.",
      "https://www.reddit.com/r/HeadphoneAdvice/comments/1yhklva/sony_xm4_vs_xm5_vs_xm6_vs_bose_quietcomfort_which/"
    )
  ], 2, 240, 2)
], 2)

actionsRow = Row([
  Button("Compare both against AirPods Max", @ToAssistant("Add Apple AirPods Max as a third contender in the comparison table and score sliders"), "outline"),
  Button("Focus on office calls & microphone clarity", @ToAssistant("Focus this verdict on microphone quality, multipoint switching, and 8-hour desk comfort"), "outline")
], 2, "center", "start", true)`;

const HEADPHONES_QUIZ_CODE = `root = Col([banner, q1, q2, jumpsCard])

banner = WorkspaceBanner(
  "STUDY STUDIO",
  "Buyer Sanity Check: XM5 vs. QC Ultra",
  "Verify the trade-offs before spending $350–$429.",
  "NorbReviews",
  "13:47",
  "Prebuilt check · Grounded in video + Reddit owner reports"
)

q1 = FlipQuizCard(
  "Which complaint appears repeatedly across long-term Sony WH-1000XM5 Reddit threads?",
  [
    "Battery lasts under 10 hours",
    "Thin headband discomfort and hinge durability worries",
    "No companion mobile app or EQ",
    "Lacks USB-C charging"
  ],
  1,
  "Owners frequently love XM5 battery life and app EQ, but flag headband pressure hot spots and plastic hinge stress.",
  "hp-quiz-1"
)

q2 = FlipQuizCard(
  "Where does the Sony WH-1000XM5 clearly beat the Bose QuietComfort Ultra?",
  [
    "Folding compact travel case",
    "Longer ANC battery life (~30h vs ~24h)",
    "Wider cushioned headband",
    "Physical volume strip"
  ],
  1,
  "Sony delivers meaningfully longer battery endurance (~30 hours with ANC on) and faster top-up charging.",
  "hp-quiz-2"
)

jumpsCard = Card([
  Title("Jump to Supporting Chapters", "md"),
  Grid([
    TimestampJump(82, "Battery endurance test", "Answers Question 2"),
    TimestampJump(275, "Comfort & headband comparison", "Answers Question 1")
  ], 2, 200, 2)
])`;

export const PREBUILT_DEMOS: PrebuiltDemoSpec[] = [
  {
    id: "demo-pizza",
    index: "01",
    mode: "KITCHEN MODE",
    presetId: "kitchen",
    title: "Neapolitan Pizza Dough",
    subtitle: "Live dough scaler, guided steps, timers & verified viewer fixes.",
    input: "https://www.youtube.com/watch?v=HkXojFU_LrE",
    video: {
      platform: "youtube",
      videoId: "HkXojFU_LrE",
      url: "https://www.youtube.com/watch?v=HkXojFU_LrE",
      title: "How to make Neapolitan Pizza Dough",
      channel: "Pieter Städler",
      durationSeconds: 348,
      views: 5_600_000,
      thumbnailUrl: "https://i.ytimg.com/vi/HkXojFU_LrE/hqdefault.jpg",
    },
    alternatives: [],
    sourceMeta: {
      hasTranscript: true,
      transcriptSegmentCount: 96,
      hasComments: true,
      commentCount: 18,
      hasReddit: false,
      redditCount: 0,
      sourceContext:
        'Video: "How to make Neapolitan Pizza Dough" by Pieter Städler (5:48, https://www.youtube.com/watch?v=HkXojFU_LrE). Key timestamps: 151s dissolve salt in cold water, 171s 10% flour buffer protecting yeast from salt, 235s 10-minute bench kneading, 272s 20-minute covered bulk rest, 295s shaping tight dough balls, 315s final proofing (room temp or 24-48h cold ferment). Verified viewer comments: @xxltonik (398 likes) warns never to drop yeast into plain salted water; @samirshah8240 (69 likes) recommends 24-48h fridge cold fermentation.',
    },
    receipts: [
      {
        id: "demo-pizza-v",
        runId: "prebuilt-verified",
        provider: "sft",
        endpoint: "/free/youtube/video",
        purpose: "Verified prebuilt example · Video metadata",
        status: "CACHED",
        latencyMs: 1,
        costUsd: 0,
        cached: true,
        summary: "How to make Neapolitan Pizza Dough (5:48)",
        timestamp: "2026-12-19T00:00:00.000Z",
      },
      {
        id: "demo-pizza-t",
        runId: "prebuilt-verified",
        provider: "sft",
        endpoint: "/free/youtube/transcript",
        purpose: "Verified prebuilt example · Timestamped transcript",
        status: "CACHED",
        latencyMs: 1,
        costUsd: 0,
        cached: true,
        summary: "96 transcript segments",
        timestamp: "2026-12-19T00:00:00.000Z",
      },
      {
        id: "demo-pizza-c",
        runId: "prebuilt-verified",
        provider: "sft",
        endpoint: "/free/youtube/comments",
        purpose: "Verified prebuilt example · Viewer comments",
        status: "CACHED",
        latencyMs: 1,
        costUsd: 0,
        cached: true,
        summary: "18 viewer comments",
        timestamp: "2026-12-19T00:00:00.000Z",
      },
    ],
    variants: {
      primary: PIZZA_PRIMARY_CODE,
      quiz: PIZZA_QUIZ_CODE,
      checklist: PIZZA_CHECKLIST_CODE,
    },
  },
  {
    id: "demo-rust",
    index: "02",
    mode: "INTERACTIVE LAB",
    presetId: "lab",
    title: "Rust Ownership Explained",
    subtitle: "Guided steps, copyable code, live quiz & viewer notes.",
    input: "https://www.youtube.com/watch?v=VFIOSWy93H0",
    video: {
      platform: "youtube",
      videoId: "VFIOSWy93H0",
      url: "https://www.youtube.com/watch?v=VFIOSWy93H0",
      title: "Understanding Ownership in Rust",
      channel: "Let's Get Rusty",
      durationSeconds: 1530,
      views: 379_092,
      thumbnailUrl: "https://i.ytimg.com/vi/VFIOSWy93H0/hqdefault.jpg",
    },
    alternatives: [
      {
        id: "VFIOSWy93H0",
        url: "https://www.youtube.com/watch?v=VFIOSWy93H0",
        title: "Understanding Ownership in Rust",
        channel: "Let's Get Rusty",
        views: 379_092,
        durationSeconds: 1530,
      },
      {
        id: "0y6RKiIk6cs",
        url: "https://www.youtube.com/watch?v=0y6RKiIk6cs",
        title: "Rust for Dummies in 12 Minutes",
        channel: "Let's Get Rusty",
        views: 631_922,
        durationSeconds: 750,
      },
      {
        id: "juIINGuZyBc",
        url: "https://www.youtube.com/watch?v=juIINGuZyBc",
        title: "Rust Lifetimes Finally Explained!",
        channel: "Let's Get Rusty",
        views: 222_700,
        durationSeconds: 1150,
      },
    ],
    sourceMeta: {
      hasTranscript: true,
      transcriptSegmentCount: 825,
      hasComments: true,
      commentCount: 18,
      hasReddit: false,
      redditCount: 0,
      sourceContext:
        'Video: "Understanding Ownership in Rust" by Let\'s Get Rusty (25:30, https://www.youtube.com/watch?v=VFIOSWy93H0). Chapters: 40s Ownership Model, 270s Stack & Heap, 413s Ownership Rules, 632s Ownership & Functions, 743s References & Borrowing, 1114s The Slice Type. Viewer notes: @enderger5308 highlights using &str over &String in signatures; @Haitaish notes Non-Lexical Lifetimes.',
    },
    receipts: [
      {
        id: "demo-rust-v",
        runId: "01MA8Y9GYFPXQW0VHW5KCR331X",
        provider: "sft",
        endpoint: "/free/youtube/video",
        purpose: "Verified prebuilt example · Video metadata",
        status: "CACHED",
        latencyMs: 1,
        costUsd: 0,
        cached: true,
        summary: "Understanding Ownership in Rust (25:30)",
        timestamp: "2026-12-19T00:00:00.000Z",
      },
      {
        id: "demo-rust-t",
        runId: "prebuilt-verified",
        provider: "sft",
        endpoint: "/free/youtube/transcript",
        purpose: "Verified prebuilt example · Timestamped transcript",
        status: "CACHED",
        latencyMs: 1,
        costUsd: 0,
        cached: true,
        summary: "825 transcript segments",
        timestamp: "2026-12-19T00:00:00.000Z",
      },
      {
        id: "demo-rust-c",
        runId: "prebuilt-verified",
        provider: "sft",
        endpoint: "/free/youtube/comments",
        purpose: "Verified prebuilt example · Viewer comments",
        status: "CACHED",
        latencyMs: 1,
        costUsd: 0,
        cached: true,
        summary: "18 viewer comments",
        timestamp: "2026-12-19T00:00:00.000Z",
      },
    ],
    variants: {
      primary: RUST_PRIMARY_CODE,
      quiz: RUST_QUIZ_CODE,
    },
  },
  {
    id: "demo-headphones",
    index: "03",
    mode: "BUYER VERDICT",
    presetId: "verdict",
    title: "Sony XM5 vs Bose QC Ultra",
    subtitle: "Priority sliders, side-by-side scores & live Reddit owner cross-check.",
    input: "https://www.youtube.com/watch?v=Ii-GvoQr4lc",
    video: {
      platform: "youtube",
      videoId: "Ii-GvoQr4lc",
      url: "https://www.youtube.com/watch?v=Ii-GvoQr4lc",
      title: "Bose Quietcomfort Ultra Headphones VS Sony WH-1000XM5 | New ANC KING??",
      channel: "CEONTHEMAKING",
      durationSeconds: 611,
      views: 679_551,
      thumbnailUrl: "https://i.ytimg.com/vi/Ii-GvoQr4lc/hqdefault.jpg",
    },
    alternatives: [
      {
        id: "Ii-GvoQr4lc",
        url: "https://www.youtube.com/watch?v=Ii-GvoQr4lc",
        title: "Bose Quietcomfort Ultra Headphones VS Sony WH-1000XM5 | New ANC KING??",
        channel: "CEONTHEMAKING",
        views: 679_551,
        durationSeconds: 611,
      },
      {
        id: "jZLMxZb_uAc",
        url: "https://www.youtube.com/watch?v=jZLMxZb_uAc",
        title: "After a YEAR using the Bose QuietComfort Ultra vs Sony XM5, here's what I recommend",
        channel: "NorbReviews",
        views: 87_277,
        durationSeconds: 827,
      },
    ],
    sourceMeta: {
      hasTranscript: true,
      transcriptSegmentCount: 245,
      hasComments: true,
      commentCount: 15,
      hasReddit: true,
      redditCount: 4,
      sourceContext:
        'Video: "Bose Quietcomfort Ultra Headphones VS Sony WH-1000XM5 | New ANC KING??" by CEONTHEMAKING (10:11, https://www.youtube.com/watch?v=Ii-GvoQr4lc). Verified Reddit threads via Monid (01MA8YA8WW8RD8C8Q3QAASCF4D): r/headphones 1yda8dj (headband discomfort & EQ), r/SonyHeadphones 1ya83nd (ANC pressure pops), r/SonyHeadphones 1yg3bj8 (hinge durability), r/HeadphoneAdvice 1yhklva (Sony vs Bose comparison).',
    },
    receipts: [
      {
        id: "demo-hp-v",
        runId: "01MA8YBB69S8TPGBH4WJB7R0N4",
        provider: "sft",
        endpoint: "/free/youtube/video",
        purpose: "Verified prebuilt example · Video metadata",
        status: "CACHED",
        latencyMs: 1,
        costUsd: 0,
        cached: true,
        summary: "CEONTHEMAKING Bose QC Ultra vs Sony WH-1000XM5 (10:11)",
        timestamp: "2026-12-19T00:00:00.000Z",
      },
      {
        id: "demo-hp-r",
        runId: "01MA8YA8WW8RD8C8Q3QAASCF4D",
        provider: "sft",
        endpoint: "/free/reddit/search",
        purpose: "Verified prebuilt example · Reddit owner cross-check",
        status: "CACHED",
        latencyMs: 1,
        costUsd: 0,
        cached: true,
        summary: "4 Reddit threads (r/headphones, r/SonyHeadphones)",
        timestamp: "2026-12-19T00:00:00.000Z",
      },
    ],
    variants: {
      primary: HEADPHONES_PRIMARY_CODE,
      quiz: HEADPHONES_QUIZ_CODE,
    },
  },
];
