import { useMemo, useState } from "react";
import { AlertCircle, Crosshair } from "lucide-react";
import type {
  ExtractedRequirement,
  RequirementCategory,
  RequirementStatus,
  VagueTermFlag,
} from "../types/brief.ts";
import {
  CATEGORY_LABELS,
  DowngradedBadge,
  StatusBadge,
} from "./StatusBadges.tsx";
import type { ActiveAnchor } from "./SourceAnchorPane.tsx";

interface ScopeAuditTabProps {
  requirements: ExtractedRequirement[];
  vagueTerms: VagueTermFlag[];
  activeAnchor: ActiveAnchor | null;
  onHighlightAnchor: (anchor: ActiveAnchor) => void;
  onJumpToSourceMobile?: () => void;
}

const STATUS_FILTERS: Array<"All" | RequirementStatus> = [
  "All",
  "Confirmed",
  "Unclear",
  "Missing",
];

export function ScopeAuditTab({
  requirements,
  vagueTerms,
  activeAnchor,
  onHighlightAnchor,
  onJumpToSourceMobile,
}: ScopeAuditTabProps) {
  const [statusFilter, setStatusFilter] = useState<"All" | RequirementStatus>(
    "All"
  );
  const [categoryFilter, setCategoryFilter] = useState<
    "All" | RequirementCategory
  >("All");

  const filtered = useMemo(() => {
    return requirements.filter((req) => {
      if (statusFilter !== "All" && req.status !== statusFilter) return false;
      if (categoryFilter !== "All" && req.category !== categoryFilter) {
        return false;
      }
      return true;
    });
  }, [requirements, statusFilter, categoryFilter]);

  const counts = useMemo(() => {
    return {
      All: requirements.length,
      Confirmed: requirements.filter((r) => r.status === "Confirmed").length,
      Unclear: requirements.filter((r) => r.status === "Unclear").length,
      Missing: requirements.filter((r) => r.status === "Missing").length,
    };
  }, [requirements]);

  const triggerHighlight = (
    id: string,
    quote: string,
    kind: "confirmed" | "unclear" | "vague",
    shouldSwitchMobile: boolean
  ) => {
    onHighlightAnchor({ id, quote, kind, seq: Date.now() });
    if (shouldSwitchMobile && onJumpToSourceMobile) {
      onJumpToSourceMobile();
    }
  };

  return (
    <div className="flex flex-col gap-8">
      {/* Requirements Section */}
      <section aria-labelledby="requirements-heading">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
          <div>
            <h2
              id="requirements-heading"
              className="text-base font-bold"
              style={{ color: "var(--fg-primary)" }}
            >
              Extracted Requirements
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--fg-muted)" }}>
              Hover or click any quoted item to scroll to the exact phrase in
              the source message.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Status segmented filter */}
            <div
              className="inline-flex items-center p-0.5 control-radius"
              style={{
                backgroundColor: "var(--bg-surface-alt)",
                border: "1px solid var(--border-subtle)",
              }}
              role="group"
              aria-label="Filter requirements by status"
            >
              {STATUS_FILTERS.map((st) => {
                const active = statusFilter === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className="px-2.5 py-1 text-xs font-medium rounded whitespace-nowrap shrink-0 transition-colors duration-150 tabular-nums"
                    style={{
                      backgroundColor: active
                        ? "var(--bg-surface)"
                        : "transparent",
                      color: active ? "var(--fg-primary)" : "var(--fg-muted)",
                      boxShadow: active
                        ? "0 1px 2px rgba(0,0,0,0.06)"
                        : "none",
                    }}
                  >
                    {st} ({counts[st]})
                  </button>
                );
              })}
            </div>

            {/* Category filter */}
            <select
              aria-label="Filter requirements by category"
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(e.target.value as "All" | RequirementCategory)
              }
              className="h-[30px] px-2.5 text-xs font-medium control-radius"
              style={{
                backgroundColor: "var(--bg-surface)",
                color: "var(--fg-primary)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              <option value="All">All categories</option>
              {(Object.keys(CATEGORY_LABELS) as RequirementCategory[]).map(
                (cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABELS[cat]}
                  </option>
                )
              )}
            </select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div
            className="py-10 text-center text-sm"
            style={{ color: "var(--fg-muted)" }}
          >
            No requirements match the current filter.
          </div>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {filtered.map((req) => {
              const isActive = activeAnchor?.id === req.id;
              const canJump =
                req.status !== "Missing" &&
                Boolean(req.exactQuote) &&
                req.quoteVerified !== false;
              const highlightKind =
                req.status === "Confirmed" ? "confirmed" : "unclear";

              return (
                <li
                  key={req.id}
                  onMouseEnter={() => {
                    if (canJump && req.exactQuote && activeAnchor?.id !== req.id) {
                      triggerHighlight(
                        req.id,
                        req.exactQuote,
                        highlightKind,
                        false
                      );
                    }
                  }}
                  className="py-4 px-2 -mx-2 rounded transition-colors duration-150"
                  style={{
                    backgroundColor: isActive
                      ? "var(--accent-soft)"
                      : "transparent",
                  }}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={req.status} />
                    {req.downgradedReason && (
                      <DowngradedBadge label={req.downgradedReason} />
                    )}
                    <span
                      className="text-xs font-medium"
                      style={{ color: "var(--fg-muted)" }}
                    >
                      {CATEGORY_LABELS[req.category]}
                    </span>
                  </div>

                  <h3
                    className="mt-2 text-sm font-semibold"
                    style={{ color: "var(--fg-primary)" }}
                  >
                    {req.title}
                  </h3>
                  <p
                    className="mt-1 text-sm leading-relaxed"
                    style={{ color: "var(--fg-secondary)" }}
                  >
                    {req.detail}
                  </p>

                  {req.status === "Missing" ? (
                    <div
                      className="mt-2.5 text-xs italic"
                      style={{ color: "var(--fg-muted)" }}
                    >
                      Absent from source message — confirm before quoting.
                    </div>
                  ) : req.exactQuote ? (
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      {canJump ? (
                        <button
                          type="button"
                          onClick={() =>
                            triggerHighlight(
                              req.id,
                              req.exactQuote!,
                              highlightKind,
                              true
                            )
                          }
                          className="inline-flex items-start gap-1.5 text-left rounded px-2.5 py-1.5 text-xs transition-colors duration-150 hover:opacity-90"
                          style={{
                            backgroundColor: "var(--bg-surface-alt)",
                            color: "var(--fg-primary)",
                            border: "1px solid var(--border-subtle)",
                          }}
                        >
                          <Crosshair
                            className="h-3.5 w-3.5 mt-0.5 shrink-0"
                            style={{ color: "var(--accent-text)" }}
                            aria-hidden="true"
                          />
                          <span className="font-mono-data">
                            “{req.exactQuote}”
                          </span>
                        </button>
                      ) : (
                        <div
                          className="inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs"
                          style={{
                            backgroundColor: "var(--downgrade-bg)",
                            color: "var(--downgrade-fg)",
                            border: "1px solid var(--downgrade-border)",
                          }}
                        >
                          <AlertCircle
                            className="h-3.5 w-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>
                            Quote not found verbatim: “{req.exactQuote}”
                          </span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div
                      className="mt-2.5 text-xs"
                      style={{ color: "var(--downgrade-fg)" }}
                    >
                      No verbatim quote provided by extractor.
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Vague-Term Flags Section */}
      <section aria-labelledby="vague-terms-heading">
        <div className="pb-3 border-b border-[var(--border-subtle)] flex items-baseline justify-between gap-2">
          <div>
            <h2
              id="vague-terms-heading"
              className="text-base font-bold"
              style={{ color: "var(--fg-primary)" }}
            >
              Vague-Term Flags
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--fg-muted)" }}>
              Deterministic scan for subjective adjectives and unanchored timing
              or cost words.
            </p>
          </div>
          <span
            className="font-mono-data text-xs font-semibold tabular-nums whitespace-nowrap shrink-0"
            style={{ color: "var(--vague-fg)" }}
          >
            {vagueTerms.length} flagged
          </span>
        </div>

        {vagueTerms.length === 0 ? (
          <div
            className="py-8 text-center text-sm"
            style={{ color: "var(--fg-muted)" }}
          >
            No common subjective or ambiguous terms detected in the message.
          </div>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {vagueTerms.map((vt, idx) => {
              const vid = `vague-${idx}`;
              const isActive = activeAnchor?.id === vid;
              return (
                <li
                  key={`${vt.term}-${idx}`}
                  onMouseEnter={() => {
                    if (activeAnchor?.id !== vid) {
                      triggerHighlight(vid, vt.term, "vague", false);
                    }
                  }}
                  className="py-3.5 px-2 -mx-2 rounded flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 transition-colors duration-150"
                  style={{
                    backgroundColor: isActive
                      ? "var(--accent-soft)"
                      : "transparent",
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="inline-flex items-center rounded px-2 py-0.5 text-xs font-semibold font-mono-data"
                        style={{
                          backgroundColor: "var(--vague-bg)",
                          color: "var(--vague-fg)",
                          border: "1px solid var(--vague-border)",
                        }}
                      >
                        “{vt.term}”
                      </span>
                      <span
                        className="text-xs"
                        style={{ color: "var(--fg-muted)" }}
                      >
                        Unsettled decision
                      </span>
                    </div>
                    <p
                      className="mt-1.5 text-sm leading-relaxed"
                      style={{ color: "var(--fg-secondary)" }}
                    >
                      {vt.unsettledDecision}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      triggerHighlight(vid, vt.term, "vague", true)
                    }
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium control-radius whitespace-nowrap shrink-0 self-start transition-colors duration-150"
                    style={{
                      backgroundColor: "var(--bg-surface-alt)",
                      color: "var(--fg-primary)",
                      border: "1px solid var(--border-subtle)",
                    }}
                  >
                    <Crosshair
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: "var(--accent-text)" }}
                      aria-hidden="true"
                    />
                    Locate in source
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
