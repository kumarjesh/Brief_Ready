import { useState } from "react";
import {
  ArrowRight,
  Loader2,
  Lock,
  Quote,
  ListChecks,
  MessageSquareText,
  Play,
} from "lucide-react";
import { SAMPLE_PRESETS } from "../lib/samples.ts";
import { MediaIntakeButtons } from "./MediaIntakeButtons.tsx";

interface IntakeViewProps {
  rawInput: string;
  onChangeInput: (val: string) => void;
  onAnalyze: (textOverride?: string) => void;
  onStartDemo: () => void;
  isAnalyzing: boolean;
  errorMessage: string | null;
}

const MIN_CHARS = 15;

export function IntakeView({
  rawInput,
  onChangeInput,
  onAnalyze,
  onStartDemo,
  isAnalyzing,
  errorMessage,
}: IntakeViewProps) {
  const [mediaError, setMediaError] = useState<string | null>(null);
  const trimmedLen = rawInput.trim().length;
  const isTooShort = trimmedLen < MIN_CHARS;

  return (
    <main className="mx-auto max-w-4xl px-4 sm:px-6 py-10 sm:py-16">
      <div className="max-w-2xl">
        <h1
          className="font-display text-3xl sm:text-4xl font-bold tracking-tight"
          style={{ color: "var(--fg-primary)", textWrap: "balance" }}
        >
          Audit informal client requests before you quote.
        </h1>
        <p
          className="mt-3 text-base leading-relaxed"
          style={{ color: "var(--fg-secondary)" }}
        >
          Paste an email, WhatsApp chat, or DM. BriefReady extracts only
          explicitly stated requirements, locks every claim to its verbatim
          quote, flags vague wording, and drafts prioritized clarification
          questions.
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={isAnalyzing}
            onClick={onStartDemo}
            className="inline-flex h-10 items-center gap-2 px-4 text-sm font-semibold control-radius whitespace-nowrap shrink-0 transition-opacity hover:opacity-90 disabled:opacity-50"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            <Play className="h-3.5 w-3.5 fill-current shrink-0" aria-hidden="true" />
            Try Demo Walkthrough
          </button>
          <span className="text-xs" style={{ color: "var(--fg-muted)" }}>
            5-step interactive tour · no sign-in required
          </span>
        </div>
      </div>

      {/* Main Input Card */}
      <div className="surface-card mt-8 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <label
            htmlFor="client-message-input"
            className="text-sm font-semibold"
            style={{ color: "var(--fg-primary)" }}
          >
            Raw client message
          </label>
          <span
            className="font-mono-data text-xs tabular-nums"
            style={{
              color:
                trimmedLen > 0 && isTooShort
                  ? "var(--unclear-fg)"
                  : "var(--fg-muted)",
            }}
          >
            {trimmedLen} characters
          </span>
        </div>

        <textarea
          id="client-message-input"
          value={rawInput}
          onChange={(e) => onChangeInput(e.target.value)}
          disabled={isAnalyzing}
          rows={7}
          placeholder="Paste the client's email, WhatsApp message, or DM verbatim here — or import a screenshot / voice note below…"
          className="w-full resize-y px-4 py-3 text-sm sm:text-base leading-relaxed control-radius transition-colors duration-150 disabled:opacity-60"
          style={{
            backgroundColor: "var(--bg-surface-alt)",
            color: "var(--fg-primary)",
            border: "1px solid var(--border-strong)",
          }}
        />

        {/* Multimodal Intake Row: Screenshot & Voice Note */}
        <div
          className="mt-3 pt-3 border-t flex flex-wrap items-center justify-between gap-2"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <span
            className="text-xs font-medium"
            style={{ color: "var(--fg-muted)" }}
          >
            Or import directly:
          </span>
          <MediaIntakeButtons
            disabled={isAnalyzing}
            onExtracted={(extracted) => {
              const combined = rawInput.trim()
                ? `${rawInput.trim()}\n\n${extracted}`
                : extracted;
              onChangeInput(combined);
              if (mediaError) setMediaError(null);
            }}
            onError={(msg) => setMediaError(msg || null)}
          />
        </div>

        <div className="mt-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div
            className="flex items-start gap-2 text-xs leading-relaxed"
            style={{ color: "var(--fg-muted)" }}
          >
            <Lock className="h-3.5 w-3.5 mt-0.5 shrink-0" aria-hidden="true" />
            <span>
              Drafts stay in your browser. Avoid pasting passwords, API keys, or
              sensitive personal IDs.
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0 self-end sm:self-auto">
            <button
              type="button"
              onClick={() => onAnalyze()}
              disabled={isTooShort || isAnalyzing}
              className="flex h-10 items-center justify-center gap-2 px-5 text-sm font-semibold control-radius whitespace-nowrap shrink-0 transition-opacity duration-150 hover:opacity-90 disabled:opacity-45 disabled:cursor-not-allowed"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              {isAnalyzing ? (
                <>
                  <Loader2
                    className="h-4 w-4 animate-spin shrink-0"
                    aria-hidden="true"
                  />
                  Auditing Scope…
                </>
              ) : (
                <>
                  Analyze Request
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </>
              )}
            </button>
          </div>
        </div>

        {isTooShort && (
          <p
            className="mt-2.5 text-xs font-medium"
            style={{ color: "var(--fg-muted)" }}
            role="status"
          >
            {trimmedLen === 0
              ? `Enter at least ${MIN_CHARS} characters or select a sample request below to enable analysis.`
              : `Add ${MIN_CHARS - trimmedLen} more character${
                  MIN_CHARS - trimmedLen === 1 ? "" : "s"
                } to run a zero-assumption audit.`}
          </p>
        )}

        {(errorMessage || mediaError) && (
          <p
            className="mt-3 rounded px-3 py-2 text-xs font-medium"
            role="alert"
            style={{
              backgroundColor: "var(--missing-bg)",
              color: "var(--missing-fg)",
              border: "1px solid var(--missing-border)",
            }}
          >
            {mediaError || errorMessage}
          </p>
        )}
      </div>

      {/* One-Click Sample Requests */}
      <section className="mt-8" aria-labelledby="sample-requests-heading">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2
            id="sample-requests-heading"
            className="text-sm font-semibold"
            style={{ color: "var(--fg-primary)" }}
          >
            Try a sample client message
          </h2>
          <span className="text-xs" style={{ color: "var(--fg-muted)" }}>
            One click loads & audits
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {SAMPLE_PRESETS.map((sample) => (
            <button
              key={sample.id}
              type="button"
              disabled={isAnalyzing}
              onClick={() => {
                onChangeInput(sample.text);
                onAnalyze(sample.text);
              }}
              className="surface-card flex flex-col items-start justify-between gap-3 p-4 text-left transition-colors duration-150 hover:border-[var(--accent)] disabled:opacity-50"
            >
              <div>
                <div
                  className="text-xs font-medium"
                  style={{ color: "var(--fg-muted)" }}
                >
                  {sample.channel}
                </div>
                <div
                  className="mt-1 text-sm font-semibold"
                  style={{ color: "var(--fg-primary)" }}
                >
                  {sample.label}
                </div>
                <p
                  className="mt-2 text-xs leading-relaxed line-clamp-3"
                  style={{ color: "var(--fg-secondary)" }}
                >
                  “{sample.text}”
                </p>
              </div>
              <span
                className="inline-flex items-center gap-1 text-xs font-semibold"
                style={{ color: "var(--accent-text)" }}
              >
                Analyze sample
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Quiet 3-step explanation strip */}
      <section
        className="mt-12 pt-8 border-t grid grid-cols-1 sm:grid-cols-3 gap-6"
        style={{ borderColor: "var(--border-subtle)" }}
        aria-label="How BriefReady works"
      >
        <div>
          <Quote
            className="h-4 w-4 mb-2"
            style={{ color: "var(--accent-text)" }}
            aria-hidden="true"
          />
          <h3
            className="text-sm font-semibold"
            style={{ color: "var(--fg-primary)" }}
          >
            Verbatim quote-locking
          </h3>
          <p
            className="mt-1 text-xs leading-relaxed"
            style={{ color: "var(--fg-muted)" }}
          >
            Every Confirmed item is verified against the raw message. Missing
            quotes are downgraded to Unclear automatically.
          </p>
        </div>

        <div>
          <ListChecks
            className="h-4 w-4 mb-2"
            style={{ color: "var(--accent-text)" }}
            aria-hidden="true"
          />
          <h3
            className="text-sm font-semibold"
            style={{ color: "var(--fg-primary)" }}
          >
            Editable brief & checklist
          </h3>
          <p
            className="mt-1 text-xs leading-relaxed"
            style={{ color: "var(--fg-muted)" }}
          >
            Unstated details explicitly stay “To be confirmed.” Edit inline and
            copy clean Markdown when ready.
          </p>
        </div>

        <div>
          <MessageSquareText
            className="h-4 w-4 mb-2"
            style={{ color: "var(--accent-text)" }}
            aria-hidden="true"
          />
          <h3
            className="text-sm font-semibold"
            style={{ color: "var(--fg-primary)" }}
          >
            Prioritized client questions
          </h3>
          <p
            className="mt-1 text-xs leading-relaxed"
            style={{ color: "var(--fg-muted)" }}
          >
            Select P0 Blockers, P1 Scope, or P2 Optional items and copy a
            ready-to-send WhatsApp or email reply.
          </p>
        </div>
      </section>
    </main>
  );
}
