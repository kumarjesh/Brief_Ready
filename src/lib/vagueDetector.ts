import type { VagueTermFlag } from "../types/brief.ts";

interface VagueTermRule {
  term: string;
  pattern: RegExp;
  unsettledDecision: string;
}

const VAGUE_TERM_RULES: VagueTermRule[] = [
  {
    term: "modern",
    pattern: /\bmodern\b/gi,
    unsettledDecision:
      "Does not define visual direction, typography, color system, or reference sites to benchmark against.",
  },
  {
    term: "simple",
    pattern: /\bsimple\b/gi,
    unsettledDecision:
      "Does not specify exact screen/page count, user roles, workflows, or which features are intentionally excluded.",
  },
  {
    term: "clean",
    pattern: /\bclean\b/gi,
    unsettledDecision:
      "Subjective aesthetic preference — needs concrete visual examples, density expectations, or a brand style guide.",
  },
  {
    term: "quickly",
    pattern: /\bquickly\b/gi,
    unsettledDecision:
      "No target launch date, milestone schedule, or confirmation of client review turnaround times.",
  },
  {
    term: "ASAP",
    pattern: /\basap\b/gi,
    unsettledDecision:
      "No calendar deadline, launch event constraint, or phased MVP release date.",
  },
  {
    term: "professional",
    pattern: /\bprofessional\b/gi,
    unsettledDecision:
      "Ambiguous design polish level — needs brand assets, tone guidelines, or 2–3 reference apps/sites.",
  },
  {
    term: "tight",
    pattern: /\btight\b/gi,
    unsettledDecision:
      "Signals a constrained budget or schedule without stating a numeric range, cap, or scope trade-off priority.",
  },
  {
    term: "better",
    pattern: /\bbetter\b/gi,
    unsettledDecision:
      "No baseline problem statement, target conversion metric, or specific UX friction points to fix.",
  },
  {
    term: "soon",
    pattern: /\bsoon\b/gi,
    unsettledDecision:
      "Unanchored timing — requires a specific delivery date or sprint window.",
  },
  {
    term: "user-friendly",
    pattern: /\buser[- ]friendly\b/gi,
    unsettledDecision:
      "Does not define target user personas, accessibility criteria, or usability test expectations.",
  },
  {
    term: "fast",
    pattern: /\bfast\b/gi,
    unsettledDecision:
      "Ambiguous between delivery speed and runtime performance (e.g., Core Web Vitals / load-time target).",
  },
  {
    term: "cheap",
    pattern: /\bcheap\b/gi,
    unsettledDecision:
      "Indicates cost sensitivity without stating a maximum budget or willingness to cut secondary features.",
  },
];

/**
 * Extracts a concise verbatim surrounding snippet (same sentence/clause)
 * so the left-pane source anchor can highlight it accurately without losing exact text.
 */
function extractVerbatimSnippet(rawText: string, start: number, end: number): string {
  const maxContextBefore = 28;
  const maxContextAfter = 28;

  let snippetStart = Math.max(0, start - maxContextBefore);
  let snippetEnd = Math.min(rawText.length, end + maxContextAfter);

  // Snap outward/inward to sentence boundaries or whitespace so snippet stays crisp
  if (snippetStart > 0) {
    const prevBoundary = rawText.lastIndexOf(".", start - 1);
    const prevNewline = rawText.lastIndexOf("\n", start - 1);
    const hardStop = Math.max(prevBoundary, prevNewline);
    if (hardStop >= snippetStart) {
      snippetStart = hardStop + 1;
    } else {
      const nextSpace = rawText.indexOf(" ", snippetStart);
      if (nextSpace !== -1 && nextSpace < start) {
        snippetStart = nextSpace + 1;
      }
    }
  }

  if (snippetEnd < rawText.length) {
    const nextDot = rawText.indexOf(".", end);
    const nextNewline = rawText.indexOf("\n", end);
    const candidates = [nextDot, nextNewline].filter((n) => n !== -1);
    const hardStop = candidates.length > 0 ? Math.min(...candidates) : -1;
    if (hardStop !== -1 && hardStop <= snippetEnd) {
      snippetEnd = hardStop;
    } else {
      const prevSpace = rawText.lastIndexOf(" ", snippetEnd);
      if (prevSpace > end) {
        snippetEnd = prevSpace;
      }
    }
  }

  return rawText.slice(snippetStart, snippetEnd).trim();
}

/**
 * Deterministically scans raw client text for subjective/ambiguous scope terms.
 */
export function detectVagueTerms(rawText: string): VagueTermFlag[] {
  if (!rawText || !rawText.trim()) return [];

  const flags: VagueTermFlag[] = [];
  const seenTerms = new Set<string>();

  for (const rule of VAGUE_TERM_RULES) {
    rule.pattern.lastIndex = 0;
    const match = rule.pattern.exec(rawText);
    if (match && !seenTerms.has(rule.term.toLowerCase())) {
      seenTerms.add(rule.term.toLowerCase());
      const start = match.index;
      const end = start + match[0].length;
      const exactQuote = extractVerbatimSnippet(rawText, start, end) || match[0];

      flags.push({
        term: match[0],
        exactQuote,
        unsettledDecision: rule.unsettledDecision,
      });
    }
  }

  return flags;
}
