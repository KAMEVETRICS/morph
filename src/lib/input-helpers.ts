export interface SearchVideoHit {
  id: string;
  url: string;
  title: string;
  channel: string;
  views: number;
  durationSeconds: number;
  thumbnailUrl?: string;
}

export interface ChapterPoint {
  seconds: number;
  label: string;
}

export interface ParsedYouTubeMatch {
  id: string;
  /** True when parsed from a bare 11-character token rather than an explicit URL. */
  fromBareId: boolean;
}

export function formatTimestamp(seconds: number): string {
  if (!Number.isFinite(seconds)) return "0:00";
  const s = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

/**
 * Determine whether a bare 11-character token looks like a real YouTube ID
 * rather than an ordinary 11-letter English word (e.g. "photography", "programming").
 */
export function isLikelyBareYouTubeId(token: string): boolean {
  if (!/^[A-Za-z0-9_-]{11}$/.test(token)) return false;
  // Purely lowercase ("photography"), purely uppercase ("PROGRAMMING"),
  // or Title Case ("Photography") are ordinary words, never bare YouTube IDs.
  if (/^[a-z]{11}$/.test(token)) return false;
  if (/^[A-Z]{11}$/.test(token)) return false;
  if (/^[A-Z][a-z]{10}$/.test(token)) return false;
  // Contains digits, underscore, hyphen, or irregular mixed case (e.g. "HkXojFU_LrE", "dQw4w9WgXcQ").
  const hasNonAlpha = /[0-9_-]/.test(token);
  const hasInternalCaseMix = /[a-z][A-Z]/.test(token) || /[A-Z].*[A-Z]/.test(token.slice(1));
  return hasNonAlpha || hasInternalCaseMix;
}

export function parseYouTubeInput(input: string): ParsedYouTubeMatch | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Scan inside text for an explicit YouTube URL first.
  const urlMatch = trimmed.match(
    /https?:\/\/(?:www\.|m\.|music\.)?(?:youtube\.com\/[^\s]+|youtu\.be\/[^\s]+)/i,
  );
  if (urlMatch) {
    const cleanedUrl = urlMatch[0].replace(/[),.;!?]+$/, "");
    try {
      const url = new URL(cleanedUrl);
      const host = url.hostname.toLowerCase().replace(/^www\./, "");
      if (host === "youtu.be") {
        const id = url.pathname.slice(1).split("/")[0];
        if (id && /^[A-Za-z0-9_-]{11}$/.test(id)) {
          return { id, fromBareId: false };
        }
      }
      if (host === "youtube.com" || host === "m.youtube.com" || host === "music.youtube.com") {
        const v = url.searchParams.get("v");
        if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) {
          return { id: v, fromBareId: false };
        }
        const match = url.pathname.match(/^\/(?:shorts|embed|live|v)\/([A-Za-z0-9_-]{11})/);
        if (match) {
          return { id: match[1], fromBareId: false };
        }
      }
    } catch {
      // fall through
    }
  }

  // Only accept bare 11-char tokens when they look like real IDs, not plain words.
  if (isLikelyBareYouTubeId(trimmed)) {
    return { id: trimmed, fromBareId: true };
  }

  return null;
}

export function extractYouTubeId(input: string): string | null {
  return parseYouTubeInput(input)?.id ?? null;
}

export function extractTikTokUrl(input: string): string | null {
  const trimmed = input.trim();
  const match = trimmed.match(/https?:\/\/(?:www\.|vm\.|vt\.|m\.)?tiktok\.com\/[^\s]+/i);
  if (match) return match[0].replace(/[),.;!?]+$/, "");
  if (/^\d{15,25}$/.test(trimmed)) return trimmed;
  return null;
}

const REDDIT_STOP_WORDS = new Set([
  "how",
  "to",
  "make",
  "the",
  "a",
  "an",
  "at",
  "in",
  "on",
  "for",
  "with",
  "of",
  "and",
  "or",
  "vs",
  "versus",
  "review",
  "cross",
  "check",
  "crosscheck",
  "reddit",
  "long",
  "term",
  "long-term",
  "owner",
  "owners",
  "complaints",
  "complaint",
  "tutorial",
  "explained",
  "authentic",
  "home",
  "recipe",
  "video",
  "youtube",
  "tiktok",
  "best",
  "guide",
  "compare",
  "comparison",
  "worth",
  "buying",
  "buy",
  "should",
  "what",
  "does",
  "say",
  "about",
  "real",
  "thread",
  "threads",
]);

