import { useState } from "react";
import { Copy, Plus, RefreshCw, ShieldBan, Trash2 } from "lucide-react";
import type {
  BriefSummary,
  ClarityMetrics,
  ExclusionItem,
  RequirementStatus,
} from "../types/brief.ts";
import {
  formatBriefMarkdown,
  formatExclusionsBlock,
} from "../lib/exportFormatters.ts";
import { StatusBadge } from "./StatusBadges.tsx";

interface BriefTabProps {
  title: string;
  brief: BriefSummary;
  metrics: ClarityMetrics;
  onChangeBrief: (next: BriefSummary) => void;
  onRegenerateExclusions: () => void;
  onCopy: (text: string, label: string) => void;
}

const STATUS_CYCLE: Record<RequirementStatus, RequirementStatus> = {
  Missing: "Unclear",
  Unclear: "Confirmed",
  Confirmed: "Missing",
};

const FIELD_CONFIG: Array<{
  key: "projectGoal" | "timeline" | "contentOwnership" | "acceptanceCriteria";
  label: string;
  hint: string;
  rows: number;
}> = [
  {
    key: "projectGoal",
    label: "Project Goal",
    hint: "Only confirmed outcomes stated in the message.",
    rows: 2,
  },
  {
    key: "timeline",
    label: "Timeline",
    hint: "Target launch date, milestones, or review turnaround.",
    rows: 2,
  },
  {
    key: "contentOwnership",
    label: "Content / Asset Ownership",
    hint: "Who provides final copy, logos, photography, and data.",
    rows: 2,
  },
  {
    key: "acceptanceCriteria",
    label: "Acceptance Criteria",
    hint: "Measurable definition of done, revision limits, and sign-off.",
    rows: 2,
  },
];

