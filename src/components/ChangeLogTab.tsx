import { useState } from "react";
import { Copy, Plus, Trash2 } from "lucide-react";
import type { ChangeLogEntry } from "../types/brief.ts";
import { formatChangeLogMarkdown } from "../lib/exportFormatters.ts";

interface ChangeLogTabProps {
  title: string;
  entries: ChangeLogEntry[];
  onChangeEntries: (next: ChangeLogEntry[]) => void;
  onCopy: (text: string, label: string) => void;
}

const IMPACTS: ChangeLogEntry["impact"][] = ["Timeline", "Cost", "Both", "None"];
const STATUSES: ChangeLogEntry["status"][] = [
  "Pending Approval",
  "Approved",
  "Declined",
];

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function statusStyle(status: ChangeLogEntry["status"]): React.CSSProperties {
  if (status === "Approved") {
    return {
      backgroundColor: "var(--confirmed-bg)",
      color: "var(--confirmed-fg)",
      border: "1px solid var(--confirmed-border)",
    };
  }
  if (status === "Declined") {
    return {
      backgroundColor: "var(--missing-bg)",
      color: "var(--missing-fg)",
      border: "1px solid var(--missing-border)",
    };
  }
  return {
    backgroundColor: "var(--unclear-bg)",
    color: "var(--unclear-fg)",
    border: "1px solid var(--unclear-border)",
  };
}

