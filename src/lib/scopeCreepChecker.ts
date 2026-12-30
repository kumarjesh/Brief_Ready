import type {
  CreepVerdict,
  ScopeBaseline,
  ScopeCheckResult,
} from "../types/brief.ts";

/**
 * Deterministic fallback scope-creep checker used only when live Gemini AI
 * is unavailable during Baseline v1 comparison.
 */
export function runLocalScopeCreepCheck(
  baseline: ScopeBaseline,
  newMessage: string
): ScopeCheckResult {
  const msg = newMessage.trim();
  const lower = msg.toLowerCase();

  const outOfScopeSignals = [
    { re: /\b(also|additionally|one more thing|can we add|plus|extra|new feature|by the way)\b/i, label: "New addition language" },
    { re: /\b(spanish|french|german|hindi|multi[- ]?language|translat(?:e|ion))\b/i, label: "Multi-language / translation", hours: 8, days: 2 },
    { re: /\b(ios|iphone|ipad|web portal|admin dashboard|panel)\b/i, label: "New platform / dashboard", hours: 24, days: 5 },
    { re: /\b(payment|stripe|razorpay|paypal|subscription|billing)\b/i, label: "Payment integration", hours: 10, days: 2 },
    { re: /\b(ai|chatbot|automation|whatsapp api|crm|zapier|analytics)\b/i, label: "Automation / integration", hours: 8, days: 2 },
    { re: /\b(seo|blog|marketing|newsletter|email campaign|logo design|copywriting|photos?)\b/i, label: "Content / marketing / branding", hours: 6, days: 2 },
    { re: /\b(redesign|redo|rework|change the whole|different style|completely new)\b/i, label: "Rework / redesign", hours: 10, days: 2 },
    { re: /\b(dark mode|export pdf|excel|csv|report|notification|push)\b/i, label: "New functional feature", hours: 6, days: 1 },
  ];

  const ambiguitySignals =
    /\b(tweak|adjust|polish|better|nicer|modern|quick|small change|similar to|like)\b/i;

  const matchedNew = outOfScopeSignals.filter((s) => s.re.test(lower));
  const baselineText = [
    baseline.projectGoal,
    ...baseline.deliverables,
    ...baseline.exclusions,
  ]
    .join(" ")
    .toLowerCase();

  // Check if message mentions an explicit exclusion
  const exclusionHits = baseline.exclusions.filter((exc) => {
    const words = exc
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 5);
    return words.some((w) => lower.includes(w));
  });

  // Check direct overlap with locked deliverables
  const deliverableHits = baseline.deliverables.filter((del) => {
    const words = del
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 4);
    return words.length > 0 && words.some((w) => lower.includes(w));
  });

  let verdict: CreepVerdict = "Ambiguous";
  let summary = "Requires clarification against Baseline v1.";
  let reasoning =
    "This message does not clearly match a locked deliverable or explicit exclusion. Confirm exact boundaries before proceeding.";
  let suggestedImpact: ScopeCheckResult["suggestedImpact"] = "Timeline";
  let suggestedHours = 3;
  let suggestedDays = 1;
  const baselineReferences: string[] = [];

  if (exclusionHits.length > 0) {
    verdict = "Out-of-Scope";
    summary = "Conflicts with an explicit exclusion in Baseline v1.";
    reasoning = `This request touches work explicitly excluded when Baseline v1 was locked: ${exclusionHits
      .slice(0, 2)
      .join(" / ")}. Log it as a Change Order before starting.`;
    baselineReferences.push(...exclusionHits.slice(0, 2));
    suggestedImpact = "Both";
    suggestedHours = Math.max(4, matchedNew.reduce((a, b) => a + (b.hours ?? 4), 0));
    suggestedDays = Math.max(1, matchedNew.reduce((a, b) => a + (b.days ?? 1), 0));
  } else if (matchedNew.length > 0) {
    const totalHours = matchedNew.reduce((a, b) => a + (b.hours ?? 4), 0);
    const totalDays = matchedNew.reduce((a, b) => a + (b.days ?? 1), 0);
    verdict = "Out-of-Scope";
    summary = `Detected ${matchedNew.map((m) => m.label).join(", ")} outside Baseline v1.`;
    reasoning =
      "The message asks for capabilities or additions not confirmed in your locked Baseline v1 deliverables. Treat as a paid Change Order or defer to Phase 2.";
    baselineReferences.push(
      baseline.deliverables.length > 0
        ? `Locked deliverables: ${baseline.deliverables.slice(0, 3).join(", ")}`
        : `Baseline goal: ${baseline.projectGoal}`
    );
    suggestedImpact = "Both";
    suggestedHours = Math.min(40, Math.max(2, totalHours));
    suggestedDays = Math.min(10, Math.max(1, totalDays));
  } else if (deliverableHits.length > 0 && !ambiguitySignals.test(lower)) {
    verdict = "In-Scope";
    summary = "Appears aligned with locked Baseline v1 deliverables.";
    reasoning = `References items already included in Baseline v1 (${deliverableHits
      .slice(0, 2)
      .join(", ")}), with no obvious new platform or excluded feature requested.`;
    baselineReferences.push(...deliverableHits.slice(0, 2));
    suggestedImpact = "None";
    suggestedHours = 0;
    suggestedDays = 0;
  } else {
    verdict = "Ambiguous";
    summary = "Vague or borderline change request — confirm before committing.";
    reasoning =
      "Contains subjective tweak language or doesn't map cleanly to Baseline v1. Clarify whether this fits inside your revision allowance or needs a Change Order.";
    if (baselineText.trim()) {
      baselineReferences.push(
        `Baseline v1 goal: ${baseline.projectGoal}`
      );
    }
    suggestedImpact = "Timeline";
    suggestedHours = 2;
    suggestedDays = 1;
  }

  return {
    verdict,
    summary,
    reasoning,
    baselineReferences,
    suggestedImpact,
    suggestedHours,
    suggestedDays,
    usedFallback: true,
    engine: "local-deterministic",
  };
}
