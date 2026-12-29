import { useState } from "react";
import { Copy, Plus, Trash2 } from "lucide-react";
import type {
  BriefSummary,
  ClarityMetrics,
  RequirementStatus,
} from "../types/brief.ts";
import { formatBriefMarkdown } from "../lib/exportFormatters.ts";
import { StatusBadge } from "./StatusBadges.tsx";

interface BriefTabProps {
  title: string;
  brief: BriefSummary;
  metrics: ClarityMetrics;
  onChangeBrief: (next: BriefSummary) => void;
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
  onCopy,
}: BriefTabProps) {
  const [newItemText, setNewItemText] = useState("");
  const [newItemStatus, setNewItemStatus] =
    useState<RequirementStatus>("Unclear");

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

  return (
    <div className="flex flex-col gap-6">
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
              "Copied Brief (Markdown)"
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
        className="pt-4 border-t border-[var(--border-subtle)]"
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

        {/* Add checklist item */}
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
    </div>
  );
}
