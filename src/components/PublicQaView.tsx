import { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Send,
  ShieldCheck,
} from "lucide-react";
import type { QaShareDoc, QaShareItem } from "../types/brief.ts";
import { getQaShare, submitQaShareAnswers } from "../lib/firestoreRepo.ts";
import { PriorityBadge } from "./StatusBadges.tsx";

interface PublicQaViewProps {
  shareId: string;
}

function formatDateTime(iso?: string): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleString(undefined, {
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

export function PublicQaView({ shareId }: PublicQaViewProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [share, setShare] = useState<QaShareDoc | null>(null);
  const [answers, setAnswers] = useState<QaShareItem[]>([]);
  const [clientName, setClientName] = useState("");
  const [clientNote, setClientNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    getQaShare(shareId)
      .then((doc) => {
        if (!active) return;
        if (!doc) {
          setError(
            "This clarification link could not be found or may have expired."
          );
          setShare(null);
        } else {
          setShare(doc);
          setAnswers(doc.questions);
          setClientName(doc.clientName || "");
          setClientNote(doc.clientNote || "");
        }
      })
      .catch(() => {
        if (!active) return;
        setError(
          "We could not load this Q&A form. Please verify the link is complete."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [shareId]);

  const handleAnswerChange = (id: string, value: string) => {
    setAnswers((prev) =>
      prev.map((item) => (item.id === id ? { ...item, answer: value } : item))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!share || share.status === "submitted") return;

    const hasAnyAnswer =
      answers.some((q) => q.answer.trim().length > 0) ||
      clientNote.trim().length > 0;
    if (!hasAnyAnswer) {
      setSubmitError(
        "Please answer at least one question or add a note before submitting."
      );
      return;
    }

    setSubmitError(null);
    setSubmitting(true);
    try {
      await submitQaShareAnswers(shareId, answers, clientName, clientNote);
      setShare({
        ...share,
        questions: answers.map((q) => ({ ...q, answer: q.answer.trim() })),
        status: "submitted",
        clientName: clientName.trim(),
        clientNote: clientNote.trim(),
        submittedAt: new Date().toISOString(),
      });
    } catch {
      setSubmitError(
        "Unable to submit your answers. This link may have already been submitted."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{
        backgroundColor: "var(--bg-canvas)",
        color: "var(--fg-primary)",
      }}
    >
      {/* Minimal Branded Bar */}
      <header
        className="h-14 border-b flex items-center justify-between px-4 sm:px-6"
        style={{
          backgroundColor: "var(--bg-header)",
          borderColor: "var(--border-header)",
          color: "var(--fg-header)",
        }}
      >
        <div className="flex items-center gap-2.5">
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect
              x="2"
              y="2"
              width="20"
              height="20"
              rx="4"
              fill="var(--accent)"
            />
            <path
              d="M7 8.5h10M7 12h6.5M7 15.5h4.5"
              stroke="var(--accent-fg)"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <circle cx="16.5" cy="15.5" r="1.75" fill="var(--accent-fg)" />
          </svg>
          <span className="font-display text-base font-bold tracking-tight">
            BriefReady
          </span>
        </div>
        <span
          className="text-xs font-medium inline-flex items-center gap-1.5 opacity-85"
        >
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          No account required
        </span>
      </header>

      <main className="flex-1 mx-auto w-full max-w-2xl px-4 sm:px-6 py-8 sm:py-10">
        {loading ? (
          <div
            className="surface-card p-10 flex flex-col items-center justify-center gap-3 text-sm"
            style={{ color: "var(--fg-muted)" }}
          >
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            Loading clarification questions…
          </div>
        ) : error || !share ? (
          <div
            className="surface-card p-8 flex flex-col items-center text-center gap-3"
          >
            <AlertCircle
              className="h-8 w-8"
              style={{ color: "var(--missing-fg)" }}
              aria-hidden="true"
            />
            <h1
              className="font-display text-lg font-bold"
              style={{ color: "var(--fg-primary)" }}
            >
              Link unavailable
            </h1>
            <p className="text-sm max-w-md" style={{ color: "var(--fg-secondary)" }}>
              {error}
            </p>
            <a
              href="/"
              className="mt-2 inline-flex h-9 items-center px-4 text-xs font-semibold control-radius"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              Go to BriefReady
            </a>
          </div>
        ) : share.status === "submitted" ? (
          <div className="surface-card p-6 sm:p-8 flex flex-col gap-6">
            <div
              className="p-4 control-radius flex items-start gap-3"
              style={{
                backgroundColor: "var(--confirmed-bg)",
                border: "1px solid var(--confirmed-border)",
                color: "var(--confirmed-fg)",
              }}
            >
              <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h1 className="text-base font-bold">Answers received</h1>
                <p className="text-xs mt-1 leading-relaxed">
                  Thank you{share.clientName ? `, ${share.clientName}` : ""}. Your
                  responses have been locked for{" "}
                  <strong>{share.freelancerName}</strong>
                  {share.submittedAt
                    ? ` on ${formatDateTime(share.submittedAt)}`
                    : ""}
                  . You can safely close this page.
                </p>
              </div>
            </div>

            <div>
              <h2
                className="font-display text-lg font-bold"
                style={{ color: "var(--fg-primary)" }}
              >
                {share.briefTitle}
              </h2>
              <p className="text-xs mt-0.5" style={{ color: "var(--fg-muted)" }}>
                Submitted clarification receipt
              </p>
            </div>

            <ol className="flex flex-col gap-4 border-t pt-4 border-[var(--border-subtle)]">
              {share.questions.map((q, idx) => (
                <li key={q.id} className="flex flex-col gap-1.5">
                  <div className="flex items-start gap-2">
                    <span
                      className="font-mono-data text-xs font-semibold mt-0.5"
                      style={{ color: "var(--fg-muted)" }}
                    >
                      {idx + 1}.
                    </span>
                    <PriorityBadge priority={q.priority} />
                    <p
                      className="text-sm font-semibold flex-1"
                      style={{ color: "var(--fg-primary)" }}
                    >
                      {q.question}
                    </p>
                  </div>
                  <div
                    className="ml-6 px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap control-radius"
                    style={{
                      backgroundColor: "var(--bg-surface-alt)",
                      color: q.answer.trim()
                        ? "var(--fg-primary)"
                        : "var(--fg-muted)",
                      border: "1px solid var(--border-subtle)",
                    }}
                  >
                    {q.answer.trim() || "No answer provided"}
                  </div>
                </li>
              ))}
            </ol>

            {share.clientNote.trim() && (
              <div className="border-t pt-4 border-[var(--border-subtle)]">
                <h3
                  className="text-xs font-semibold mb-1.5"
                  style={{ color: "var(--fg-muted)" }}
                >
                  Additional Notes
                </h3>
                <p
                  className="px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap control-radius"
                  style={{
                    backgroundColor: "var(--bg-surface-alt)",
                    color: "var(--fg-primary)",
                    border: "1px solid var(--border-subtle)",
                  }}
                >
                  {share.clientNote}
                </p>
              </div>
            )}
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="surface-card p-6 sm:p-8 flex flex-col gap-6"
          >
            <div className="border-b pb-4 border-[var(--border-subtle)]">
              <p
                className="text-xs font-semibold uppercase tracking-wide"
                style={{ color: "var(--accent-text)" }}
              >
                Quick Scope Clarification
              </p>
              <h1
                className="font-display text-xl sm:text-2xl font-bold mt-1"
                style={{ color: "var(--fg-primary)" }}
              >
                {share.briefTitle}
              </h1>
              <p
                className="text-sm mt-1.5 leading-relaxed"
                style={{ color: "var(--fg-secondary)" }}
              >
                <strong>{share.freelancerName}</strong> shared{" "}
                {share.questions.length} quick question
                {share.questions.length === 1 ? "" : "s"} to finalize the project
                scope and give you an accurate quote. Your answers lock on submit.
              </p>
            </div>

            <div>
              <label
                htmlFor="qa-client-name"
                className="block text-xs font-semibold mb-1.5"
                style={{ color: "var(--fg-secondary)" }}
              >
                Your name (optional)
              </label>
              <input
                id="qa-client-name"
                type="text"
                maxLength={120}
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="e.g., Priya Nair"
                className="w-full h-10 px-3 text-sm control-radius"
                style={{
                  backgroundColor: "var(--bg-surface-alt)",
                  color: "var(--fg-primary)",
                  border: "1px solid var(--border-subtle)",
                }}
              />
            </div>

            <ol className="flex flex-col gap-5">
              {answers.map((q, idx) => (
                <li key={q.id} className="flex flex-col gap-2">
                  <label
                    htmlFor={`qa-answer-${q.id}`}
                    className="flex flex-wrap items-start gap-2 text-sm font-semibold leading-snug"
                    style={{ color: "var(--fg-primary)" }}
                  >
                    <span
                      className="font-mono-data text-xs mt-0.5"
                      style={{ color: "var(--fg-muted)" }}
                    >
                      {idx + 1}.
                    </span>
                    <PriorityBadge priority={q.priority} />
                    <span className="flex-1 min-w-[180px]">{q.question}</span>
                  </label>
                  <textarea
                    id={`qa-answer-${q.id}`}
                    rows={3}
                    maxLength={2000}
                    value={q.answer}
                    onChange={(e) => handleAnswerChange(q.id, e.target.value)}
                    placeholder="Type your answer here…"
                    className="w-full resize-y px-3.5 py-2.5 text-sm leading-relaxed control-radius"
                    style={{
                      backgroundColor: "var(--bg-surface-alt)",
                      color: "var(--fg-primary)",
                      border: "1px solid var(--border-strong)",
                    }}
                  />
                </li>
              ))}
            </ol>

            <div>
              <label
                htmlFor="qa-client-note"
                className="block text-xs font-semibold mb-1.5"
                style={{ color: "var(--fg-secondary)" }}
              >
                Anything else to add? (optional)
              </label>
              <textarea
                id="qa-client-note"
                rows={3}
                maxLength={2000}
                value={clientNote}
                onChange={(e) => setClientNote(e.target.value)}
                placeholder="Share extra context, deadlines, or links to reference sites…"
                className="w-full resize-y px-3.5 py-2.5 text-sm leading-relaxed control-radius"
                style={{
                  backgroundColor: "var(--bg-surface-alt)",
                  color: "var(--fg-primary)",
                  border: "1px solid var(--border-subtle)",
                }}
              />
            </div>

            {submitError && (
              <div
                role="alert"
                className="p-3 control-radius text-xs font-medium flex items-start gap-2"
                style={{
                  backgroundColor: "var(--missing-bg)",
                  color: "var(--missing-fg)",
                  border: "1px solid var(--missing-border)",
                }}
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                {submitError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
              <p className="text-xs" style={{ color: "var(--fg-muted)" }}>
                Single-use link — replies cannot be edited after submission.
              </p>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex h-10 items-center gap-2 px-5 text-sm font-semibold control-radius whitespace-nowrap transition-opacity hover:opacity-90 disabled:opacity-50"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Submitting…
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" aria-hidden="true" />
                    Submit Answers
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}
