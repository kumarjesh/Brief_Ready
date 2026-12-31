import { useMemo, useState } from "react";
import {
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Cloud,
  FileSignature,
  FileText,
  GitBranch,
  HardDrive,
  Lock,
  MessageSquare,
  Mic,
  Plus,
  Search,
  Send,
  ShieldAlert,
  TrendingUp,
} from "lucide-react";
import type { TimelineEvent, TimelineEventType } from "../types/brief.ts";

type TimelineFilter =
  | "all"
  | "messages"
  | "qa"
  | "scope"
  | "signoff";

interface TimelineTabProps {
  events: TimelineEvent[];
  isCloudSynced: boolean;
  onAddNote: (label: string, content: string, source: "freelancer" | "client") => void;
}

const FILTER_OPTIONS: { id: TimelineFilter; label: string }[] = [
  { id: "all", label: "All Events" },
  { id: "messages", label: "Messages & Media" },
  { id: "qa", label: "Q&A & Replies" },
  { id: "scope", label: "Scope & Changes" },
  { id: "signoff", label: "Sign-Off" },
];

function matchesFilter(type: TimelineEventType, filter: TimelineFilter): boolean {
  if (filter === "all") return true;
  if (filter === "messages") {
    return type === "initial_brief" || type === "screenshot" || type === "voice_note";
  }
  if (filter === "qa") {
    return type === "client_reply" || type === "qa_submitted" || type === "score_update";
  }
  if (filter === "scope") {
    return type === "baseline_locked" || type === "scope_check" || type === "change_logged";
  }
  if (filter === "signoff") {
    return type === "signoff_confirmed";
  }
  return true;
}

function getEventIcon(type: TimelineEventType) {
  switch (type) {
    case "initial_brief":
      return FileText;
    case "screenshot":
      return Camera;
    case "voice_note":
      return Mic;
    case "client_reply":
      return MessageSquare;
    case "qa_submitted":
      return Send;
    case "score_update":
      return TrendingUp;
    case "baseline_locked":
      return Lock;
    case "scope_check":
      return ShieldAlert;
    case "change_logged":
      return GitBranch;
    case "signoff_confirmed":
      return FileSignature;
    default:
      return Clock;
  }
}

function getEventTone(type: TimelineEventType): React.CSSProperties {
  if (type === "signoff_confirmed" || type === "baseline_locked" || type === "qa_submitted") {
    return {
      backgroundColor: "var(--confirmed-bg)",
      color: "var(--confirmed-fg)",
      border: "1px solid var(--confirmed-border)",
    };
  }
  if (type === "scope_check" || type === "change_logged") {
    return {
      backgroundColor: "var(--unclear-bg)",
      color: "var(--unclear-fg)",
      border: "1px solid var(--unclear-border)",
    };
  }
  return {
    backgroundColor: "var(--accent-soft)",
    color: "var(--accent-text)",
    border: "1px solid var(--border-subtle)",
  };
}

function getSourceBadge(source: TimelineEvent["source"]): {
  label: string;
  style: React.CSSProperties;
} {
  if (source === "client") {
    return {
      label: "Client",
      style: {
        backgroundColor: "var(--confirmed-bg)",
        color: "var(--confirmed-fg)",
        border: "1px solid var(--confirmed-border)",
      },
    };
  }
  if (source === "freelancer") {
    return {
      label: "Freelancer",
      style: {
        backgroundColor: "var(--vague-bg)",
        color: "var(--vague-fg)",
        border: "1px solid var(--vague-border)",
      },
    };
  }
  return {
    label: "System",
    style: {
      backgroundColor: "var(--bg-surface-alt)",
      color: "var(--fg-secondary)",
      border: "1px solid var(--border-subtle)",
    },
  };
}

