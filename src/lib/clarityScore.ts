import type {
  AnalysisResult,
  ClarityMetrics,
  ClarityVerdict,
} from "../types/brief.ts";

/**
 * Computes the deterministic Self-Auditing Clarity & Grounding Score:
 * - C = verified Confirmed items
 * - U = Unclear items (including downgraded)
 * - M = Missing items
 * - V = vagueTerms count
 * - totalWeight = C + U + M + (V * 0.5)
 * - score = totalWeight === 0 ? 0 : Math.round((C / totalWeight) * 100)
 */
export function calculateClarityScore(analysis: AnalysisResult): ClarityMetrics {
  const confirmed = analysis.requirements.filter(
    (r) => r.status === "Confirmed" && r.quoteVerified !== false
  ).length;
  const unclear = analysis.requirements.filter((r) => r.status === "Unclear").length;
  const downgraded = analysis.requirements.filter(
    (r) => Boolean(r.downgradedReason)
  ).length;
  const missing = analysis.requirements.filter((r) => r.status === "Missing").length;
  const vagueTerms = analysis.vagueTerms.length;

  const totalWeight = confirmed + unclear + missing + vagueTerms * 0.5;
  const score = totalWeight === 0 ? 0 : Math.round((confirmed / totalWeight) * 100);

  let verdict: ClarityVerdict;
  if (score >= 75) {
    verdict = "Safe to Quote";
  } else if (score >= 40) {
    verdict = "Clarify Before Quoting";
  } else {
    verdict = "High Scope Risk";
  }

  return {
    confirmed,
    unclear,
    downgraded,
    missing,
    vagueTerms,
    totalWeight,
    score,
    verdict,
  };
}