function tokenizeForSearch(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[—–|/\\()[\]{}"'?!.,:;]+/g, " ")
    .split(/\s+/)
    .map((w) => w.replace(/^-+|-+$/g, ""))
    .filter((w) => w.length >= 2 && !REDDIT_STOP_WORDS.has(w));
}

/**
 * Extract crisp Reddit search keywords while preserving multi-word product names
 * on BOTH sides of a comparison (e.g. "Sony WH-1000XM5 vs Bose QuietComfort Ultra").
 */
export function extractRedditKeywords(input: string, title?: string): string {
  const primaryText = input.split(/[—–|]/)[0]?.trim() || input;
  const vsMatch = primaryText.match(/(.+?)\s+(?:vs\.?|versus)\s+(.+)/i);

  if (vsMatch) {
    const leftTokens = Array.from(new Set(tokenizeForSearch(vsMatch[1]))).slice(0, 3);
    const rightTokens = Array.from(new Set(tokenizeForSearch(vsMatch[2]))).slice(0, 3);
    const combined = Array.from(new Set([...leftTokens, ...rightTokens]));
    if (combined.length > 0) {
      return combined.slice(0, 6).join(" ");
    }
  }

  const fromInput = Array.from(new Set(tokenizeForSearch(primaryText)));
  if (fromInput.length >= 2) {
    return fromInput.slice(0, 5).join(" ");
  }

  const fromBoth = Array.from(new Set([...fromInput, ...tokenizeForSearch(title ?? "")]));
  return fromBoth.slice(0, 5).join(" ");
}

/**
 * Rank YouTube search hits by relevance to the query FIRST, using view count only as a
 * gentle tie-breaker so high-view unrelated hits never override the best match.
 */
export function rankSearchHits(hits: SearchVideoHit[], query: string): SearchVideoHit[] {
  if (hits.length <= 1) return hits;

  const queryNorm = query.toLowerCase().trim();
  const queryTokens = Array.from(new Set(tokenizeForSearch(queryNorm)));
  const isComparison = /\b(vs\.?|versus)\b/i.test(queryNorm);

  const scored = hits.map((hit, originalIndex) => {
    const haystack = `${hit.title} ${hit.channel}`.toLowerCase();
    const titleLower = hit.title.toLowerCase();

    let tokenHits = 0;
    let titleHits = 0;
    for (const tok of queryTokens) {
      if (haystack.includes(tok)) tokenHits += 1;
      if (titleLower.includes(tok)) titleHits += 1;
    }

    const coverage = queryTokens.length > 0 ? tokenHits / queryTokens.length : 0.5;
    const titleCoverage = queryTokens.length > 0 ? titleHits / queryTokens.length : 0.5;

    let score = coverage * 55 + titleCoverage * 25;

    // Preserve YouTube's own relevance order gently
    score += Math.max(0, 12 - originalIndex * 2.5);

    // Bonus for explicit comparison videos when user asked for X vs Y
    if (isComparison && /\b(vs\.?|versus|compare|comparison)\b/i.test(titleLower)) {
      score += 14;
    }

    // Sweet-spot duration (1.5 min to 40 min) avoids 15-sec Shorts and 4-hour livestreams
    if (hit.durationSeconds > 0) {
      if (hit.durationSeconds >= 90 && hit.durationSeconds <= 2400) {
        score += 10;
      } else if (hit.durationSeconds < 60) {
        score -= 10;
      } else if (hit.durationSeconds > 3600) {
        score -= 6;
      }
    }

    // Gentle log-scaled view tie-breaker (max ~8 pts) so relevance always wins
    if (hit.views > 0) {
      score += Math.min(8, Math.log10(hit.views + 1));
    }

    return { hit, score };
  });

  return scored.sort((a, b) => b.score - a.score).map((entry) => entry.hit);
}

/**
 * Condense a timestamped transcript while preserving coverage across the ENTIRE
 * timeline (beginning, middle windows, and end) instead of dropping the middle of long videos.
 */
export function condenseTranscript(output: unknown, maxChars = 11_000): string {
  if (!output || typeof output !== "object") return "";
  const obj = output as {
    text?: string;
    segments?: Array<{ startMs?: number; start?: number; text?: string }>;
  };

  if (Array.isArray(obj.segments) && obj.segments.length > 0) {
    const chunks: Array<{ startSec: number; endSec: number; text: string }> = [];
    let bucketStart = -1;
    let bucketLast = 0;
    let bucketTexts: string[] = [];

    for (const seg of obj.segments) {
      const startSec =
        typeof seg.startMs === "number"
          ? seg.startMs / 1000
          : typeof seg.start === "number"
            ? seg.start
            : 0;
      const clean = (seg.text ?? "").replace(/\s+/g, " ").trim();
      if (!clean) continue;

      if (bucketStart < 0) bucketStart = startSec;
      if (startSec - bucketStart >= 20 && bucketTexts.length > 0) {
        chunks.push({
          startSec: bucketStart,
          endSec: Math.max(bucketStart, bucketLast),
          text: bucketTexts.join(" "),
        });
        bucketStart = startSec;
        bucketLast = startSec;
        bucketTexts = [clean];
      } else {
        bucketLast = startSec;
        bucketTexts.push(clean);
      }
    }
    if (bucketTexts.length > 0 && bucketStart >= 0) {
      chunks.push({
        startSec: bucketStart,
        endSec: Math.max(bucketStart, bucketLast),
        text: bucketTexts.join(" "),
      });
    }

    const formatLine = (c: { startSec: number; text: string }) =>
      `[${formatTimestamp(c.startSec)} | ${Math.floor(c.startSec)}s] ${c.text}`;

    const fullJoined = chunks.map(formatLine).join("\n");
    if (fullJoined.length <= maxChars) return fullJoined;

    // Evenly partition the full video timeline into time windows so middle sections are preserved!
    const minSec = chunks[0].startSec;
    const maxSec = Math.max(chunks[chunks.length - 1].endSec, chunks[chunks.length - 1].startSec + 1);
    const totalSpan = Math.max(1, maxSec - minSec);
    const windowCount = Math.min(chunks.length, Math.max(12, Math.min(24, Math.ceil(totalSpan / 90))));
    const windowSpan = totalSpan / windowCount;
    const budgetPerWindow = Math.max(220, Math.floor((maxChars - windowCount * 42) / windowCount));

    const lines: string[] = [];
    for (let w = 0; w < windowCount; w++) {
      const wStart = minSec + w * windowSpan;
      const wEnd = w === windowCount - 1 ? maxSec + 1 : minSec + (w + 1) * windowSpan;
      const inWindow = chunks.filter((c) => c.startSec >= wStart && c.startSec < wEnd);
      if (inWindow.length === 0) continue;

      const anchorSec = inWindow[0].startSec;
      const endSec = inWindow[inWindow.length - 1].endSec;
      const combinedText = inWindow.map((c) => c.text).join(" ");

      let excerpt = combinedText;
      if (excerpt.length > budgetPerWindow) {
        const sliced = excerpt.slice(0, budgetPerWindow);
        const lastBoundary = Math.max(sliced.lastIndexOf(". "), sliced.lastIndexOf(" "));
        excerpt = (lastBoundary > budgetPerWindow * 0.65 ? sliced.slice(0, lastBoundary) : sliced).trim();
        if (!/[.!?]$/.test(excerpt)) excerpt += "…";
      }

      const rangeTag =
        Math.floor(endSec) > Math.floor(anchorSec) + 5
          ? `${formatTimestamp(anchorSec)}-${formatTimestamp(endSec)} | ${Math.floor(anchorSec)}s`
          : `${formatTimestamp(anchorSec)} | ${Math.floor(anchorSec)}s`;

      lines.push(`[${rangeTag}] ${excerpt}`);
    }

    return lines.join("\n").slice(0, maxChars);
  }

  if (typeof obj.text === "string") {
    const clean = obj.text.replace(/\s+/g, " ").trim();
    if (clean.length <= maxChars) return clean;
    // Sample evenly across plain-text transcripts as well
    const slices = 10;
    const perSlice = Math.floor((maxChars - slices * 12) / slices);
    const step = clean.length / slices;
    const parts: string[] = [];
    for (let i = 0; i < slices; i++) {
      const start = Math.floor(i * step);
      parts.push(clean.slice(start, start + perSlice).trim());
    }
    return parts.join("\n...\n").slice(0, maxChars);
  }

  return "";
}

/**
 * Strip redundant leading timestamp text (e.g. "1:41 — ", "[01:41] ", "1:41:") from a jump label
 * so the timestamp pill is never duplicated beside the label.
 */
export function stripDuplicateTimestamp(label: string, seconds: number): string {
  const trimmed = label.trim();
  if (!trimmed) return `Moment at ${formatTimestamp(seconds)}`;
  const formatted = formatTimestamp(seconds);
  const escaped = formatted.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // Match leading [1:41], (1:41), 01:41, 1:41 with optional separator
  const exactLead = new RegExp(`^[\\[(]?0?${escaped}[\\])]?\\s*(?:[-–—:|·•]\\s*)?`, "i");
  const stripped = trimmed.replace(exactLead, "").trim();
  if (stripped.length > 0) return stripped;
  return trimmed;
}

/**
 * Extract one canonical, deduplicated, sorted list of chapters from OpenUI Lang.
 * Both the player scrubber and the workspace toolbar count use this single source of truth.
 */
export function parseChaptersFromCode(code: string): ChapterPoint[] {
  if (!code) return [];
  const seen = new Map<number, string>();
  const tsRegex = /TimestampJump\(\s*(\d+(?:\.\d+)?)\s*,\s*"([^"]+)"/g;
  let m: RegExpExecArray | null;
  while ((m = tsRegex.exec(code)) !== null) {
    const sec = Math.max(0, Math.floor(Number(m[1])));
    if (!seen.has(sec)) {
      seen.set(sec, stripDuplicateTimestamp(m[2], sec));
    }
  }

  // Fallback to StepFlow seconds if no TimestampJump statements exist yet
  if (seen.size === 0) {
    const stepRegex = /title:\s*"([^"]+)"[^}]*?seconds:\s*(\d+)/g;
    while ((m = stepRegex.exec(code)) !== null) {
      const sec = Math.max(0, Math.floor(Number(m[2])));
      if (!seen.has(sec)) {
        seen.set(sec, stripDuplicateTimestamp(m[1], sec));
      }
    }
  }

  return Array.from(seen.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([seconds, label]) => ({ seconds, label }));
}

