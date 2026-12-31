import { useEffect } from "react";
import {
  ArrowRight,
  Ban,
  CheckCircle2,
  FileCheck2,
  Printer,
  X,
} from "lucide-react";
import type { SignoffReceiptDoc } from "../types/brief.ts";

interface DemoSignoffModalProps {
  receipt: SignoffReceiptDoc;
  onContinueToTimeline: () => void;
  onClose: () => void;
}

function formatDate(iso?: string): string {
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

export function DemoSignoffModal({
  receipt,
  onContinueToTimeline,
  onClose,
}: DemoSignoffModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/55 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="demo-receipt-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[92vh] overflow-y-auto pane-scroll control-radius shadow-2xl"
        style={{
          backgroundColor: "var(--bg-surface)",
          color: "var(--fg-primary)",
          border: "1px solid var(--border-strong)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Controls */}
        <div
          className="no-print sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-b"
          style={{
            backgroundColor: "var(--bg-header)",
            borderColor: "var(--border-header)",
            color: "var(--fg-header)",
          }}
        >
          <span className="text-xs font-semibold">
            Client View Preview — One-Page Scope Sign-Off Receipt (Demo)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex h-8 items-center gap-1.5 px-3 text-xs font-semibold control-radius whitespace-nowrap"
              style={{
                backgroundColor: "var(--bg-header-control)",
                color: "var(--fg-header)",
                border: "1px solid var(--border-header)",
              }}
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              Print / PDF
            </button>
            <button
              type="button"
              onClick={onContinueToTimeline}
              className="inline-flex h-8 items-center gap-1.5 px-3 text-xs font-semibold control-radius whitespace-nowrap"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              See Timeline
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close receipt preview"
              className="p-1.5 rounded hover:bg-white/10"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Receipt Body */}
        <article className="print-receipt p-6 sm:p-8 flex flex-col gap-5">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b pb-4 border-[var(--border-strong)]">
            <div className="min-w-0">
              <p
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--accent-text)" }}
              >
                One-Page Scope Sign-Off Receipt
              </p>
              <h2
                id="demo-receipt-title"
                className="font-display text-2xl font-bold mt-1"
                style={{ color: "var(--fg-primary)" }}
              >
                {receipt.briefTitle}
              </h2>
              <p className="text-xs mt-1.5" style={{ color: "var(--fg-muted)" }}>
                Prepared by <strong>{receipt.freelancerName}</strong> ·{" "}
                {formatDate(receipt.createdAt)}
              </p>
            </div>
            <div className="flex flex-col items-start sm:items-end gap-1 shrink-0">
              <span
                className="inline-flex items-center rounded px-2.5 py-1 text-xs font-semibold font-mono-data"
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

          <div className="print-avoid-break grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {[
              { label: "Project Goal", value: receipt.projectGoal },
              { label: "Timeline", value: receipt.timeline },
              { label: "Content Ownership", value: receipt.contentOwnership },
              { label: "Acceptance Criteria", value: receipt.acceptanceCriteria },
            ].map((item) => (
              <div
                key={item.label}
                className="p-3 control-radius"
                style={{
                  backgroundColor: "var(--bg-surface-alt)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <div
                  className="text-[11px] font-semibold uppercase tracking-wide mb-1"
                  style={{ color: "var(--fg-muted)" }}
                >
                  {item.label}
                </div>
                <p
                  className="text-xs sm:text-sm leading-relaxed"
                  style={{ color: "var(--fg-primary)" }}
                >
                  {item.value}
                </p>
              </div>
            ))}
          </div>

          <section className="print-avoid-break flex flex-col gap-2">
            <h3
              className="text-sm font-bold flex items-center gap-1.5"
              style={{ color: "var(--fg-primary)" }}
            >
              <FileCheck2
                className="h-4 w-4"
                style={{ color: "var(--confirmed-fg)" }}
                aria-hidden="true"
              />
              Included Deliverables ({receipt.deliverables.length})
            </h3>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {receipt.deliverables.map((d, i) => (
                <li
                  key={i}
                  className="flex items-start gap-2 text-xs leading-snug"
                  style={{ color: "var(--fg-secondary)" }}
                >
                  <CheckCircle2
                    className="h-3.5 w-3.5 shrink-0 mt-0.5"
                    style={{ color: "var(--confirmed-fg)" }}
                    aria-hidden="true"
                  />
                  <span>{d}</span>
                </li>
              ))}
            </ul>
          </section>

          <section
            className="print-avoid-break p-3.5 control-radius flex flex-col gap-1.5"
            style={{
              backgroundColor: "var(--unclear-bg)",
              border: "1px solid var(--unclear-border)",
            }}
          >
            <h3
              className="text-xs font-bold flex items-center gap-1.5"
              style={{ color: "var(--unclear-fg)" }}
            >
              <Ban className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Not Included in This Quote ({receipt.exclusions.length})
            </h3>
            <ul className="flex flex-col gap-1">
              {receipt.exclusions.map((e, i) => (
                <li
                  key={i}
                  className="text-xs flex items-start gap-2"
                  style={{ color: "var(--fg-primary)" }}
                >
                  <span aria-hidden="true" className="font-bold">
                    ×
                  </span>
                  <span>{e}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="print-avoid-break flex flex-col gap-2">
            <h3
              className="text-sm font-bold"
              style={{ color: "var(--fg-primary)" }}
            >
              Approved Change-Log Add-Ons ({receipt.approvedAddons.length})
            </h3>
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
                <tbody>
                  {receipt.approvedAddons.map((addon, i) => (
                    <tr key={i} className="border-t border-[var(--border-subtle)]">
                      <td className="px-3 py-2">{addon.description}</td>
                      <td className="px-3 py-2 font-mono-data tabular-nums">
                        +{addon.days}d
                      </td>
                      <td className="px-3 py-2 font-mono-data tabular-nums text-right font-semibold">
                        {addon.costLabel}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <div
            className="print-avoid-break p-4 control-radius flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            style={{
              backgroundColor: "var(--confirmed-bg)",
              border: "1.5px solid var(--confirmed-border)",
              color: "var(--confirmed-fg)",
            }}
          >
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="text-xs font-bold uppercase tracking-wide">
                  Scope Confirmed
                </div>
                <p className="text-sm font-semibold mt-0.5">
                  {receipt.clientSignedName} — {receipt.clientCompany}
                </p>
                <p className="text-xs mt-1 italic opacity-95">
                  “{receipt.clientComment}”
                </p>
              </div>
            </div>
            <div className="text-xs font-mono-data sm:text-right shrink-0 opacity-90">
              <div>Signed electronically</div>
              <div className="font-semibold mt-0.5">
                {formatDate(receipt.confirmedAt)}
              </div>
            </div>
          </div>
        </article>
      </div>
    </div>
  );
}
