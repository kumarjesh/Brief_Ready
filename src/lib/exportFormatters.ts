import type {
  BriefSummary,
  ChangeLogEntry,
  ClientQuestion,
  ClarityMetrics,
  QuestionPriority,
} from "../types/brief.ts";

const PRIORITY_LABELS: Record<QuestionPriority, string> = {
  P0: "P0 Blocker",
  P1: "P1 Scope",
  P2: "P2 Optional",
};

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

  lines.push("As soon as I have your answers, I will send a confirmed scope summary, timeline, and quote.");
  lines.push("");
  lines.push("Best regards,");
  lines.push("[Your Name]");

  return lines.join("\n");
}

export function formatChangeLogMarkdown(
  title: string,
  entries: ChangeLogEntry[]
): string {
  const lines: string[] = [
    `# Change Log — ${title || "Project Brief"}`,
    "",
    "| Date | Change Description | Source / Quote | Impact | Status |",
    "| --- | --- | --- | --- | --- |",
  ];

  for (const e of entries) {
    const desc = e.description.replace(/\|/g, "\\|").replace(/\n/g, " ");
    const quote = (e.sourceQuote || "—").replace(/\|/g, "\\|").replace(/\n/g, " ");
    lines.push(`| ${e.requestedDate} | ${desc} | ${quote} | ${e.impact} | ${e.status} |`);
  }

  return lines.join("\n");
}
