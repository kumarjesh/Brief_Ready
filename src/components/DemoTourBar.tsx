import { ArrowLeft, ArrowRight, Play, X } from "lucide-react";
import { DEMO_STEPS } from "../lib/demoData.ts";

interface DemoTourBarProps {
  currentStep: number;
  onSelectStep: (step: number) => void;
  onExit: () => void;
}

export function DemoTourBar({
  currentStep,
  onSelectStep,
  onExit,
}: DemoTourBarProps) {
  const meta =
    DEMO_STEPS.find((s) => s.step === currentStep) ?? DEMO_STEPS[0];
  const isFirst = currentStep <= 1;
  const isLast = currentStep >= DEMO_STEPS.length;

  return (
    <div
      role="region"
      aria-label="Interactive demo walkthrough"
      className="no-print border-b transition-colors duration-200"
      style={{
        backgroundColor: "var(--accent-soft)",
        borderColor: "var(--border-strong)",
        color: "var(--fg-primary)",
      }}
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 py-2.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
        {/* Step Label + Description */}
        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
          <span
            className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide whitespace-nowrap shrink-0 mt-0.5 sm:mt-0"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            <Play className="h-2.5 w-2.5 fill-current shrink-0" aria-hidden="true" />
            Demo {currentStep}/{DEMO_STEPS.length}
          </span>
          <div className="min-w-0">
            <span className="text-xs sm:text-sm font-bold mr-2">
              {meta.title}
            </span>
            <span
              className="text-xs leading-snug hidden sm:inline"
              style={{ color: "var(--fg-secondary)" }}
            >
              {meta.summary}
            </span>
            <p
              className="text-xs leading-snug mt-0.5 sm:hidden"
              style={{ color: "var(--fg-secondary)" }}
            >
              {meta.summary}
            </p>
          </div>
        </div>

        {/* Navigation Controls */}
        <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2 shrink-0">
          {/* Quick step selector */}
          <div
            className="flex items-center gap-1"
            role="group"
            aria-label="Jump to demo step"
          >
            {DEMO_STEPS.map((s) => {
              const active = s.step === currentStep;
              return (
                <button
                  key={s.step}
                  type="button"
                  onClick={() => onSelectStep(s.step)}
                  title={s.title}
                  className="h-7 min-w-7 px-2 text-xs font-semibold font-mono-data control-radius whitespace-nowrap shrink-0 transition-colors"
                  style={{
                    backgroundColor: active
                      ? "var(--accent)"
                      : "var(--bg-surface)",
                    color: active ? "var(--accent-fg)" : "var(--fg-secondary)",
                    border: active
                      ? "1px solid var(--accent)"
                      : "1px solid var(--border-subtle)",
                  }}
                >
                  {s.step}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={isFirst}
              onClick={() => onSelectStep(currentStep - 1)}
              className="inline-flex h-7 items-center gap-1 px-2.5 text-xs font-semibold control-radius whitespace-nowrap shrink-0 disabled:opacity-40"
              style={{
                backgroundColor: "var(--bg-surface)",
                color: "var(--fg-primary)",
                border: "1px solid var(--border-strong)",
              }}
            >
              <ArrowLeft className="h-3 w-3 shrink-0" aria-hidden="true" />
              Back
            </button>

            <button
              type="button"
              onClick={() =>
                isLast ? onExit() : onSelectStep(currentStep + 1)
              }
              className="inline-flex h-7 items-center gap-1 px-3 text-xs font-semibold control-radius whitespace-nowrap shrink-0 transition-opacity hover:opacity-90"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              {isLast ? "Finish Demo" : "Next Step"}
              {!isLast && (
                <ArrowRight className="h-3 w-3 shrink-0" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={onExit}
              aria-label="Exit demo walkthrough"
              title="Exit demo and return to intake"
              className="inline-flex h-7 w-7 items-center justify-center control-radius shrink-0"
              style={{
                backgroundColor: "var(--bg-surface)",
                color: "var(--fg-muted)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