export function countInteractiveControls(code: string, uniqueChapters?: ChapterPoint[]): string[] {
  if (!code) return [];
  const chapters = uniqueChapters ?? parseChaptersFromCode(code);
  const checks: Array<[string, string, RegExp]> = [
    ["slider", "sliders", /\bSlider\(/g],
    ["stepflow", "stepflows", /\bStepFlow\(/g],
    ["timer", "timers", /\bTimer\(/g],
    ["check", "checks", /\bCheckbox\(/g],
    ["quiz", "quizzes", /\bFlipQuizCard\(/g],
    ["meter", "meters", /\bCompareMeter\(/g],
    ["chart", "charts", /\bChart\(/g],
    ["note", "notes", /\bCommentErrata\(/g],
  ];
  const out: string[] = [];
  for (const [sing, plur, re] of checks) {
    const matches = code.match(re);
    if (matches && matches.length > 0) {
      out.push(`${matches.length} ${matches.length === 1 ? sing : plur}`);
    }
  }
  if (chapters.length > 0) {
    out.push(`${chapters.length} ${chapters.length === 1 ? "chapter" : "chapters"}`);
  }
  return out;
}

/** Strip leading/trailing markdown code fences incrementally or on final text. */
export function stripOpenUiFences(raw: string): string {
  return raw.replace(/^```(?:openui|openui-lang|text)?\s*\n?/i, "").replace(/\n?```\s*$/, "");
}