export function ChangeLogTab({
  title,
  entries,
  onChangeEntries,
  onCopy,
}: ChangeLogTabProps) {
  const [description, setDescription] = useState("");
  const [sourceQuote, setSourceQuote] = useState("");
  const [requestedDate, setRequestedDate] = useState(todayIso());
  const [impact, setImpact] = useState<ChangeLogEntry["impact"]>("Both");
  const [status, setStatus] =
    useState<ChangeLogEntry["status"]>("Pending Approval");

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const desc = description.trim();
    if (!desc) return;

    const entry: ChangeLogEntry = {
      id: `chg-${Date.now()}`,
      description: desc,
      sourceQuote: sourceQuote.trim(),
      requestedDate: requestedDate || todayIso(),
      impact,
      status,
    };

    onChangeEntries([entry, ...entries]);
    setDescription("");
    setSourceQuote("");
    setRequestedDate(todayIso());
    setImpact("Both");
    setStatus("Pending Approval");
  };

  const updateEntry = (id: string, patch: Partial<ChangeLogEntry>) => {
    onChangeEntries(
      entries.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry))
    );
  };

  const deleteEntry = (id: string) => {
    onChangeEntries(entries.filter((entry) => entry.id !== id));
  };

  const pendingCount = entries.filter(
    (e) => e.status === "Pending Approval"
  ).length;
  const approvedCount = entries.filter((e) => e.status === "Approved").length;
  const declinedCount = entries.filter((e) => e.status === "Declined").length;

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
        <div>
          <h2
            className="text-base font-bold"
            style={{ color: "var(--fg-primary)" }}
          >
            Requirements Change Log
          </h2>
          <p className="text-xs mt-0.5" style={{ color: "var(--fg-muted)" }}>
            Track post-kickoff additions and scope shifts with exact client
            quotes.
          </p>
        </div>

        <button
          type="button"
          disabled={entries.length === 0}
          onClick={() =>
            onCopy(
              formatChangeLogMarkdown(title, entries),
              "Copied Change Log (Markdown)"
            )
          }
          className="inline-flex h-9 items-center gap-1.5 px-3 text-xs font-semibold control-radius whitespace-nowrap shrink-0 transition-colors duration-150 disabled:opacity-45"
          style={{
            backgroundColor: "var(--bg-surface-alt)",
            color: "var(--fg-primary)",
            border: "1px solid var(--border-strong)",
          }}
        >
          <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Copy Markdown
        </button>
      </div>

      {/* Add New Change Entry Form */}
      <form
        onSubmit={handleAdd}
        className="p-4 control-radius flex flex-col gap-3"
        style={{
          backgroundColor: "var(--bg-surface-alt)",
          border: "1px solid var(--border-subtle)",
        }}
      >
        <div
          className="text-xs font-semibold"
          style={{ color: "var(--fg-primary)" }}
        >
          Log a new scope change request
        </div>

        <div className="grid grid-cols-1 gap-3">
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Change description (e.g., Add Spanish language toggle to product pages)"
            aria-label="Change description"
            className="w-full h-9 px-3 text-sm control-radius"
            style={{
              backgroundColor: "var(--bg-surface)",
              color: "var(--fg-primary)",
              border: "1px solid var(--border-subtle)",
            }}
          />
          <input
            type="text"
            value={sourceQuote}
            onChange={(e) => setSourceQuote(e.target.value)}
            placeholder="Client source / verbatim quote (e.g., WhatsApp 12/25: 'Can we also translate it?')"
            aria-label="Source or client quote"
            className="w-full h-9 px-3 text-sm control-radius"
            style={{
              backgroundColor: "var(--bg-surface)",
              color: "var(--fg-primary)",
              border: "1px solid var(--border-subtle)",
            }}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_1fr_auto] gap-2.5 items-end">
          <label className="flex flex-col gap-1 text-xs font-medium" style={{ color: "var(--fg-muted)" }}>
            Requested Date
            <input
              type="date"
              value={requestedDate}
              onChange={(e) => setRequestedDate(e.target.value)}
              className="h-9 px-2.5 text-xs control-radius font-mono-data"
              style={{
                backgroundColor: "var(--bg-surface)",
                color: "var(--fg-primary)",
                border: "1px solid var(--border-subtle)",
              }}
            />
          </label>

          <label className="flex flex-col gap-1 text-xs font-medium" style={{ color: "var(--fg-muted)" }}>
            Impact
            <select
              value={impact}
              onChange={(e) =>
                setImpact(e.target.value as ChangeLogEntry["impact"])
              }
              className="h-9 px-2.5 text-xs font-medium control-radius"
              style={{
                backgroundColor: "var(--bg-surface)",
                color: "var(--fg-primary)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              {IMPACTS.map((imp) => (
                <option key={imp} value={imp}>
                  {imp}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-xs font-medium" style={{ color: "var(--fg-muted)" }}>
            Status
            <select
              value={status}
              onChange={(e) =>
                setStatus(e.target.value as ChangeLogEntry["status"])
              }
              className="h-9 px-2.5 text-xs font-medium control-radius"
              style={{
                backgroundColor: "var(--bg-surface)",
                color: "var(--fg-primary)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              {STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </label>

          <button
            type="submit"
            disabled={!description.trim()}
            className="inline-flex h-9 items-center justify-center gap-1.5 px-4 text-xs font-semibold control-radius whitespace-nowrap shrink-0 transition-opacity duration-150 hover:opacity-90 disabled:opacity-45"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Log Change
          </button>
        </div>
      </form>

      {/* Summary Counts */}
      {entries.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums"
          style={{ color: "var(--fg-muted)" }}
        >
          <span>
            <strong
              className="font-mono-data font-semibold"
              style={{ color: "var(--fg-primary)" }}
            >
              {entries.length}
            </strong>{" "}
            total
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong
              className="font-mono-data font-semibold"
              style={{ color: "var(--unclear-fg)" }}
            >
              {pendingCount}
            </strong>{" "}
            Pending Approval
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong
              className="font-mono-data font-semibold"
              style={{ color: "var(--confirmed-fg)" }}
            >
              {approvedCount}
            </strong>{" "}
            Approved
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong
              className="font-mono-data font-semibold"
              style={{ color: "var(--missing-fg)" }}
            >
              {declinedCount}
            </strong>{" "}
            Declined
          </span>
        </div>
      )}

      {/* Entries List */}
      {entries.length === 0 ? (
        <div
          className="py-10 text-center text-sm border-t border-[var(--border-subtle)]"
          style={{ color: "var(--fg-muted)" }}
        >
          No post-kickoff changes logged yet. Record follow-up messages above to
          protect your original quote.
        </div>
      ) : (
        <ul className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
          {entries.map((entry) => (
            <li key={entry.id} className="py-4 flex flex-col gap-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className="font-mono-data tabular-nums"
                      style={{ color: "var(--fg-muted)" }}
                    >
                      {entry.requestedDate}
                    </span>
                    <span
                      aria-hidden="true"
                      style={{ color: "var(--border-strong)" }}
                    >
                      ·
                    </span>
                    <span
                      className="font-medium"
                      style={{ color: "var(--fg-secondary)" }}
                    >
                      Impact: {entry.impact}
                    </span>
                  </div>

                  <p
                    className="mt-1.5 text-sm font-semibold"
                    style={{ color: "var(--fg-primary)" }}
                  >
                    {entry.description}
                  </p>

                  {entry.sourceQuote && (
                    <p
                      className="mt-1 text-xs font-mono-data"
                      style={{ color: "var(--fg-secondary)" }}
                    >
                      “{entry.sourceQuote}”
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => deleteEntry(entry.id)}
                  aria-label={`Delete change ${entry.description}`}
                  className="p-1.5 rounded transition-colors duration-150 hover:bg-[var(--missing-bg)] hover:text-[var(--missing-fg)] shrink-0"
                  style={{ color: "var(--fg-muted)" }}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label={`Status for ${entry.description}`}
                  value={entry.status}
                  onChange={(e) =>
                    updateEntry(entry.id, {
                      status: e.target.value as ChangeLogEntry["status"],
                    })
                  }
                  className="h-7 px-2 text-xs font-semibold rounded cursor-pointer"
                  style={statusStyle(entry.status)}
                >
                  {STATUSES.map((st) => (
                    <option
                      key={st}
                      value={st}
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        color: "var(--fg-primary)",
                      }}
                    >
                      {st}
                    </option>
                  ))}
                </select>

                <select
                  aria-label={`Impact for ${entry.description}`}
                  value={entry.impact}
                  onChange={(e) =>
                    updateEntry(entry.id, {
                      impact: e.target.value as ChangeLogEntry["impact"],
                    })
                  }
                  className="h-7 px-2 text-xs font-medium rounded cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-surface-alt)",
                    color: "var(--fg-primary)",
                    border: "1px solid var(--border-subtle)",
                  }}
                >
                  {IMPACTS.map((imp) => (
                    <option key={imp} value={imp}>
                      Impact: {imp}
                    </option>
                  ))}
                </select>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