export function BriefTab({
  title,
  brief,
  metrics,
  onChangeBrief,
  onRegenerateExclusions,
  onCopy,
}: BriefTabProps) {
  const [newItemText, setNewItemText] = useState("");
  const [newItemStatus, setNewItemStatus] =
    useState<RequirementStatus>("Unclear");
  const [newExclusionText, setNewExclusionText] = useState("");

  const exclusions = brief.exclusions ?? [];
  const includedExclusionsCount = exclusions.filter((e) => e.included).length;

  const handleFieldChange = (
    key: "projectGoal" | "timeline" | "contentOwnership" | "acceptanceCriteria",
    value: string
  ) => {
    onChangeBrief({
      ...brief,
      [key]: value,
    });
  };

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    const text = newItemText.trim();
    if (!text) return;
    onChangeBrief({
      ...brief,
      checklist: [
        ...brief.checklist,
        {
          id: `chk-${Date.now()}`,
          text,
          status: newItemStatus,
        },
      ],
    });
    setNewItemText("");
    setNewItemStatus("Unclear");
  };

  const handleUpdateChecklistItem = (
    id: string,
    patch: Partial<{ text: string; status: RequirementStatus }>
  ) => {
    onChangeBrief({
      ...brief,
      checklist: brief.checklist.map((item) =>
        item.id === id ? { ...item, ...patch } : item
      ),
    });
  };

  const handleRemoveChecklistItem = (id: string) => {
    onChangeBrief({
      ...brief,
      checklist: brief.checklist.filter((item) => item.id !== id),
    });
  };

  const handleUpdateExclusion = (id: string, patch: Partial<ExclusionItem>) => {
    onChangeBrief({
      ...brief,
      exclusions: exclusions.map((item) =>
        item.id === id ? { ...item, ...patch } : item
      ),
    });
  };

  const handleRemoveExclusion = (id: string) => {
    onChangeBrief({
      ...brief,
      exclusions: exclusions.filter((item) => item.id !== id),
    });
  };

  const handleAddExclusion = (e: React.FormEvent) => {
    e.preventDefault();
    const text = newExclusionText.trim();
    if (!text) return;
    onChangeBrief({
      ...brief,
      exclusions: [
        ...exclusions,
        {
          id: `exc-${Date.now()}`,
          text,
          reason: "Custom exclusion added by you.",
          included: true,
        },
      ],
    });
    setNewExclusionText("");
  };

  return (
    <div className="flex flex-col gap-7">
      {/* Header + Copy Markdown */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
        <div>
          <h2
            className="text-base font-bold"
            style={{ color: "var(--fg-primary)" }}
          >
            Editable Brief & Checklist
          </h2>
          <p className="text-xs mt-0.5" style={{ color: "var(--fg-muted)" }}>
            Edits auto-save locally in your browser. Unresolved fields stay “To
            be confirmed.”
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            onCopy(
              formatBriefMarkdown(title, brief, metrics),
              "Copied Brief + Exclusions (Markdown)"
            )
          }
          className="inline-flex h-9 items-center gap-1.5 px-3.5 text-xs font-semibold control-radius whitespace-nowrap shrink-0 transition-opacity duration-150 hover:opacity-90"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-fg)",
          }}
        >
          <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Copy Brief (Markdown)
        </button>
      </div>

      {/* Inline-Editable Brief Fields */}
      <div className="grid grid-cols-1 gap-5">
        {FIELD_CONFIG.map((field) => {
          const val = brief[field.key];
          const isTbc = val.trim().toLowerCase().startsWith("to be confirmed");
          return (
            <div key={field.key}>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor={`brief-field-${field.key}`}
                  className="text-sm font-semibold"
                  style={{ color: "var(--fg-primary)" }}
                >
                  {field.label}
                </label>
                {isTbc && (
                  <span
                    className="text-xs font-medium"
                    style={{ color: "var(--unclear-fg)" }}
                  >
                    Pending confirmation
                  </span>
                )}
              </div>
              <textarea
                id={`brief-field-${field.key}`}
                rows={field.rows}
                value={val}
                onChange={(e) => handleFieldChange(field.key, e.target.value)}
                onBlur={(e) => {
                  if (!e.target.value.trim()) {
                    handleFieldChange(field.key, "To be confirmed");
                  }
                }}
                placeholder="To be confirmed"
                className="w-full resize-y px-3 py-2 text-sm leading-relaxed control-radius transition-colors duration-150"
                style={{
                  backgroundColor: "var(--bg-surface-alt)",
                  color: isTbc ? "var(--fg-secondary)" : "var(--fg-primary)",
                  border: "1px solid var(--border-subtle)",
                }}
              />
              <p className="mt-1 text-xs" style={{ color: "var(--fg-muted)" }}>
                {field.hint}
              </p>
            </div>
          );
        })}
      </div>

      {/* Deliverables Checklist */}
      <section
        aria-labelledby="deliverables-checklist-heading"
        className="pt-5 border-t border-[var(--border-subtle)]"
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3
            id="deliverables-checklist-heading"
            className="text-sm font-bold"
            style={{ color: "var(--fg-primary)" }}
          >
            Deliverables Checklist
          </h3>
          <span
            className="font-mono-data text-xs tabular-nums"
            style={{ color: "var(--fg-muted)" }}
          >
            {brief.checklist.length} item{brief.checklist.length === 1 ? "" : "s"}
          </span>
        </div>

        {brief.checklist.length === 0 ? (
          <div
            className="py-6 text-center text-sm"
            style={{ color: "var(--fg-muted)" }}
          >
            No checklist items yet. Add confirmed or pending deliverables below.
          </div>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {brief.checklist.map((item) => (
              <li key={item.id} className="flex items-center gap-3 py-2.5">
                <button
                  type="button"
                  onClick={() =>
                    handleUpdateChecklistItem(item.id, {
                      status: STATUS_CYCLE[item.status],
                    })
                  }
                  title="Click to cycle status (Confirmed / Unclear / Missing)"
                  className="shrink-0 rounded focus-visible:outline-2"
                  aria-label={`Change status for ${item.text}, currently ${item.status}`}
                >
                  <StatusBadge status={item.status} />
                </button>

                <input
                  type="text"
                  value={item.text}
                  onChange={(e) =>
                    handleUpdateChecklistItem(item.id, { text: e.target.value })
                  }
                  aria-label="Deliverable description"
                  className="flex-1 min-w-0 bg-transparent px-2 py-1 text-sm rounded transition-colors duration-150 focus:bg-[var(--bg-surface-alt)]"
                  style={{ color: "var(--fg-primary)" }}
                />

                <button
                  type="button"
                  onClick={() => handleRemoveChecklistItem(item.id)}
                  aria-label={`Remove ${item.text}`}
                  className="p-1.5 rounded transition-colors duration-150 hover:bg-[var(--missing-bg)] hover:text-[var(--missing-fg)] shrink-0"
                  style={{ color: "var(--fg-muted)" }}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <form
          onSubmit={handleAddItem}
          className="mt-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
        >
          <input
            type="text"
            value={newItemText}
            onChange={(e) => setNewItemText(e.target.value)}
            placeholder="Add a deliverable item…"
            aria-label="New deliverable item"
            className="flex-1 min-w-0 px-3 py-2 text-sm control-radius"
            style={{
              backgroundColor: "var(--bg-surface-alt)",
              color: "var(--fg-primary)",
              border: "1px solid var(--border-subtle)",
            }}
          />
          <div className="flex items-center gap-2">
            <select
              value={newItemStatus}
              onChange={(e) =>
                setNewItemStatus(e.target.value as RequirementStatus)
              }
              aria-label="New deliverable status"
              className="h-9 px-2.5 text-xs font-medium control-radius"
              style={{
                backgroundColor: "var(--bg-surface)",
                color: "var(--fg-primary)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              <option value="Confirmed">Confirmed</option>
              <option value="Unclear">Unclear</option>
              <option value="Missing">Missing</option>
            </select>
            <button
              type="submit"
              disabled={!newItemText.trim()}
              className="inline-flex h-9 items-center gap-1.5 px-3.5 text-xs font-semibold control-radius whitespace-nowrap shrink-0 disabled:opacity-45"
              style={{
                backgroundColor: "var(--bg-surface-alt)",
                color: "var(--fg-primary)",
                border: "1px solid var(--border-strong)",
              }}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add Item
            </button>
          </div>
        </form>
      </section>

      {/* Auto-Generated Explicit Exclusions */}
      <section
        aria-labelledby="explicit-exclusions-heading"
        className="pt-5 border-t border-[var(--border-subtle)]"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
          <div>
            <div className="flex items-center gap-1.5">
              <ShieldBan
                className="h-4 w-4 shrink-0"
                style={{ color: "var(--missing-fg)" }}
                aria-hidden="true"
              />
              <h3
                id="explicit-exclusions-heading"
                className="text-sm font-bold"
                style={{ color: "var(--fg-primary)" }}
              >
                Explicit Exclusions (Not Included in This Quote)
              </h3>
            </div>
            <p className="mt-0.5 text-xs" style={{ color: "var(--fg-muted)" }}>
              <span className="font-mono-data tabular-nums font-semibold">
                {includedExclusionsCount}
              </span>{" "}
              active exclusion{includedExclusionsCount === 1 ? "" : "s"} — included
              automatically in Markdown exports and Baseline v1 locks.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRegenerateExclusions}
              className="inline-flex h-8 items-center gap-1 px-2.5 text-xs font-medium control-radius whitespace-nowrap shrink-0"
              style={{
                backgroundColor: "var(--bg-surface-alt)",
                color: "var(--fg-secondary)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              <RefreshCw className="h-3 w-3 shrink-0" aria-hidden="true" />
              Reset Defaults
            </button>
            <button
              type="button"
              disabled={includedExclusionsCount === 0}
              onClick={() =>
                onCopy(
                  `Not Included in This Quote:\n${formatExclusionsBlock(exclusions)}`,
                  "Copied Exclusions!"
                )
              }
              className="inline-flex h-8 items-center gap-1 px-2.5 text-xs font-semibold control-radius whitespace-nowrap shrink-0 disabled:opacity-45"
              style={{
                backgroundColor: "var(--bg-surface-alt)",
                color: "var(--fg-primary)",
                border: "1px solid var(--border-strong)",
              }}
            >
              <Copy className="h-3 w-3 shrink-0" aria-hidden="true" />
              Copy Exclusions
            </button>
          </div>
        </div>

        <ul className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
          {exclusions.map((exc) => (
            <li key={exc.id} className="flex items-start gap-3 py-3">
              <input
                type="checkbox"
                checked={exc.included}
                onChange={(e) =>
                  handleUpdateExclusion(exc.id, { included: e.target.checked })
                }
                aria-label={`Include exclusion: ${exc.text}`}
                className="mt-1 h-4 w-4 rounded cursor-pointer shrink-0 accent-[var(--accent)]"
              />
              <div className="min-w-0 flex-1">
                <input
                  type="text"
                  value={exc.text}
                  onChange={(e) =>
                    handleUpdateExclusion(exc.id, { text: e.target.value })
                  }
                  aria-label="Exclusion text"
                  className="w-full bg-transparent px-1.5 py-0.5 -mx-1.5 text-sm font-medium rounded focus:bg-[var(--bg-surface-alt)]"
                  style={{
                    color: exc.included
                      ? "var(--fg-primary)"
                      : "var(--fg-muted)",
                    textDecoration: exc.included ? "none" : "line-through",
                  }}
                />
                {exc.reason && (
                  <p
                    className="mt-0.5 text-xs"
                    style={{ color: "var(--fg-muted)" }}
                  >
                    {exc.reason}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => handleRemoveExclusion(exc.id)}
                aria-label={`Remove exclusion ${exc.text}`}
                className="mt-0.5 p-1.5 rounded transition-colors duration-150 hover:bg-[var(--missing-bg)] hover:text-[var(--missing-fg)] shrink-0"
                style={{ color: "var(--fg-muted)" }}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>

        <form
          onSubmit={handleAddExclusion}
          className="mt-3 flex flex-col sm:flex-row gap-2"
        >
          <input
            type="text"
            value={newExclusionText}
            onChange={(e) => setNewExclusionText(e.target.value)}
            placeholder="Add a custom exclusion (e.g., No custom animations or video editing)…"
            aria-label="New custom exclusion"
            className="flex-1 min-w-0 h-9 px-3 text-sm control-radius"
            style={{
              backgroundColor: "var(--bg-surface-alt)",
              color: "var(--fg-primary)",
              border: "1px solid var(--border-subtle)",
            }}
          />
          <button
            type="submit"
            disabled={!newExclusionText.trim()}
            className="inline-flex h-9 items-center justify-center gap-1.5 px-3.5 text-xs font-semibold control-radius whitespace-nowrap shrink-0 disabled:opacity-45"
            style={{
              backgroundColor: "var(--bg-surface-alt)",
              color: "var(--fg-primary)",
              border: "1px solid var(--border-strong)",
            }}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add Exclusion
          </button>
        </form>
      </section>
    </div>
  );
}
