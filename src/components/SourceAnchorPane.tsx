import { useEffect, useMemo, useRef, useState } from "react";
import {
  Edit3,
  Loader2,
  MessageSquarePlus,
  Quote,
  RotateCcw,
} from "lucide-react";
import type { ExtractedRequirement, VagueTermFlag } from "../types/brief.ts";
import { findQuoteRangeInRaw } from "../lib/quoteValidator.ts";
import { MediaIntakeButtons } from "./MediaIntakeButtons.tsx";

export interface ActiveAnchor {
  id: string;
  quote: string;
  kind: "confirmed" | "unclear" | "vague";
  seq: number;
}

interface SourceAnchorPaneProps {
  rawText: string;
  requirements: ExtractedRequirement[];
  vagueTerms: VagueTermFlag[];
  activeAnchor: ActiveAnchor | null;
  onSelectAnchor: (anchor: ActiveAnchor) => void;
  onReanalyze: (newRawText: string, label?: string) => void;
  onAppendClientReply: (replyText: string) => void;
  isAnalyzing: boolean;
}

interface HighlightSpan {
  start: number;
  end: number;
  id: string;
  quote: string;
  kind: "confirmed" | "unclear" | "vague";
  isActive: boolean;
}

export function SourceAnchorPane({
  rawText,
  requirements,
  vagueTerms,
  activeAnchor,
  onSelectAnchor,
  onReanalyze,
  onAppendClientReply,
  isAnalyzing,
}: SourceAnchorPaneProps) {
  const [mode, setMode] = useState<"view" | "edit" | "reply">("view");
  const [draftText, setDraftText] = useState(rawText);
  const [replyText, setReplyText] = useState("");
  const [mediaError, setMediaError] = useState<string | null>(null);
  const activeMarkRef = useRef<HTMLElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setDraftText(rawText);
  }, [rawText]);

  // Scroll ONLY inside the left pane container (never yank the outer window scroll)
  useEffect(() => {
    if (
      !activeAnchor ||
      !activeMarkRef.current ||
      !scrollContainerRef.current ||
      mode !== "view"
    ) {
      return;
    }
    const container = scrollContainerRef.current;
    if (container.scrollHeight <= container.clientHeight) {
      return;
    }

    const markRect = activeMarkRef.current.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    const padding = 24;
    const isAbove = markRect.top < containerRect.top + padding;
    const isBelow = markRect.bottom > containerRect.bottom - padding;

    if (!isAbove && !isBelow) return;

    const offsetTop = markRect.top - containerRect.top + container.scrollTop;
    const targetTop =
      offsetTop - container.clientHeight / 2 + markRect.height / 2;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    container.scrollTo({
      top: Math.max(0, targetTop),
      behavior: prefersReduced ? "auto" : "smooth",
    });
  }, [activeAnchor, mode]);

  const segments = useMemo(() => {
    const candidates: HighlightSpan[] = [];

    if (activeAnchor && activeAnchor.quote.trim()) {
      const range = findQuoteRangeInRaw(rawText, activeAnchor.quote);
      if (range) {
        candidates.push({
          ...range,
          id: activeAnchor.id,
          quote: activeAnchor.quote,
          kind: activeAnchor.kind,
          isActive: true,
        });
      }
    }

    for (const req of requirements) {
      if (req.status === "Missing" || !req.exactQuote || req.quoteVerified === false) {
        continue;
      }
      const range = findQuoteRangeInRaw(rawText, req.exactQuote);
      if (range) {
        candidates.push({
          ...range,
          id: req.id,
          quote: req.exactQuote,
          kind: req.status === "Confirmed" ? "confirmed" : "unclear",
          isActive: activeAnchor?.id === req.id,
        });
      }
    }

    for (let i = 0; i < vagueTerms.length; i++) {
      const vt = vagueTerms[i];
      const range =
        findQuoteRangeInRaw(rawText, vt.term) ??
        findQuoteRangeInRaw(rawText, vt.exactQuote);
      if (range) {
        const vid = `vague-${i}`;
        candidates.push({
          ...range,
          id: vid,
          quote: rawText.slice(range.start, range.end),
          kind: "vague",
          isActive: activeAnchor?.id === vid,
        });
      }
    }

    const ordered = [...candidates].sort((a, b) => {
      if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
      const lenDiff = a.end - a.start - (b.end - b.start);
      if (lenDiff !== 0) return lenDiff;
      return a.start - b.start;
    });

    const chosen: HighlightSpan[] = [];
    for (const span of ordered) {
      const overlaps = chosen.some(
        (existing) => span.start < existing.end && span.end > existing.start
      );
      if (!overlaps) chosen.push(span);
    }

    chosen.sort((a, b) => a.start - b.start);

    const out: Array<
      | { type: "text"; text: string; key: string }
      | { type: "mark"; text: string; span: HighlightSpan; key: string }
    > = [];

    let cursor = 0;
    for (const span of chosen) {
      if (span.start > cursor) {
        out.push({
          type: "text",
          text: rawText.slice(cursor, span.start),
          key: `t-${cursor}`,
        });
      }
      out.push({
        type: "mark",
        text: rawText.slice(span.start, span.end),
        span,
        key: `m-${span.id}-${span.start}`,
      });
      cursor = span.end;
    }

    if (cursor < rawText.length) {
      out.push({
        type: "text",
        text: rawText.slice(cursor),
        key: `t-${cursor}`,
      });
    }

    return out;
  }, [rawText, requirements, vagueTerms, activeAnchor]);

  const draftTooShort = draftText.trim().length < 15;
  const replyTooShort = replyText.trim().length < 5;

  return (
    <aside
      aria-label="Pinned source client message"
      className="surface-card flex flex-col overflow-hidden lg:sticky lg:top-[4.5rem] lg:max-h-[calc(100vh-6rem)]"
    >
      {/* Pane Header */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-surface-alt)",
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Quote
            className="h-4 w-4 shrink-0"
            style={{ color: "var(--accent-text)" }}
            aria-hidden="true"
          />
          <h2
            className="text-sm font-semibold truncate"
            style={{ color: "var(--fg-primary)" }}
          >
            Source Anchor
          </h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setMediaError(null);
              setMode(mode === "reply" ? "view" : "reply");
            }}
            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold control-radius whitespace-nowrap shrink-0 transition-colors duration-150"
            style={{
              backgroundColor:
                mode === "reply" ? "var(--accent)" : "var(--accent-soft)",
              color: mode === "reply" ? "var(--accent-fg)" : "var(--accent-text)",
              border: "1px solid var(--border-subtle)",
            }}
          >
            <MessageSquarePlus className="h-3 w-3 shrink-0" aria-hidden="true" />
            {mode === "reply" ? "Close" : "Client Reply"}
          </button>

          <button
            type="button"
            onClick={() => {
              setMediaError(null);
              if (mode === "edit") {
                setDraftText(rawText);
                setMode("view");
              } else {
                setMode("edit");
              }
            }}
            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium control-radius whitespace-nowrap shrink-0 transition-colors duration-150"
            style={{
              color: "var(--fg-secondary)",
              backgroundColor: "var(--bg-surface)",
              border: "1px solid var(--border-subtle)",
            }}
          >
            {mode === "edit" ? (
              <>
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                Cancel
              </>
            ) : (
              <>
                <Edit3 className="h-3 w-3" aria-hidden="true" />
                Edit
              </>
            )}
          </button>
        </div>
      </div>

      {/* Pane Body */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto pane-scroll p-4 sm:p-5"
      >
        {mode === "reply" ? (
          <div className="flex flex-col gap-3">
            <div>
              <h3
                className="text-sm font-semibold"
                style={{ color: "var(--fg-primary)" }}
              >
                Client Reply Loop (Re-Audit)
              </h3>
              <p
                className="mt-1 text-xs leading-relaxed"
                style={{ color: "var(--fg-muted)" }}
              >
                Paste the client’s answers to your P0/P1 questions (or import a
                WhatsApp screenshot / voice note). BriefReady appends it to the
                source thread and recalculates your Clarity Score live.
              </p>
            </div>

            <textarea
              id="client-reply-textarea"
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              rows={6}
              placeholder="e.g. Budget is $4,500, 5 pages total (Home, About, Services, Gallery, Contact), launch by Feb 10, and we'll provide photos and logo next Monday."
              className="w-full resize-y px-3 py-2.5 text-sm leading-relaxed control-radius"
              style={{
                backgroundColor: "var(--bg-surface-alt)",
                color: "var(--fg-primary)",
                border: "1px solid var(--border-strong)",
              }}
            />

            <MediaIntakeButtons
              compact
              disabled={isAnalyzing}
              onExtracted={(text) => {
                setReplyText((prev) => (prev.trim() ? `${prev.trim()}\n${text}` : text));
                setMediaError(null);
              }}
              onError={(msg) => setMediaError(msg || null)}
            />

            {mediaError && (
              <p
                className="rounded px-2.5 py-1.5 text-xs font-medium"
                role="alert"
                style={{
                  backgroundColor: "var(--missing-bg)",
                  color: "var(--missing-fg)",
                  border: "1px solid var(--missing-border)",
                }}
              >
                {mediaError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setReplyText("");
                  setMode("view");
                }}
                className="px-3 py-1.5 text-xs font-medium control-radius"
                style={{ color: "var(--fg-muted)" }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={replyTooShort || isAnalyzing}
                onClick={() => {
                  onAppendClientReply(replyText.trim());
                  setReplyText("");
                  setMode("view");
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold control-radius whitespace-nowrap shrink-0 disabled:opacity-45"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                {isAnalyzing && (
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    aria-hidden="true"
                  />
                )}
                Append & Re-Audit
              </button>
            </div>
          </div>
        ) : mode === "edit" ? (
          <div className="flex flex-col gap-3">
            <label
              htmlFor="source-edit-textarea"
              className="text-xs font-medium"
              style={{ color: "var(--fg-muted)" }}
            >
              Update the client message and re-run the scope audit:
            </label>
            <textarea
              id="source-edit-textarea"
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              rows={9}
              className="w-full resize-y px-3 py-2.5 text-sm leading-relaxed control-radius"
              style={{
                backgroundColor: "var(--bg-surface-alt)",
                color: "var(--fg-primary)",
                border: "1px solid var(--border-strong)",
              }}
            />
            <div className="flex items-center justify-between gap-2">
              <span
                className="font-mono-data text-xs tabular-nums"
                style={{ color: "var(--fg-muted)" }}
              >
                {draftText.trim().length} chars
              </span>
              <button
                type="button"
                disabled={draftTooShort || isAnalyzing}
                onClick={() => {
                  onReanalyze(draftText, "Source edited");
                  setMode("view");
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold control-radius whitespace-nowrap shrink-0 disabled:opacity-45"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                {isAnalyzing && (
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    aria-hidden="true"
                  />
                )}
                Re-analyze Request
              </button>
            </div>
          </div>
        ) : (
          <div
            className="whitespace-pre-wrap text-sm sm:text-[15px] leading-[1.85]"
            style={{ color: "var(--fg-primary)" }}
          >
            {segments.map((seg) => {
              if (seg.type === "text") {
                return <span key={seg.key}>{seg.text}</span>;
              }
              const { span } = seg;
              const bgVar =
                span.kind === "confirmed"
                  ? span.isActive
                    ? "var(--mark-confirmed-active)"
                    : "var(--mark-confirmed)"
                  : span.kind === "unclear"
                  ? span.isActive
                    ? "var(--mark-unclear-active)"
                    : "var(--mark-unclear)"
                  : span.isActive
                  ? "var(--mark-vague-active)"
                  : "var(--mark-vague)";

              return (
                <mark
                  key={seg.key}
                  ref={span.isActive ? activeMarkRef : undefined}
                  onClick={() =>
                    onSelectAnchor({
                      id: span.id,
                      quote: span.quote,
                      kind: span.kind,
                      seq: Date.now(),
                    })
                  }
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelectAnchor({
                        id: span.id,
                        quote: span.quote,
                        kind: span.kind,
                        seq: Date.now(),
                      });
                    }
                  }}
                  title={`Linked ${span.kind} quote`}
                  className={`cursor-pointer rounded-[3px] px-0.5 transition-colors duration-150 ${
                    span.isActive ? "source-mark-active font-medium" : ""
                  }`}
                  style={{
                    backgroundColor: bgVar,
                    color: "var(--fg-primary)",
                  }}
                >
                  {seg.text}
                </mark>
              );
            })}
          </div>
        )}
      </div>

      {/* Pane Footer Legend */}
      {mode === "view" && (
        <div
          className="px-4 py-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-xs"
          style={{
            borderColor: "var(--border-subtle)",
            color: "var(--fg-muted)",
          }}
        >
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-[2px]"
                style={{ backgroundColor: "var(--mark-confirmed-active)" }}
                aria-hidden="true"
              />
              Confirmed
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-[2px]"
                style={{ backgroundColor: "var(--mark-unclear-active)" }}
                aria-hidden="true"
              />
              Unclear
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-[2px]"
                style={{ backgroundColor: "var(--mark-vague-active)" }}
                aria-hidden="true"
              />
              Vague term
            </span>
          </div>
          <span className="font-mono-data tabular-nums">
            {rawText.length} chars
          </span>
        </div>
      )}
    </aside>
  );
}
