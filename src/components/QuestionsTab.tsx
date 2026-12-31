import { useState } from "react";
import {
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Link2,
  Loader2,
  Mail,
  MessageCircle,
  Plus,
  Trash2,
} from "lucide-react";
import type {
  ClientQuestion,
  QaShareDoc,
  QuestionPriority,
} from "../types/brief.ts";
import {
  formatQuestionsForEmail,
  formatQuestionsForWhatsApp,
} from "../lib/exportFormatters.ts";
import { PRIORITY_LABELS, PriorityBadge } from "./StatusBadges.tsx";

interface QuestionsTabProps {
  title: string;
  questions: ClientQuestion[];
  onChangeQuestions: (next: ClientQuestion[]) => void;
  onCopy: (text: string, label: string) => void;
  activeQaShare: QaShareDoc | null;
  isCreatingShare: boolean;
  isAnalyzing: boolean;
  onCreateShareLink: () => void;
  onImportShareAnswers: (share: QaShareDoc) => void;
}

const PRIORITY_ORDER: QuestionPriority[] = ["P0", "P1", "P2"];

const PRIORITY_HINTS: Record<QuestionPriority, string> = {
  P0: "Must be answered before you can quote accurately.",
  P1: "Directly affects scope boundaries, features, or schedule.",
  P2: "Helpful preferences that can be finalized after kickoff.",
};

