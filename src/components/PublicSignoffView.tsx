import { useEffect, useState } from "react";
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  FileCheck2,
  Loader2,
  Printer,
  ShieldCheck,
} from "lucide-react";
import type { SignoffReceiptDoc } from "../types/brief.ts";
import {
  confirmSignoffReceipt,
  getSignoffReceipt,
} from "../lib/firestoreRepo.ts";

interface PublicSignoffViewProps {
  receiptId: string;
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

export function PublicSignoffView({ receiptId }: PublicSignoffViewProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<SignoffReceiptDoc | null>(null);
  const [signedName, setSignedName] = useState("");
  const [company, setCompany] = useState("");
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    getSignoffReceipt(receiptId)
      .then((doc) => {
        if (!active) return;
        if (!doc) {
          setError(
            "This scope sign-off receipt could not be found or may have expired."
          );
          setReceipt(null);
        } else {
          setReceipt(doc);
        }
      })
      .catch(() => {
        if (!active) return;
        setError(
          "We could not load this scope receipt. Please verify the link is complete."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [receiptId]);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receipt || receipt.status === "confirmed") return;
    if (signedName.trim().length < 2) {
      setSubmitError("Please enter your full name (at least 2 characters).");
      return;
    }

    setSubmitError(null);
    setSubmitting(true);
    try {
      await confirmSignoffReceipt(receiptId, signedName, company, comment);
      setReceipt({
        ...receipt,
        status: "confirmed",
        clientSignedName: signedName.trim(),
        clientCompany: company.trim(),
        clientComment: comment.trim(),
        confirmedAt: new Date().toISOString(),
      });
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : "Unable to confirm scope. This receipt may already be confirmed."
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
      {/* Top Action Bar (hidden on print) */}
      <header
        className="no-print h-14 border-b flex items-center justify-between gap-3 px-4 sm:px-6"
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

        <div className="flex items-center gap-3">
          <span className="hidden sm:inline-flex items-center gap-1.5 text-xs opacity-85">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Scope Sign-Off Receipt
          </span>
          {receipt && (
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex h-8 items-center gap-1.5 px-3 text-xs font-semibold control-radius whitespace-nowrap transition-opacity hover:opacity-90"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              Print / Save PDF
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-3xl px-4 sm:px-6 py-8 sm:py-10 print:p-0 print:max-w-none">
        {loading ? (
          <div
            className="surface-card p-10 flex flex-col items-center justify-center gap-3 text-sm"
            style={{ color: "var(--fg-muted)" }}
          >
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            Loading scope receipt…
          </div>
        ) : error || !receipt ? (
          <div className="surface-card p-8 flex flex-col items-center text-center gap-3">
            <AlertCircle
              className="h-8 w-8"
              style={{ color: "var(--missing-fg)" }}
              aria-hidden="true"
            />
            <h1
              className="font-display text-lg font-bold"
              style={{ color: "var(--fg-primary)" }}
            >
              Receipt unavailable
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
        ) : (
          <article className="print-receipt surface-card p-6 sm:p-10 flex flex-col gap-6">
            {/* Document Header */}
            <div className="flex flex-wrap items-start justify-between gap-4 border-b pb-5 border-[var(--border-strong)]">
              <div className="min-w-0">
                <p
                  className="text-xs font-semibold uppercase tracking-wider"
                  style={{ color: "var(--accent-text)" }}
                >
                  One-Page Scope Sign-Off Receipt
                </p>
                <h1
                  className="font-display text-2xl sm:text-3xl font-bold mt-1 leading-tight"
                  style={{ color: "var(--fg-primary)" }}
                >
                  {receipt.briefTitle}
                </h1>
                <p className="text-xs mt-2" style={{ color: "var(--fg-muted)" }}>
                  Prepared by <strong>{receipt.freelancerName}</strong> · Created{" "}
                  {formatDateTime(receipt.createdAt)}
                </p>
              </div>

              <div className="flex flex-col items-start sm:items-end gap-1.5 shrink-0">
                <span
                  className="inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-semibold font-mono-data"
                  style={{
                    backgroundColor: "var(--bg-surface-alt)",
                    color: "var(--fg-primary)",
                    border: "1px solid var(--border-strong)",
                  }}
                >
                  Baseline v{receipt.baselineVersion}
                </span>
                <span
                  className="text-xs font-mono-data tabular-nums"
                  style={{ color: "var(--fg-muted)" }}
                >
                  Clarity score: <strong>{receipt.clarityScore}%</strong>
                </span>
              </div>
            </div>

            {/* Key Agreement Grid */}
            <section className="print-avoid-break grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div
                className="p-3.5 control-radius"
                style={{
                  backgroundColor: "var(--bg-surface-alt)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <h2
                  className="text-[11px] font-semibold uppercase tracking-wide mb-1"
                  style={{ color: "var(--fg-muted)" }}
                >
                  Project Goal
                </h2>
                <p
                  className="text-sm leading-relaxed"
                  style={{ color: "var(--fg-primary)" }}
                >
                  {receipt.projectGoal}
                </p>
              </div>

              <div
                className="p-3.5 control-radius"
                style={{
                  backgroundColor: "var(--bg-surface-alt)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <h2
                  className="text-[11px] font-semibold uppercase tracking-wide mb-1"
                  style={{ color: "var(--fg-muted)" }}
                >
                  Timeline
                </h2>
                <p
                  className="text-sm leading-relaxed"
                  style={{ color: "var(--fg-primary)" }}
                >
                  {receipt.timeline}
                </p>
              </div>

              <div
                className="p-3.5 control-radius"
                style={{
                  backgroundColor: "var(--bg-surface-alt)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <h2
                  className="text-[11px] font-semibold uppercase tracking-wide mb-1"
                  style={{ color: "var(--fg-muted)" }}
                >
                  Content Ownership
                </h2>
                <p
                  className="text-sm leading-relaxed"
                  style={{ color: "var(--fg-primary)" }}
                >
                  {receipt.contentOwnership}
                </p>
              </div>

              <div
                className="p-3.5 control-radius"
                style={{
                  backgroundColor: "var(--bg-surface-alt)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <h2
                  className="text-[11px] font-semibold uppercase tracking-wide mb-1"
                  style={{ color: "var(--fg-muted)" }}
                >
                  Acceptance Criteria
                </h2>
                <p
                  className="text-sm leading-relaxed"
                  style={{ color: "var(--fg-primary)" }}
                >
                  {receipt.acceptanceCriteria}
                </p>
              </div>
            </section>

            {/* Deliverables */}
            <section className="print-avoid-break flex flex-col gap-2">
              <h2
                className="text-sm font-bold flex items-center gap-1.5"
                style={{ color: "var(--fg-primary)" }}
              >
                <FileCheck2
                  className="h-4 w-4"
                  style={{ color: "var(--confirmed-fg)" }}
                  aria-hidden="true"
                />
                Included Deliverables ({receipt.deliverables.length})
              </h2>
              {receipt.deliverables.length === 0 ? (
                <p className="text-xs" style={{ color: "var(--fg-muted)" }}>
                  No deliverables listed in this baseline snapshot.
                </p>
              ) : (
                <ul className="grid grid-cols-1 gap-1.5">
                  {receipt.deliverables.map((item, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 text-sm leading-snug"
                      style={{ color: "var(--fg-secondary)" }}
                    >
                      <CheckCircle2
                        className="h-4 w-4 shrink-0 mt-0.5"
                        style={{ color: "var(--confirmed-fg)" }}
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Explicit Exclusions */}
            <section
              className="print-avoid-break p-4 control-radius flex flex-col gap-2"
              style={{
                backgroundColor: "var(--unclear-bg)",
                border: "1px solid var(--unclear-border)",
              }}
            >
              <h2
                className="text-sm font-bold flex items-center gap-1.5"
                style={{ color: "var(--unclear-fg)" }}
              >
                <Ban className="h-4 w-4 shrink-0" aria-hidden="true" />
                Not Included in This Quote ({receipt.exclusions.length})
              </h2>
              {receipt.exclusions.length === 0 ? (
                <p className="text-xs" style={{ color: "var(--unclear-fg)" }}>
                  No explicit exclusions attached.
                </p>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {receipt.exclusions.map((item, idx) => (
                    <li
                      key={idx}
                      className="text-xs leading-relaxed flex items-start gap-2"
                      style={{ color: "var(--fg-primary)" }}
                    >
                      <span aria-hidden="true" className="font-bold">
                        ×
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Approved Add-ons */}
            {receipt.approvedAddons.length > 0 && (
              <section className="print-avoid-break flex flex-col gap-2">
                <h2
                  className="text-sm font-bold"
                  style={{ color: "var(--fg-primary)" }}
                >
                  Approved Change-Log Add-Ons ({receipt.approvedAddons.length})
                </h2>
                <div className="overflow-x-auto border control-radius border-[var(--border-subtle)]">
                  <table className="w-full text-left text-xs">
                    <thead
                      style={{
                        backgroundColor: "var(--bg-surface-alt)",
                        color: "var(--fg-muted)",
                      }}
                    >
                      <tr>
                        <th className="px-3 py-2 font-semibold">Description</th>
                        <th className="px-3 py-2 font-semibold whitespace-nowrap">
                          Est. Days
                        </th>
                        <th className="px-3 py-2 font-semibold text-right whitespace-nowrap">
                          Cost
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {receipt.approvedAddons.map((addon, idx) => (
                        <tr key={idx}>
                          <td
                            className="px-3 py-2"
                            style={{ color: "var(--fg-primary)" }}
                          >
                            {addon.description}
                          </td>
                          <td
                            className="px-3 py-2 font-mono-data tabular-nums whitespace-nowrap"
                            style={{ color: "var(--fg-secondary)" }}
                          >
                            {addon.days > 0 ? `+${addon.days}d` : "—"}
                          </td>
                          <td
                            className="px-3 py-2 font-mono-data tabular-nums text-right whitespace-nowrap font-semibold"
                            style={{ color: "var(--fg-primary)" }}
                          >
                            {addon.costLabel}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* Confirmation Stamp OR Sign-off Form */}
            <section className="print-avoid-break border-t pt-5 border-[var(--border-strong)]">
              {receipt.status === "confirmed" ? (
                <div
                  className="p-4 sm:p-5 control-radius flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  style={{
                    backgroundColor: "var(--confirmed-bg)",
                    border: "1.5px solid var(--confirmed-border)",
                    color: "var(--confirmed-fg)",
                  }}
                >
                  <div className="flex items-start gap-3">
                    <CheckCircle2
                      className="h-6 w-6 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div>
                      <div className="text-sm font-bold uppercase tracking-wide">
                        Scope Confirmed
                      </div>
                      <p className="text-sm font-semibold mt-1">
                        {receipt.clientSignedName}
                        {receipt.clientCompany
                          ? ` — ${receipt.clientCompany}`
                          : ""}
                      </p>
                      {receipt.clientComment && (
                        <p className="text-xs mt-1.5 italic leading-relaxed opacity-95">
                          “{receipt.clientComment}”
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="text-xs font-mono-data sm:text-right shrink-0 opacity-90">
                    <div>Signed electronically</div>
                    <div className="font-semibold mt-0.5">
                      {formatDateTime(receipt.confirmedAt)}
                    </div>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleConfirm} className="no-print flex flex-col gap-4">
                  <div>
                    <h2
                      className="text-sm font-bold"
                      style={{ color: "var(--fg-primary)" }}
                    >
                      Client Confirmation
                    </h2>
                    <p
                      className="text-xs mt-0.5"
                      style={{ color: "var(--fg-muted)" }}
                    >
                      By confirming below, you acknowledge the deliverables,
                      timeline, and exclusions listed above as the starting
                      baseline for this project.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="signoff-name"
                        className="block text-xs font-semibold mb-1"
                        style={{ color: "var(--fg-secondary)" }}
                      >
                        Full name <span style={{ color: "var(--missing-fg)" }}>*</span>
                      </label>
                      <input
                        id="signoff-name"
                        type="text"
                        required
                        minLength={2}
                        maxLength={120}
                        value={signedName}
                        onChange={(e) => setSignedName(e.target.value)}
                        placeholder="Type your full name"
                        className="w-full h-10 px-3 text-sm control-radius"
                        style={{
                          backgroundColor: "var(--bg-surface-alt)",
                          color: "var(--fg-primary)",
                          border: "1px solid var(--border-strong)",
                        }}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="signoff-company"
                        className="block text-xs font-semibold mb-1"
                        style={{ color: "var(--fg-secondary)" }}
                      >
                        Company / organization (optional)
                      </label>
                      <input
                        id="signoff-company"
                        type="text"
                        maxLength={120}
                        value={company}
                        onChange={(e) => setCompany(e.target.value)}
                        placeholder="e.g., BrightLeaf Studio"
                        className="w-full h-10 px-3 text-sm control-radius"
                        style={{
                          backgroundColor: "var(--bg-surface-alt)",
                          color: "var(--fg-primary)",
                          border: "1px solid var(--border-subtle)",
                        }}
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="signoff-comment"
                      className="block text-xs font-semibold mb-1"
                      style={{ color: "var(--fg-secondary)" }}
                    >
                      Optional comment or kickoff note
                    </label>
                    <textarea
                      id="signoff-comment"
                      rows={2}
                      maxLength={1000}
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder="e.g., Confirmed — let's kick off Monday!"
                      className="w-full resize-y px-3 py-2 text-sm control-radius"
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

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs" style={{ color: "var(--fg-muted)" }}>
                      Receipt locks permanently once confirmed.
                    </span>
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
                          Confirming…
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          Confirm &amp; Sign Off Scope
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}

              {/* Print-only placeholder signature line when still pending */}
              {receipt.status === "pending" && (
                <div className="hidden print:flex justify-between gap-8 pt-8 text-xs">
                  <div className="flex-1 border-t border-black pt-2">
                    Client Signature &amp; Full Name
                  </div>
                  <div className="w-40 border-t border-black pt-2">Date</div>
                </div>
              )}
            </section>

            <footer
              className="text-[11px] flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border-subtle)]"
              style={{ color: "var(--fg-muted)" }}
            >
              <span>Generated with BriefReady · Evidence-Locked Scoping</span>
              <span className="font-mono-data">ID: {receipt.receiptId}</span>
            </footer>
          </article>
        )}
      </main>
    </div>
  );
}
