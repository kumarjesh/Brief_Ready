import type {
  BriefSummary,
  ChangeLogEntry,
  ClientQuestion,
  ClarityMetrics,
  CurrencyCode,
  ExclusionItem,
  QuestionPriority,
} from "../types/brief.ts";

const PRIORITY_LABELS: Record<QuestionPriority, string> = {
  P0: "P0 Blocker",
  P1: "P1 Scope",
  P2: "P2 Optional",
};

const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  USD: "$",
  EUR: "€",
  GBP: "£",
  INR: "₹",
};

export function formatMoney(amount: number, currency: CurrencyCode): string {
  const symbol = CURRENCY_SYMBOLS[currency] ?? "$";
  return `${symbol}${Math.round(amount).toLocaleString()}`;
}

export function formatExclusionsBlock(exclusions: ExclusionItem[]): string {
  const active = exclusions.filter((e) => e.included);
  if (active.length === 0) return "- None listed yet.";
  return active.map((e) => `- ${e.text}`).join("\n");
}

export function formatBriefMarkdown(
  title: string,
  brief: BriefSummary,
  metrics: ClarityMetrics
): string {
  const lines: string[] = [
    `# ${title || "Project Brief"}`,
    "",
    `> **Clarity Score:** ${metrics.score}% (${metrics.verdict})  `,
    `> Confirmed: ${metrics.confirmed} · Unclear: ${metrics.unclear} · Missing: ${metrics.missing} · Vague Terms: ${metrics.vagueTerms}`,
    "",
    "## Project Goal",
    brief.projectGoal || "To be confirmed",
    "",
    "## Timeline",
    brief.timeline || "To be confirmed",
    "",
    "## Content / Asset Ownership",
    brief.contentOwnership || "To be confirmed",
    "",
    "## Acceptance Criteria",
    brief.acceptanceCriteria || "To be confirmed",
    "",
    "## Deliverables Checklist",
  ];

  if (brief.checklist.length === 0) {
    lines.push("- [ ] To be confirmed");
  } else {
    for (const item of brief.checklist) {
      const checked = item.status === "Confirmed" ? "x" : " ";
      lines.push(`- [${checked}] ${item.text} _(${item.status})_`);
    }
  }

  const activeExclusions = (brief.exclusions ?? []).filter((e) => e.included);
  if (activeExclusions.length > 0) {
    lines.push("", "## Explicit Exclusions (Not Included in This Quote)");
    for (const exc of activeExclusions) {
      lines.push(`- ${exc.text}`);
    }
  }

  return lines.join("\n");
}

export function formatQuestionsForWhatsApp(
  title: string,
  questions: ClientQuestion[]
): string {
  const selected = questions.filter((q) => q.selected);
  if (selected.length === 0) {
    return "Hi! Thanks for reaching out — could we align on a few quick details before I share an accurate quote?";
  }

  const lines: string[] = [
    `Hi! Thanks for sending over the details for *${title || "your project"}*.`,
    "Before I put together an accurate quote and timeline, could you confirm these quick items?",
    "",
  ];

  const order: QuestionPriority[] = ["P0", "P1", "P2"];
  for (const p of order) {
    const group = selected.filter((q) => q.priority === p);
    if (group.length === 0) continue;
    lines.push(`*${PRIORITY_LABELS[p]}:*`);
    for (const q of group) {
      lines.push(`• ${q.question}`);
    }
    lines.push("");
  }

  lines.push("Once confirmed, I'll send over a locked scope and quote right away!");
  return lines.join("\n");
}

export function formatQuestionsForEmail(
  title: string,
  questions: ClientQuestion[]
): string {
  const selected = questions.filter((q) => q.selected);
  const subjectTitle = title || "Your Project";

  const lines: string[] = [
    `Subject: Quick scope clarification — ${subjectTitle}`,
    "",
    "Hi,",
    "",
    `Thank you for sharing the overview for ${subjectTitle}. To give you an accurate, fixed quote with zero surprises later, could you please confirm the points below?`,
    "",
  ];

  const order: QuestionPriority[] = ["P0", "P1", "P2"];
  let num = 1;
  for (const p of order) {
    const group = selected.filter((q) => q.priority === p);
    if (group.length === 0) continue;
    lines.push(`${PRIORITY_LABELS[p]}`);
    for (const q of group) {
      lines.push(`${num}. ${q.question}`);
      if (q.whyItMatters.trim()) {
        lines.push(`   (Why this matters: ${q.whyItMatters})`);
      }
      num++;
    }
    lines.push("");
  }

  lines.push(
    "As soon as I have your answers, I will send a confirmed scope summary, timeline, and quote."
  );
  lines.push("");
  lines.push("Best regards,");
  lines.push("[Your Name]");

  return lines.join("\n");
}

