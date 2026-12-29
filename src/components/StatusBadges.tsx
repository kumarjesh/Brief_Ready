import React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import type {
  ClarityVerdict,
  QuestionPriority,
  RequirementCategory,
  RequirementStatus,
} from "../types/brief.ts";

export const CATEGORY_LABELS: Record<RequirementCategory, string> = {
  deliverables: "Deliverables",
  features: "Features",
  constraints: "Constraints",
  dates: "Dates",
  responsibilities: "Responsibilities",
};

export const PRIORITY_LABELS: Record<QuestionPriority, string> = {
  P0: "P0 Blocker",
  P1: "P1 Scope",
  P2: "P2 Optional",
};

export function StatusBadge({ status }: { status: RequirementStatus }) {
  if (status === "Confirmed") {
    return (
      <span
        className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-semibold whitespace-nowrap shrink-0"
        style={{
          backgroundColor: "var(--confirmed-bg)",
          color: "var(--confirmed-fg)",
          border: "1px solid var(--confirmed-border)",
        }}
      >
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Confirmed
      </span>
    );
  }
  if (status === "Unclear") {
    return (
      <span
        className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-semibold whitespace-nowrap shrink-0"
        style={{
          backgroundColor: "var(--unclear-bg)",
          color: "var(--unclear-fg)",
          border: "1px solid var(--unclear-border)",
        }}
      >
        <HelpCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Unclear
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-semibold whitespace-nowrap shrink-0"
      style={{
        backgroundColor: "var(--missing-bg)",
        color: "var(--missing-fg)",
        border: "1px solid var(--missing-border)",
      }}
    >
      <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      Missing
    </span>
  );
}

export function DowngradedBadge({ label }: { label: string }) {
  return (
    <span
      className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-semibold whitespace-nowrap shrink-0"
      style={{
        backgroundColor: "var(--downgrade-bg)",
        color: "var(--downgrade-fg)",
        border: "1px solid var(--downgrade-border)",
      }}
    >
      <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      {label}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: QuestionPriority }) {
  const styles: Record<QuestionPriority, React.CSSProperties> = {
    P0: {
      backgroundColor: "var(--missing-bg)",
      color: "var(--missing-fg)",
      border: "1px solid var(--missing-border)",
    },
    P1: {
      backgroundColor: "var(--unclear-bg)",
      color: "var(--unclear-fg)",
      border: "1px solid var(--unclear-border)",
    },
    P2: {
      backgroundColor: "var(--vague-bg)",
      color: "var(--vague-fg)",
      border: "1px solid var(--vague-border)",
    },
  };

  return (
    <span
      className="inline-flex items-center rounded px-2 py-0.5 text-xs font-semibold whitespace-nowrap shrink-0 font-mono-data"
      style={styles[priority]}
    >
      {PRIORITY_LABELS[priority]}
    </span>
  );
}

export function VerdictBadge({ verdict }: { verdict: ClarityVerdict }) {
  if (verdict === "Safe to Quote") {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-semibold whitespace-nowrap shrink-0"
        style={{
          backgroundColor: "var(--confirmed-bg)",
          color: "var(--confirmed-fg)",
          border: "1px solid var(--confirmed-border)",
        }}
      >
        <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Safe to Quote
      </span>
    );
  }
  if (verdict === "Clarify Before Quoting") {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-semibold whitespace-nowrap shrink-0"
        style={{
          backgroundColor: "var(--unclear-bg)",
          color: "var(--unclear-fg)",
          border: "1px solid var(--unclear-border)",
        }}
      >
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Clarify Before Quoting
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-semibold whitespace-nowrap shrink-0"
      style={{
        backgroundColor: "var(--missing-bg)",
        color: "var(--missing-fg)",
        border: "1px solid var(--missing-border)",
      }}
    >
      <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      High Scope Risk
    </span>
  );
}