export function QuestionsTab({
  title,
  questions,
  onChangeQuestions,
  onCopy,
  activeQaShare,
  isCreatingShare,
  isAnalyzing,
  onCreateShareLink,
  onImportShareAnswers,
}: QuestionsTabProps) {
  const [previewMode, setPreviewMode] = useState<"none" | "whatsapp" | "email">(
    "none"
  );
  const [newPriority, setNewPriority] = useState<QuestionPriority>("P0");
  const [newQuestion, setNewQuestion] = useState("");
  const [newWhy, setNewWhy] = useState("");

  const selectedCount = questions.filter((q) => q.selected).length;

  const updateQuestion = (id: string, patch: Partial<ClientQuestion>) => {
    onChangeQuestions(
      questions.map((q) => (q.id === id ? { ...q, ...patch } : q))
    );
  };

  const removeQuestion = (id: string) => {
    onChangeQuestions(questions.filter((q) => q.id !== id));
  };

  const handleAddQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    const qText = newQuestion.trim();
    if (!qText) return;
    onChangeQuestions([
      ...questions,
      {
        id: `q-${Date.now()}`,
        priority: newPriority,
        question: qText,
        whyItMatters: newWhy.trim(),
        selected: newPriority === "P0" || newPriority === "P1",
      },
    ]);
    setNewQuestion("");
    setNewWhy("");
  };

  const whatsappText = formatQuestionsForWhatsApp(title, questions);
  const emailText = formatQuestionsForEmail(title, questions);

  return (
    <div className="flex flex-col gap-6">
      {/* Header + Copy Actions */}
      <div className="flex flex-col gap-3 pb-3 border-b border-[var(--border-subtle)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2
              className="text-base font-bold"
              style={{ color: "var(--fg-primary)" }}
            >
              Client Clarification Questions
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--fg-muted)" }}>
              <span className="font-mono-data font-semibold tabular-nums">
                {selectedCount}
              </span>{" "}
              of{" "}
              <span className="font-mono-data tabular-nums">
                {questions.length}
              </span>{" "}
              selected (P0 &amp; P1 checked by default). Edit any question
              inline.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={selectedCount === 0 || isCreatingShare}
              onClick={onCreateShareLink}
              className="inline-flex h-9 items-center gap-1.5 px-3 text-xs font-semibold control-radius whitespace-nowrap shrink-0 transition-opacity duration-150 hover:opacity-90 disabled:opacity-45"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
              title="Generate a zero-login link where the client can answer directly"
            >
              {isCreatingShare ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
              ) : (
                <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              Share Q&amp;A Link
            </button>

            <button
              type="button"
              disabled={selectedCount === 0}
              onClick={() => onCopy(whatsappText, "Copied for WhatsApp!")}
              className="inline-flex h-9 items-center gap-1.5 px-3 text-xs font-semibold control-radius whitespace-nowrap shrink-0 transition-colors duration-150 disabled:opacity-45"
              style={{
                backgroundColor: "var(--bg-surface-alt)",
                color: "var(--fg-primary)",
                border: "1px solid var(--border-strong)",
              }}
            >
              <MessageCircle
                className="h-3.5 w-3.5 shrink-0"
                aria-hidden="true"
              />
              WhatsApp
            </button>

            <button
              type="button"
              disabled={selectedCount === 0}
              onClick={() => onCopy(emailText, "Copied for Email!")}
              className="inline-flex h-9 items-center gap-1.5 px-3 text-xs font-semibold control-radius whitespace-nowrap shrink-0 transition-colors duration-150 disabled:opacity-45"
              style={{
                backgroundColor: "var(--bg-surface-alt)",
                color: "var(--fg-primary)",
                border: "1px solid var(--border-strong)",
              }}
            >
              <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Email
            </button>
          </div>
        </div>

        {/* Active Shareable Q&A Status Banner */}
        {activeQaShare && (
          <div
            className="p-3 control-radius flex flex-wrap items-center justify-between gap-3 text-xs"
            style={
              activeQaShare.status === "submitted" && !activeQaShare.importedToBrief
                ? {
                    backgroundColor: "var(--confirmed-bg)",
                    color: "var(--confirmed-fg)",
                    border: "1px solid var(--confirmed-border)",
                  }
                : {
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--fg-primary)",
                    border: "1px solid var(--border-strong)",
                  }
            }
          >
            <div className="flex items-start gap-2 min-w-0">
              {activeQaShare.status === "submitted" ? (
                <CheckCircle2
                  className="h-4 w-4 shrink-0 mt-0.5"
                  style={{ color: "var(--confirmed-fg)" }}
                  aria-hidden="true"
                />
              ) : (
                <Link2
                  className="h-4 w-4 shrink-0 mt-0.5"
                  style={{ color: "var(--accent-text)" }}
                  aria-hidden="true"
                />
              )}
              <div className="min-w-0">
                <div className="font-semibold">
                  {activeQaShare.status === "open"
                    ? "Active Q&A link — awaiting client reply"
                    : activeQaShare.importedToBrief
                    ? `Client answers imported${
                        activeQaShare.clientName
                          ? ` from ${activeQaShare.clientName}`
                          : ""
                      }`
                    : `Client replied${
                        activeQaShare.clientName
                          ? ` (${activeQaShare.clientName})`
                          : ""
                      } — ready to import & re-audit`}
                </div>
                <div className="opacity-80 mt-0.5">
                  {activeQaShare.questions.length} question
                  {activeQaShare.questions.length === 1 ? "" : "s"} shared via
                  private zero-login link
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  onCopy(
                    `${window.location.origin}/?qa=${encodeURIComponent(
                      activeQaShare.shareId
                    )}`,
                    "Q&A link copied!"
                  )
                }
                className="inline-flex h-8 items-center gap-1 px-2.5 text-xs font-semibold control-radius whitespace-nowrap"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  color: "var(--fg-primary)",
                  border: "1px solid var(--border-strong)",
                }}
              >
                <Copy className="h-3 w-3 shrink-0" aria-hidden="true" />
                Copy Link
              </button>

              {activeQaShare.status === "submitted" &&
                !activeQaShare.importedToBrief && (
                  <button
                    type="button"
                    disabled={isAnalyzing}
                    onClick={() => onImportShareAnswers(activeQaShare)}
                    className="inline-flex h-8 items-center gap-1 px-3 text-xs font-semibold control-radius whitespace-nowrap transition-opacity hover:opacity-90 disabled:opacity-50"
                    style={{
                      backgroundColor: "var(--confirmed-bar)",
                      color: "#ffffff",
                    }}
                  >
                    {isAnalyzing ? (
                      <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    )}
                    Import &amp; Re-Audit
                  </button>
                )}
            </div>
          </div>
        )}

        {/* Preview toggles */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() =>
              setPreviewMode(previewMode === "whatsapp" ? "none" : "whatsapp")
            }
            className="inline-flex items-center gap-1 px-2 py-1 rounded transition-colors duration-150"
            style={{
              backgroundColor:
                previewMode === "whatsapp"
                  ? "var(--accent-soft)"
                  : "transparent",
              color:
                previewMode === "whatsapp"
                  ? "var(--accent-text)"
                  : "var(--fg-muted)",
            }}
          >
            {previewMode === "whatsapp" ? (
              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Preview WhatsApp
          </button>

          <button
            type="button"
            onClick={() =>
              setPreviewMode(previewMode === "email" ? "none" : "email")
            }
            className="inline-flex items-center gap-1 px-2 py-1 rounded transition-colors duration-150"
            style={{
              backgroundColor:
                previewMode === "email" ? "var(--accent-soft)" : "transparent",
              color:
                previewMode === "email"
                  ? "var(--accent-text)"
                  : "var(--fg-muted)",
            }}
          >
            {previewMode === "email" ? (
              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Preview Email
          </button>
        </div>

        {previewMode !== "none" && (
          <pre
            className="whitespace-pre-wrap p-3.5 text-xs leading-relaxed control-radius font-mono-data overflow-x-auto"
            style={{
              backgroundColor: "var(--bg-surface-alt)",
              color: "var(--fg-primary)",
              border: "1px solid var(--border-subtle)",
            }}
          >
            {previewMode === "whatsapp" ? whatsappText : emailText}
          </pre>
        )}
      </div>

      {/* Grouped Questions */}
      <div className="flex flex-col gap-6">
        {PRIORITY_ORDER.map((priority) => {
          const group = questions.filter((q) => q.priority === priority);
          if (group.length === 0) return null;

          return (
            <section
              key={priority}
              aria-labelledby={`group-${priority}`}
            >
              <div className="flex flex-wrap items-center gap-2.5 mb-2">
                <PriorityBadge priority={priority} />
                <h3
                  id={`group-${priority}`}
                  className="text-xs font-medium"
                  style={{ color: "var(--fg-muted)" }}
                >
                  {PRIORITY_HINTS[priority]}
                </h3>
              </div>

              <ul className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
                {group.map((q) => (
                  <li key={q.id} className="flex items-start gap-3 py-3.5">
                    <input
                      type="checkbox"
                      id={`q-check-${q.id}`}
                      checked={q.selected}
                      onChange={(e) =>
                        updateQuestion(q.id, { selected: e.target.checked })
                      }
                      className="mt-1 h-4 w-4 rounded cursor-pointer shrink-0 accent-[var(--accent)]"
                      aria-label={`Include ${PRIORITY_LABELS[q.priority]} question`}
                    />

                    <div className="min-w-0 flex-1 flex flex-col gap-1.5">
                      <textarea
                        rows={2}
                        value={q.question}
                        onChange={(e) =>
                          updateQuestion(q.id, { question: e.target.value })
                        }
                        aria-label="Question text"
                        className="w-full resize-y bg-transparent px-2 py-1 -mx-2 text-sm font-medium leading-relaxed rounded focus:bg-[var(--bg-surface-alt)]"
                        style={{
                          color: q.selected
                            ? "var(--fg-primary)"
                            : "var(--fg-muted)",
                        }}
                      />
                      <input
                        type="text"
                        value={q.whyItMatters}
                        onChange={(e) =>
                          updateQuestion(q.id, { whyItMatters: e.target.value })
                        }
                        placeholder="Why this matters (optional)"
                        aria-label="Why this question matters"
                        className="w-full bg-transparent px-2 py-0.5 -mx-2 text-xs rounded focus:bg-[var(--bg-surface-alt)]"
                        style={{ color: "var(--fg-muted)" }}
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => removeQuestion(q.id)}
                      aria-label="Delete question"
                      className="mt-0.5 p-1.5 rounded transition-colors duration-150 hover:bg-[var(--missing-bg)] hover:text-[var(--missing-fg)] shrink-0"
                      style={{ color: "var(--fg-muted)" }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      {/* Add Custom Question */}
      <form
        onSubmit={handleAddQuestion}
        className="pt-4 border-t border-[var(--border-subtle)] flex flex-col gap-2.5"
      >
        <h3
          className="text-sm font-semibold"
          style={{ color: "var(--fg-primary)" }}
        >
          Add custom question
        </h3>
        <div className="flex flex-col sm:flex-row gap-2">
          <select
            value={newPriority}
            onChange={(e) => setNewPriority(e.target.value as QuestionPriority)}
            aria-label="Question priority"
            className="h-9 px-2.5 text-xs font-medium control-radius shrink-0"
            style={{
              backgroundColor: "var(--bg-surface)",
              color: "var(--fg-primary)",
              border: "1px solid var(--border-subtle)",
            }}
          >
            <option value="P0">P0 Blocker</option>
            <option value="P1">P1 Scope</option>
            <option value="P2">P2 Optional</option>
          </select>
          <input
            type="text"
            value={newQuestion}
            onChange={(e) => setNewQuestion(e.target.value)}
            placeholder="Write a clarification question for the client…"
            aria-label="New clarification question"
            className="flex-1 min-w-0 h-9 px-3 text-sm control-radius"
            style={{
              backgroundColor: "var(--bg-surface-alt)",
              color: "var(--fg-primary)",
              border: "1px solid var(--border-subtle)",
            }}
          />
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={newWhy}
            onChange={(e) => setNewWhy(e.target.value)}
            placeholder="Why it matters for scope, timeline, or cost (optional)"
            aria-label="Reason new question matters"
            className="flex-1 min-w-0 h-9 px-3 text-xs control-radius"
            style={{
              backgroundColor: "var(--bg-surface-alt)",
              color: "var(--fg-primary)",
              border: "1px solid var(--border-subtle)",
            }}
          />
          <button
            type="submit"
            disabled={!newQuestion.trim()}
            className="inline-flex h-9 items-center justify-center gap-1.5 px-4 text-xs font-semibold control-radius whitespace-nowrap shrink-0 disabled:opacity-45"
            style={{
              backgroundColor: "var(--bg-surface-alt)",
              color: "var(--fg-primary)",
              border: "1px solid var(--border-strong)",
            }}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add Question
          </button>
        </div>
      </form>
    </div>
  );
}