export function formatChangeLogMarkdown(
  title: string,
  entries: ChangeLogEntry[],
  fallbackCurrency: CurrencyCode = "USD"
): string {
  const lines: string[] = [
    `# Change Log — ${title || "Project Brief"}`,
    "",
    "| Date | Change Description | Source / Quote | Impact | Est. Effort / Cost | Status |",
    "| --- | --- | --- | --- | --- | --- |",
  ];

  for (const e of entries) {
    const desc = e.description.replace(/\|/g, "\\|").replace(/\n/g, " ");
    const quote = (e.sourceQuote || "—").replace(/\|/g, "\\|").replace(/\n/g, " ");
    const parts: string[] = [];
    if (e.estimatedHours && e.estimatedHours > 0) parts.push(`${e.estimatedHours}h`);
    if (e.estimatedDays && e.estimatedDays > 0) parts.push(`+${e.estimatedDays}d`);
    if (e.estimatedCost && e.estimatedCost > 0) {
      parts.push(formatMoney(e.estimatedCost, e.currency ?? fallbackCurrency));
    }
    const est = parts.length > 0 ? parts.join(" · ") : "—";
    lines.push(
      `| ${e.requestedDate} | ${desc} | ${quote} | ${e.impact} | ${est} | ${e.status} |`
    );
  }

  return lines.join("\n");
}

export function formatDiplomaticPushback(
  channel: "whatsapp" | "email",
  title: string,
  entry: ChangeLogEntry,
  fallbackCurrency: CurrencyCode,
  baselineVersion?: number
): string {
  const scopeRef = baselineVersion
    ? `Baseline v${baselineVersion}`
    : "our agreed project scope";
  const currency = entry.currency ?? fallbackCurrency;
  const costText =
    entry.estimatedCost && entry.estimatedCost > 0
      ? formatMoney(entry.estimatedCost, currency)
      : "to be quoted separately";
  const hoursText =
    entry.estimatedHours && entry.estimatedHours > 0
      ? `~${entry.estimatedHours} hrs`
      : null;
  const daysText =
    entry.estimatedDays && entry.estimatedDays > 0
      ? `+${entry.estimatedDays} business day${entry.estimatedDays === 1 ? "" : "s"}`
      : "no schedule shift";

  const effortSummary = hoursText ? `${hoursText} (${costText})` : costText;

  if (channel === "whatsapp") {
    return [
      `Hi! Happy to help with *${entry.description}*.`,
      "",
      `Quick heads-up: that sits outside ${scopeRef}, so I've logged it as an optional change request so we keep the original delivery on track:`,
      `• *Impact:* ${entry.impact}`,
      `• *Estimated cost:* ${effortSummary}`,
      `• *Timeline:* ${daysText}`,
      "",
      "Would you like me to (1) add it now as a change order, or (2) save it for Phase 2 after launch?",
    ].join("\n");
  }

  return [
    `Subject: Change Request — ${entry.description} (${title || "Project"})`,
    "",
    "Hi,",
    "",
    `Thank you for sharing the request for "${entry.description}". I would be glad to include this.`,
    "",
    `Because this falls outside ${scopeRef}${
      entry.sourceQuote ? ` (referenced from: "${entry.sourceQuote}")` : ""
    }, here is the quick impact summary before I begin:`,
    "",
    `- Impact Area: ${entry.impact}`,
    `- Estimated Effort / Cost: ${effortSummary}`,
    `- Timeline Adjustment: ${daysText}`,
    "",
    "Please let me know if you prefer to:",
    "1. Approve this change request and add it to the current milestone, or",
    "2. Keep our current launch date and schedule it as a follow-up Phase 2 item.",
    "",
    "Best regards,",
    "[Your Name]",
  ].join("\n");
}
