import { useState } from "react";
import { Check, Pencil } from "lucide-react";
import type { ClarityMetrics } from "../types/brief.ts";
import { VerdictBadge } from "./StatusBadges.tsx";

interface MetricsBarProps {
  title: string;
  onUpdateTitle: (newTitle: string) => void;
  metrics: ClarityMetrics;
}

export function MetricsBar({ title, onUpdateTitle, metrics }: MetricsBarProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(title);

  const commitTitle = () => {
    const clean = draft.trim();
    if (clean) onUpdateTitle(clean);
    else setDraft(title);
    setEditing(false);
  };

  const totalBar =
    metrics.confirmed +
      metrics.unclear +
      metrics.missing +
      metrics.vagueTerms * 0.5 || 1;
  const confirmedPct = (metrics.confirmed / totalBar) * 100;
  const unclearPct = (metrics.unclear / totalBar) * 100;
  const missingPct = (metrics.missing / totalBar) * 100;
  const vaguePct = ((metrics.vagueTerms * 0.5) / totalBar) * 100;

  return (
    <section
      aria-label="Brief clarity metrics"
      className="border-b transition-colors duration-200"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 py-3.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        {/* Editable Title */}
        <div className="flex items-center gap-2 min-w-0">
          {editing ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                commitTitle();
              }}
              className="flex items-center gap-2 w-full max-w-md"
            >
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={commitTitle}
                autoFocus
                aria-label="Brief title"
                className="flex-1 min-w-0 px-2.5 py-1 text-base font-semibold control-radius"
                style={{
                  backgroundColor: "var(--bg-surface-alt)",
                  color: "var(--fg-primary)",
                  border: "1px solid var(--border-strong)",
                }}
              />
              <button
                type="submit"
                aria-label="Save title"
                className="p-1.5 control-radius"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                <Check className="h-4 w-4" />
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => {
                setDraft(title);
                setEditing(true);
              }}
              className="group flex items-center gap-2 min-w-0 text-left rounded"
              title="Click to rename brief"
            >
              <h1
                className="font-display truncate text-base sm:text-lg font-bold tracking-tight"
                style={{ color: "var(--fg-primary)" }}
              >
                {title}
              </h1>
              <Pencil
                className="h-3.5 w-3.5 shrink-0 opacity-45 group-hover:opacity-100 transition-opacity"
                style={{ color: "var(--fg-muted)" }}
                aria-hidden="true"
              />
            </button>
          )}
        </div>

        {/* Metrics Cluster */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
          {/* Score + Segmented Ratio Bar */}
          <div className="flex items-center gap-3">
            <div className="flex items-baseline gap-1.5">
              <span
                className="font-mono-data text-2xl font-semibold leading-none tabular-nums"
                style={{ color: "var(--fg-primary)" }}
              >
                {metrics.score}%
              </span>
              <span
                className="text-xs font-medium whitespace-nowrap"
                style={{ color: "var(--fg-muted)" }}
              >
                clarity
              </span>
            </div>
            <div
              className="hidden sm:flex h-2 w-24 overflow-hidden rounded-full"
              style={{ backgroundColor: "var(--bg-surface-alt)" }}
              aria-hidden="true"
            >
              <div
                style={{
                  width: `${confirmedPct}%`,
                  backgroundColor: "var(--confirmed-bar)",
                }}
              />
              <div
                style={{
                  width: `${unclearPct}%`,
                  backgroundColor: "var(--unclear-bar)",
                }}
              />
              <div
                style={{
                  width: `${missingPct}%`,
                  backgroundColor: "var(--missing-bar)",
                }}
              />
              <div
                style={{
                  width: `${vaguePct}%`,
                  backgroundColor: "var(--accent)",
                  opacity: 0.45,
                }}
              />
            </div>
          </div>

          <VerdictBadge verdict={metrics.verdict} />

          {/* Clean unboxed C / U / M / V counts */}
          <div
            className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums"
            style={{ color: "var(--fg-secondary)" }}
          >
            <span className="whitespace-nowrap">
              <strong
                className="font-mono-data font-semibold"
                style={{ color: "var(--confirmed-fg)" }}
              >
                {metrics.confirmed}
              </strong>{" "}
              Confirmed
            </span>
            <span aria-hidden="true" style={{ color: "var(--border-strong)" }}>
              ·
            </span>
            <span className="whitespace-nowrap">
              <strong
                className="font-mono-data font-semibold"
                style={{ color: "var(--unclear-fg)" }}
              >
                {metrics.unclear}
              </strong>{" "}
              Unclear
              {metrics.downgraded > 0 && (
                <span
                  className="ml-1 font-medium"
                  style={{ color: "var(--downgrade-fg)" }}
                >
                  ({metrics.downgraded} downgraded)
                </span>
              )}
            </span>
            <span aria-hidden="true" style={{ color: "var(--border-strong)" }}>
              ·
            </span>
            <span className="whitespace-nowrap">
              <strong
                className="font-mono-data font-semibold"
                style={{ color: "var(--missing-fg)" }}
              >
                {metrics.missing}
              </strong>{" "}
              Missing
            </span>
            <span aria-hidden="true" style={{ color: "var(--border-strong)" }}>
              ·
            </span>
            <span className="whitespace-nowrap">
              <strong
                className="font-mono-data font-semibold"
                style={{ color: "var(--vague-fg)" }}
              >
                {metrics.vagueTerms}
              </strong>{" "}
              Vague
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