function formatTimestamp(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function TimelineTab({
  events,
  isCloudSynced,
  onAddNote,
}: TimelineTabProps) {
  const [filter, setFilter] = useState<TimelineFilter>("all");
  const [search, setSearch] = useState("");
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [showNoteForm, setShowNoteForm] = useState(false);
  const [noteLabel, setNoteLabel] = useState("");
  const [noteContent, setNoteContent] = useState("");
  const [noteSource, setNoteSource] = useState<"client" | "freelancer">("client");

  const sortedEvents = useMemo(
    () =>
      [...events].sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      ),
    [events]
  );

  const filteredEvents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortedEvents.filter((evt) => {
      if (!matchesFilter(evt.eventType, filter)) return false;
      if (!q) return true;
      return (
        evt.label.toLowerCase().includes(q) ||
        evt.content.toLowerCase().includes(q) ||
        (evt.verdict && evt.verdict.toLowerCase().includes(q)) ||
        evt.source.toLowerCase().includes(q)
      );
    });
  }, [sortedEvents, filter, search]);

  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSubmitNote = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanContent = noteContent.trim();
    if (!cleanContent) return;
    const cleanLabel =
      noteLabel.trim() ||
      (noteSource === "client" ? "Client follow-up message" : "Freelancer note");
    onAddNote(cleanLabel, cleanContent, noteSource);
    setNoteLabel("");
    setNoteContent("");
    setShowNoteForm(false);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <div className="flex flex-col gap-3 pb-3 border-b border-[var(--border-subtle)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2
                className="text-base font-bold"
                style={{ color: "var(--fg-primary)" }}
              >
                Client Message Timeline
              </h2>
              <span
                className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium whitespace-nowrap"
                style={{
                  backgroundColor: isCloudSynced
                    ? "var(--confirmed-bg)"
                    : "var(--bg-surface-alt)",
                  color: isCloudSynced
                    ? "var(--confirmed-fg)"
                    : "var(--fg-muted)",
                  border: `1px solid ${
                    isCloudSynced
                      ? "var(--confirmed-border)"
                      : "var(--border-subtle)"
                  }`,
                }}
              >
                {isCloudSynced ? (
                  <>
                    <Cloud className="h-3 w-3 shrink-0" aria-hidden="true" />
                    Cloud synced
                  </>
                ) : (
                  <>
                    <HardDrive className="h-3 w-3 shrink-0" aria-hidden="true" />
                    Local only
                  </>
                )}
              </span>
            </div>
            <p className="text-xs mt-0.5" style={{ color: "var(--fg-muted)" }}>
              Chronological audit trail of client messages, Q&amp;A replies,
              score shifts, baseline locks, change requests, and sign-offs.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowNoteForm((v) => !v)}
            className="inline-flex h-9 items-center gap-1.5 px-3 text-xs font-semibold control-radius whitespace-nowrap shrink-0 transition-opacity hover:opacity-90"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Log Message / Note
          </button>
        </div>

        {/* Quick Add Note Form */}
        {showNoteForm && (
          <form
            onSubmit={handleSubmitNote}
            className="p-3.5 control-radius flex flex-col gap-2.5"
            style={{
              backgroundColor: "var(--bg-surface-alt)",
              border: "1px solid var(--border-strong)",
            }}
          >
            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={noteSource}
                onChange={(e) =>
                  setNoteSource(e.target.value as "client" | "freelancer")
                }
                aria-label="Message source"
                className="h-9 px-2.5 text-xs font-medium control-radius shrink-0"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  color: "var(--fg-primary)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <option value="client">Client Message</option>
                <option value="freelancer">Freelancer Note</option>
              </select>
              <input
                type="text"
                value={noteLabel}
                onChange={(e) => setNoteLabel(e.target.value)}
                placeholder="Short title (e.g., WhatsApp call recap)"
                aria-label="Note title"
                className="flex-1 min-w-0 h-9 px-3 text-xs control-radius"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  color: "var(--fg-primary)",
                  border: "1px solid var(--border-subtle)",
                }}
              />
            </div>
            <textarea
              rows={3}
              value={noteContent}
              onChange={(e) => setNoteContent(e.target.value)}
              placeholder="Paste the message, call takeaway, or decision to preserve in this brief's history…"
              aria-label="Note content"
              className="w-full resize-y px-3 py-2 text-xs leading-relaxed control-radius"
              style={{
                backgroundColor: "var(--bg-surface)",
                color: "var(--fg-primary)",
                border: "1px solid var(--border-subtle)",
              }}
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNoteForm(false)}
                className="h-8 px-3 text-xs font-medium control-radius"
                style={{
                  color: "var(--fg-secondary)",
                  backgroundColor: "transparent",
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!noteContent.trim()}
                className="inline-flex h-8 items-center gap-1.5 px-3.5 text-xs font-semibold control-radius disabled:opacity-45"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Save to Timeline
              </button>
            </div>
          </form>
        )}

        {/* Search + Filter Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search
              className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: "var(--fg-muted)" }}
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search timeline quotes, notes, or verdicts…"
              aria-label="Search timeline"
              className="w-full h-9 pl-8 pr-3 text-xs control-radius"
              style={{
                backgroundColor: "var(--bg-surface-alt)",
                color: "var(--fg-primary)",
                border: "1px solid var(--border-subtle)",
              }}
            />
          </div>

          <div
            className="flex items-center gap-1 overflow-x-auto pb-0.5 sm:pb-0"
            role="group"
            aria-label="Filter timeline events"
          >
            {FILTER_OPTIONS.map((opt) => {
              const active = filter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFilter(opt.id)}
                  className="h-8 px-2.5 text-xs font-medium control-radius whitespace-nowrap shrink-0 transition-colors"
                  style={{
                    backgroundColor: active
                      ? "var(--accent-soft)"
                      : "transparent",
                    color: active ? "var(--accent-text)" : "var(--fg-muted)",
                    border: active
                      ? "1px solid var(--border-strong)"
                      : "1px solid transparent",
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Event List */}
      {filteredEvents.length === 0 ? (
        <div
          className="px-4 py-10 text-center control-radius"
          style={{
            backgroundColor: "var(--bg-surface-alt)",
            border: "1px dashed var(--border-strong)",
          }}
        >
          <Clock
            className="h-6 w-6 mx-auto mb-2 opacity-60"
            style={{ color: "var(--fg-muted)" }}
            aria-hidden="true"
          />
          <p className="text-sm font-medium" style={{ color: "var(--fg-primary)" }}>
            {events.length === 0
              ? "No timeline events recorded yet"
              : "No events match your current filter"}
          </p>
          <p className="text-xs mt-1" style={{ color: "var(--fg-muted)" }}>
            {events.length === 0
              ? "Analyze a brief, append a client reply, lock a baseline, or log a note to build the audit trail."
              : "Try clearing the search query or switching to All Events."}
          </p>
        </div>
      ) : (
        <ol className="relative flex flex-col gap-3">
          {filteredEvents.map((evt) => {
            const Icon = getEventIcon(evt.eventType);
            const sourceBadge = getSourceBadge(evt.source);
            const isLong = evt.content.length > 260;
            const isExpanded = expandedIds.has(evt.id);
            const displayedContent =
              isLong && !isExpanded
                ? `${evt.content.slice(0, 260).trimEnd()}…`
                : evt.content;
            const hasScoreDelta =
              typeof evt.scoreBefore === "number" &&
              typeof evt.scoreAfter === "number";
            const delta = hasScoreDelta
              ? evt.scoreAfter! - evt.scoreBefore!
              : 0;

            return (
              <li
                key={evt.id}
                className="flex gap-3 p-3.5 control-radius"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <div
                  className="h-8 w-8 rounded-full flex items-center justify-center shrink-0 mt-0.5"
                  style={getEventTone(evt.eventType)}
                  aria-hidden="true"
                >
                  <Icon className="h-4 w-4" />
                </div>

                <div className="min-w-0 flex-1 flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span
                        className="text-sm font-semibold"
                        style={{ color: "var(--fg-primary)" }}
                      >
                        {evt.label}
                      </span>
                      <span
                        className="inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap"
                        style={sourceBadge.style}
                      >
                        {sourceBadge.label}
                      </span>
                      {typeof evt.baselineVersion === "number" && (
                        <span
                          className="inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-mono-data font-medium whitespace-nowrap"
                          style={{
                            backgroundColor: "var(--bg-surface-alt)",
                            color: "var(--fg-secondary)",
                            border: "1px solid var(--border-subtle)",
                          }}
                        >
                          v{evt.baselineVersion}
                        </span>
                      )}
                      {evt.verdict && (
                        <span
                          className="inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap"
                          style={{
                            backgroundColor: "var(--bg-surface-alt)",
                            color: "var(--fg-primary)",
                            border: "1px solid var(--border-strong)",
                          }}
                        >
                          {evt.verdict}
                        </span>
                      )}
                    </div>

                    <time
                      dateTime={evt.createdAt}
                      className="text-[11px] font-mono-data tabular-nums whitespace-nowrap"
                      style={{ color: "var(--fg-muted)" }}
                    >
                      {formatTimestamp(evt.createdAt)}
                    </time>
                  </div>

                  {hasScoreDelta && (
                    <div
                      className="inline-flex items-center gap-1.5 text-xs font-mono-data font-semibold tabular-nums"
                      style={{
                        color:
                          delta > 0
                            ? "var(--confirmed-fg)"
                            : delta < 0
                            ? "var(--missing-fg)"
                            : "var(--fg-muted)",
                      }}
                    >
                      <TrendingUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      Clarity score: {evt.scoreBefore}% → {evt.scoreAfter}% (
                      {delta >= 0 ? `+${delta}` : delta}%)
                    </div>
                  )}

                  {evt.content.trim() && (
                    <div className="flex flex-col gap-1">
                      <p
                        className="text-xs leading-relaxed whitespace-pre-wrap break-words px-3 py-2 control-radius"
                        style={{
                          backgroundColor: "var(--bg-surface-alt)",
                          color: "var(--fg-secondary)",
                          border: "1px solid var(--border-subtle)",
                        }}
                      >
                        {displayedContent}
                      </p>
                      {isLong && (
                        <button
                          type="button"
                          onClick={() => toggleExpanded(evt.id)}
                          className="self-start inline-flex items-center gap-1 text-xs font-medium transition-opacity hover:opacity-80"
                          style={{ color: "var(--accent-text)" }}
                        >
                          {isExpanded ? (
                            <>
                              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                              Show less
                            </>
                          ) : (
                            <>
                              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                              Show full message
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
