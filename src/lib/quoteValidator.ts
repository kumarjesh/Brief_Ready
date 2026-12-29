import type { ExtractedRequirement, VagueTermFlag } from "../types/brief.ts";

export const UNVERIFIED_QUOTE_LABEL = "Unverified quote — downgraded";

/**
 * Normalize whitespace and casing for reliable verbatim substring matching.
 */
export function normalizeForQuoteMatch(text: string): string {
  return text.replace(/\s+/g, " ").trim().toLowerCase();
}

/**
 * Checks whether `exactQuote` exists verbatim inside `rawInput`
 * (case-insensitive, normalized whitespace).
 */
export function isQuoteInSource(rawInput: string, exactQuote: string | null | undefined): boolean {
  if (!exactQuote || typeof exactQuote !== "string") return false;
  const normalizedQuote = normalizeForQuoteMatch(exactQuote);
  if (normalizedQuote.length === 0) return false;
  const normalizedSource = normalizeForQuoteMatch(rawInput);
  return normalizedSource.includes(normalizedQuote);
}

/**
 * Client-side (and server-safe) verbatim quote-locking validator.
 * - Any requirement labeled "Confirmed" whose exactQuote is missing or not found verbatim
 *   in rawInput is automatically downgraded to "Unclear" with a visible downgrade reason.
 * - Any "Unclear" requirement with a non-empty exactQuote not found in rawInput is flagged
 *   as unverified as well.
 */
export function validateRequirementQuotes(
  rawInput: string,
  requirements: ExtractedRequirement[]
): ExtractedRequirement[] {
  return requirements.map((req) => {
    if (req.status === "Missing") {
      return {
        ...req,
        exactQuote: null,
        quoteVerified: undefined,
        downgradedReason: undefined,
      };
    }

    const verified = isQuoteInSource(rawInput, req.exactQuote);

    if (req.status === "Confirmed" && !verified) {
      return {
        ...req,
        status: "Unclear",
        quoteVerified: false,
        downgradedReason: UNVERIFIED_QUOTE_LABEL,
      };
    }

    if (req.status === "Unclear" && req.exactQuote && !verified) {
      return {
        ...req,
        quoteVerified: false,
        downgradedReason: UNVERIFIED_QUOTE_LABEL,
      };
    }

    return {
      ...req,
      quoteVerified: verified,
      downgradedReason: verified ? undefined : req.downgradedReason,
    };
  });
}

/**
 * Filter/verify vague term quotes against raw input as a safety check.
 */
export function validateVagueQuotes(
  rawInput: string,
  vagueTerms: VagueTermFlag[]
): VagueTermFlag[] {
  return vagueTerms.filter((v) => isQuoteInSource(rawInput, v.exactQuote) || isQuoteInSource(rawInput, v.term));
}

/**
 * Locates character range [start, end) in the original rawInput string
 * corresponding to a quote using case-insensitive whitespace-normalized matching.
 */
export function findQuoteRangeInRaw(
  rawInput: string,
  quote: string | null | undefined
): { start: number; end: number } | null {
  if (!quote || !quote.trim()) return null;

  // Fast path: direct case-insensitive index search
  const lowerRaw = rawInput.toLowerCase();
  const lowerQuote = quote.trim().toLowerCase();
  const directIdx = lowerRaw.indexOf(lowerQuote);
  if (directIdx !== -1) {
    return { start: directIdx, end: directIdx + lowerQuote.length };
  }

  // Normalized whitespace path: build regex that matches original whitespace gaps
  const tokens = quote
    .trim()
    .split(/\s+/)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (tokens.length === 0) return null;

  const pattern = new RegExp(tokens.join("\\s+"), "i");
  const match = pattern.exec(rawInput);
  if (match) {
    return { start: match.index, end: match.index + match[0].length };
  }

  return null;
}
