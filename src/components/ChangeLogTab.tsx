import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  Plus,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import type {
  ChangeLogEntry,
  CurrencyCode,
  RateConfig,
  ScopeBaseline,
  ScopeCheckResult,
} from "../types/brief.ts";
import {
  formatChangeLogMarkdown,
  formatDiplomaticPushback,
  formatMoney,
} from "../lib/exportFormatters.ts";
import { runLocalScopeCreepCheck } from "../lib/scopeCreepChecker.ts";
import { MediaIntakeButtons } from "./MediaIntakeButtons.tsx";

interface ChangeLogTabProps {
  title: string;
  entries: ChangeLogEntry[];
  baseline?: ScopeBaseline;
  rateConfig: RateConfig;
  onChangeRateConfig: (next: RateConfig) => void;
  onLockBaseline: () => void;
  onChangeEntries: (next: ChangeLogEntry[]) => void;
  onCopy: (text: string, label: string) => void;
  defaultOpenPushbackId?: string;
}

const IMPACTS: ChangeLogEntry["impact"][] = ["Timeline", "Cost", "Both", "None"];
const STATUSES: ChangeLogEntry["status"][] = [
  "Pending Approval",
  "Approved",
  "Declined",
];
const CURRENCIES: CurrencyCode[] = ["USD", "EUR", "GBP", "INR"];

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

function creepVerdictStyle(verdict: ScopeCheckResult["verdict"]): React.CSSProperties {
  if (verdict === "In-Scope") {
    return {
      backgroundColor: "var(--confirmed-bg)",
      color: "var(--confirmed-fg)",
      border: "1px solid var(--confirmed-border)",
    };
  }
  if (verdict === "Out-of-Scope") {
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
  baseline,
  rateConfig,
  onChangeRateConfig,
  onLockBaseline,
  onChangeEntries,
  onCopy,
  defaultOpenPushbackId,
}: ChangeLogTabProps) {
  // Creep Checker state
  const [checkMsg, setCheckMsg] = useState("");
  const [checking, setChecking] = useState(false);
  const [checkResult, setCheckResult] = useState<ScopeCheckResult | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);

  // Manual Entry + Estimator state
  const [description, setDescription] = useState("");
  const [sourceQuote, setSourceQuote] = useState("");
  const [requestedDate, setRequestedDate] = useState(todayIso());
  const [impact, setImpact] = useState<ChangeLogEntry["impact"]>("Both");
  const [status, setStatus] =
    useState<ChangeLogEntry["status"]>("Pending Approval");
  const [estHours, setEstHours] = useState<string>("4");
  const [estDays, setEstDays] = useState<string>("1");
  const [customCost, setCustomCost] = useState<string>("");

  // Pushback Preview state per entry
  const [openPushback, setOpenPushback] = useState<{
    id: string;
    channel: "whatsapp" | "email";
  } | null>(() =>
    defaultOpenPushbackId
      ? { id: defaultOpenPushbackId, channel: "whatsapp" }
      : null
  );

  useEffect(() => {
    if (defaultOpenPushbackId) {
      setOpenPushback({ id: defaultOpenPushbackId, channel: "whatsapp" });
    }
  }, [defaultOpenPushbackId]);

  const parsedHours = Math.max(0, Number(estHours) || 0);
  const parsedDays = Math.max(0, Number(estDays) || 0);
  const autoCost = Math.round(parsedHours * Math.max(0, rateConfig.hourlyRate));
  const hasCustomCost = customCost.trim() !== "";
  const computedCost = hasCustomCost
    ? Math.max(0, Math.round(Number(customCost) || 0))
    : autoCost;

  const handleCheckCreep = async () => {
    if (!baseline) return;
    const msg = checkMsg.trim();
    if (msg.length < 10) {
      setCheckError("Paste at least 10 characters from the new client message.");
      return;
    }
    setCheckError(null);
    setChecking(true);
    setCheckResult(null);

    try {
      const response = await fetch("/api/check-scope", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ baseline, newMessage: msg }),
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = (await response.json()) as ScopeCheckResult;
      setCheckResult(data);
    } catch {
      setCheckResult(runLocalScopeCreepCheck(baseline, msg));
    } finally {
      setChecking(false);
    }
  };

  const logFromCreepResult = () => {
    if (!checkResult) return;
    const hours = checkResult.suggestedHours || 0;
    const days = checkResult.suggestedDays || 0;
    const entry: ChangeLogEntry = {
      id: `chg-${Date.now()}`,
      description: checkResult.summary,
      sourceQuote: checkMsg.trim(),
      requestedDate: todayIso(),
      impact: checkResult.suggestedImpact,
      status: "Pending Approval",
      estimatedHours: hours,
      estimatedDays: days,
      estimatedCost: Math.round(hours * Math.max(0, rateConfig.hourlyRate)),
      currency: rateConfig.currency,
    };
    onChangeEntries([entry, ...entries]);
    setOpenPushback({ id: entry.id, channel: "whatsapp" });
    setCheckMsg("");
    setCheckResult(null);
  };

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
      estimatedHours: parsedHours,
      estimatedDays: parsedDays,
      estimatedCost: Math.round(computedCost),
      currency: rateConfig.currency,
    };

    onChangeEntries([entry, ...entries]);
    setOpenPushback({ id: entry.id, channel: "whatsapp" });
    setDescription("");
    setSourceQuote("");
    setRequestedDate(todayIso());
    setImpact("Both");
    setStatus("Pending Approval");
    setEstHours("4");
    setEstDays("1");
    setCustomCost("");
  };

  const updateEntry = (id: string, patch: Partial<ChangeLogEntry>) => {
    onChangeEntries(
      entries.map((entry) => {
        if (entry.id !== id) return entry;
        const merged = { ...entry, ...patch };
        if (patch.estimatedHours !== undefined) {
          merged.estimatedCost = Math.round(
            Math.max(0, patch.estimatedHours) * Math.max(0, rateConfig.hourlyRate)
          );
          merged.currency = rateConfig.currency;
        }
        return merged;
      })
    );
  };

  const deleteEntry = (id: string) => {
    onChangeEntries(entries.filter((entry) => entry.id !== id));
    if (openPushback?.id === id) setOpenPushback(null);
  };

  const pendingCount = entries.filter((e) => e.status === "Pending Approval").length;
  const approvedCount = entries.filter((e) => e.status === "Approved").length;
  const approvedTotal = entries
    .filter((e) => e.status === "Approved")
    .reduce((acc, e) => acc + (e.estimatedCost || 0), 0);

  return (
    <div className="flex flex-col gap-6">
      {/* Header + Rate Bar */}
      <div className="flex flex-col gap-3 pb-3 border-b border-[var(--border-subtle)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2
              className="text-base font-bold"
              style={{ color: "var(--fg-primary)" }}
            >
              Change Log & Scope Creep Defense
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--fg-muted)" }}>
              Check new client requests against Baseline v1, estimate added cost
              &amp; time, and send diplomatic pushback replies.
            </p>
          </div>

          <button
            type="button"
            disabled={entries.length === 0}
            onClick={() =>
              onCopy(
                formatChangeLogMarkdown(title, entries, rateConfig.currency),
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

        {/* Hourly Rate & Currency Setting */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-medium" style={{ color: "var(--fg-muted)" }}>
            Estimator rate:
          </span>
          <select
            aria-label="Currency"
            value={rateConfig.currency}
            onChange={(e) =>
              onChangeRateConfig({
                ...rateConfig,
                currency: e.target.value as CurrencyCode,
              })
            }
            className="h-8 px-2 font-mono-data font-medium control-radius"
            style={{
              backgroundColor: "var(--bg-surface)",
              color: "var(--fg-primary)",
              border: "1px solid var(--border-subtle)",
            }}
          >
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <input
            type="number"
            min={0}
            step={5}
            aria-label="Hourly rate"
            value={rateConfig.hourlyRate}
            onChange={(e) =>
              onChangeRateConfig({
                ...rateConfig,
                hourlyRate: Math.max(0, Number(e.target.value) || 0),
              })
            }
            className="h-8 w-24 px-2.5 font-mono-data tabular-nums control-radius"
            style={{
              backgroundColor: "var(--bg-surface-alt)",
              color: "var(--fg-primary)",
              border: "1px solid var(--border-subtle)",
            }}
          />
          <span style={{ color: "var(--fg-muted)" }}>/ hour (saved locally)</span>
        </div>
      </div>

      {/* Baseline v1 Scope Creep Checker */}
      <section
        aria-labelledby="creep-checker-heading"
        className="p-4 control-radius flex flex-col gap-3"
        style={{
          backgroundColor: "var(--bg-surface-alt)",
          border: "1px solid var(--border-subtle)",
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <ShieldAlert
              className="h-4 w-4 shrink-0"
              style={{ color: "var(--accent-text)" }}
              aria-hidden="true"
            />
            <h3
              id="creep-checker-heading"
              className="text-sm font-bold"
              style={{ color: "var(--fg-primary)" }}
            >
              Check New Message Against Baseline
            </h3>
          </div>
          {baseline ? (
            <span
              className="text-xs font-mono-data font-semibold"
              style={{ color: "var(--confirmed-fg)" }}
            >
              v{baseline.version} active ({baseline.deliverables.length} deliverables ·{" "}
              {baseline.exclusions.length} exclusions)
            </span>
          ) : (
            <button
              type="button"
              onClick={onLockBaseline}
              className="inline-flex h-8 items-center gap-1.5 px-3 text-xs font-semibold control-radius whitespace-nowrap shrink-0"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              Lock Baseline v1 First
            </button>
          )}
        </div>

        {!baseline ? (
          <p className="text-xs leading-relaxed" style={{ color: "var(--fg-muted)" }}>
            Lock your confirmed brief and exclusions as <strong>Baseline v1</strong>{" "}
            above (or click the button on the right) to automatically check any
            future WhatsApp message for scope creep.
          </p>
        ) : (
          <>
            <textarea
              value={checkMsg}
              onChange={(e) => setCheckMsg(e.target.value)}
              rows={3}
              placeholder="Paste a new client message (e.g., 'Hey, can we also add a Spanish language toggle and Stripe subscriptions before launch?')"
              aria-label="New client message to check against baseline"
              className="w-full resize-y px-3 py-2 text-sm leading-relaxed control-radius"
              style={{
                backgroundColor: "var(--bg-surface)",
                color: "var(--fg-primary)",
                border: "1px solid var(--border-subtle)",
              }}
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <MediaIntakeButtons
                compact
                disabled={checking}
                onExtracted={(text) => {
                  setCheckMsg((prev) => (prev.trim() ? `${prev.trim()}\n${text}` : text));
                  setCheckError(null);
                }}
                onError={(msg) => setCheckError(msg || null)}
              />

              <button
                type="button"
                disabled={checking || checkMsg.trim().length < 10}
                onClick={() => void handleCheckCreep()}
                className="inline-flex h-9 items-center gap-1.5 px-4 text-xs font-semibold control-radius whitespace-nowrap shrink-0 disabled:opacity-45"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                {checking && (
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    aria-hidden="true"
                  />
                )}
                Check Scope
              </button>
            </div>

            {checkError && (
              <p
                className="text-xs font-medium"
                style={{ color: "var(--missing-fg)" }}
                role="alert"
              >
                {checkError}
              </p>
            )}

            {checkResult && (
              <div
                className="p-3.5 control-radius flex flex-col gap-2.5"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  border: "1px solid var(--border-strong)",
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-semibold whitespace-nowrap shrink-0"
                      style={creepVerdictStyle(checkResult.verdict)}
                    >
                      {checkResult.verdict === "In-Scope" ? (
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {checkResult.verdict}
                    </span>
                    <span
                      className="text-xs font-medium"
                      style={{ color: "var(--fg-muted)" }}
                    >
                      {checkResult.usedFallback
                        ? "Local deterministic check"
                        : "AI baseline review"}
                    </span>
                  </div>

                  {checkResult.verdict !== "In-Scope" && (
                    <button
                      type="button"
                      onClick={logFromCreepResult}
                      className="inline-flex h-8 items-center gap-1 px-3 text-xs font-semibold control-radius whitespace-nowrap shrink-0"
                      style={{
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-fg)",
                      }}
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Add to Change Log & Draft Pushback
                    </button>
                  )}
                </div>

                <p
                  className="text-sm font-semibold"
                  style={{ color: "var(--fg-primary)" }}
                >
                  {checkResult.summary}
                </p>
                <p
                  className="text-xs leading-relaxed"
                  style={{ color: "var(--fg-secondary)" }}
                >
                  {checkResult.reasoning}
                </p>

                {checkResult.baselineReferences.length > 0 && (
                  <div
                    className="text-xs font-mono-data"
                    style={{ color: "var(--fg-muted)" }}
                  >
                    Baseline refs: {checkResult.baselineReferences.join(" · ")}
                  </div>
                )}

                {checkResult.verdict !== "In-Scope" && (
                  <div
                    className="flex flex-wrap items-center gap-3 text-xs font-mono-data tabular-nums"
                    style={{ color: "var(--fg-secondary)" }}
                  >
                    <span>Impact: {checkResult.suggestedImpact}</span>
                    <span aria-hidden="true">·</span>
                    <span>Est: ~{checkResult.suggestedHours} hrs</span>
                    <span aria-hidden="true">·</span>
                    <span>+{checkResult.suggestedDays} day(s)</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold" style={{ color: "var(--fg-primary)" }}>
                      {formatMoney(
                        checkResult.suggestedHours * rateConfig.hourlyRate,
                        rateConfig.currency
                      )}
                    </span>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </section>

      {/* Manual Change Log + Quick Cost Estimator Form */}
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
          Log a change request manually
        </div>

        <div className="grid grid-cols-1 gap-2.5">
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
            placeholder="Client source / verbatim quote"
            aria-label="Source or client quote"
            className="w-full h-9 px-3 text-sm control-radius"
            style={{
              backgroundColor: "var(--bg-surface)",
              color: "var(--fg-primary)",
              border: "1px solid var(--border-subtle)",
            }}
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end">
          <label
            className="flex flex-col gap-1 text-xs font-medium"
            style={{ color: "var(--fg-muted)" }}
          >
            Date
            <input
              type="date"
              value={requestedDate}
              onChange={(e) => setRequestedDate(e.target.value)}
              className="h-9 px-2 text-xs control-radius font-mono-data"
              style={{
                backgroundColor: "var(--bg-surface)",
                color: "var(--fg-primary)",
                border: "1px solid var(--border-subtle)",
              }}
            />
          </label>

          <label
            className="flex flex-col gap-1 text-xs font-medium"
            style={{ color: "var(--fg-muted)" }}
          >
            Impact
            <select
              value={impact}
              onChange={(e) =>
                setImpact(e.target.value as ChangeLogEntry["impact"])
              }
              className="h-9 px-2 text-xs font-medium control-radius"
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

          <label
            className="flex flex-col gap-1 text-xs font-medium"
            style={{ color: "var(--fg-muted)" }}
          >
            Est. Hours
            <input
              type="number"
              min={0}
              step={0.5}
              value={estHours}
              onChange={(e) => setEstHours(e.target.value)}
              className="h-9 px-2 text-xs font-mono-data tabular-nums control-radius"
              style={{
                backgroundColor: "var(--bg-surface)",
                color: "var(--fg-primary)",
                border: "1px solid var(--border-subtle)",
              }}
            />
          </label>

          <label
            className="flex flex-col gap-1 text-xs font-medium"
            style={{ color: "var(--fg-muted)" }}
          >
            + Days
            <input
              type="number"
              min={0}
              step={0.5}
              value={estDays}
              onChange={(e) => setEstDays(e.target.value)}
              className="h-9 px-2 text-xs font-mono-data tabular-nums control-radius"
              style={{
                backgroundColor: "var(--bg-surface)",
                color: "var(--fg-primary)",
                border: "1px solid var(--border-subtle)",
              }}
            />
          </label>

          <label
            className="flex flex-col gap-1 text-xs font-medium"
            style={{ color: "var(--fg-muted)" }}
          >
            Cost ({rateConfig.currency})
            <input
              type="number"
              min={0}
              step={10}
              value={customCost}
              placeholder={String(autoCost)}
              onChange={(e) => setCustomCost(e.target.value)}
              title="Leave blank to auto-calculate from Est. Hours × Hourly Rate, or enter a custom flat fee"
              className="h-9 px-2 text-xs font-mono-data tabular-nums control-radius"
              style={{
                backgroundColor: "var(--bg-surface)",
                color: "var(--fg-primary)",
                border: "1px solid var(--border-subtle)",
              }}
            />
          </label>

          <button
            type="submit"
            disabled={!description.trim()}
            className="col-span-2 sm:col-span-1 inline-flex h-9 items-center justify-center gap-1.5 px-3 text-xs font-semibold control-radius whitespace-nowrap shrink-0 transition-opacity duration-150 hover:opacity-90 disabled:opacity-45"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {computedCost > 0
              ? `Log (${formatMoney(computedCost, rateConfig.currency)})`
              : "Log Change"}
          </button>
        </div>

        <p className="text-[11px]" style={{ color: "var(--fg-muted)" }}>
          {hasCustomCost
            ? `Using custom flat cost: ${formatMoney(computedCost, rateConfig.currency)}. Clear Cost to auto-calculate from hours.`
            : `Auto-calculated: ${parsedHours}h × ${formatMoney(rateConfig.hourlyRate, rateConfig.currency)}/hr = ${formatMoney(autoCost, rateConfig.currency)}. Edit Est. Hours, change the Estimator rate above, or enter a custom Cost.`}
        </p>
      </form>

      {/* Summary Counts */}
      {entries.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums"
          style={{ color: "var(--fg-muted)" }}
        >
          <span>
            <strong className="font-mono-data font-semibold" style={{ color: "var(--fg-primary)" }}>
              {entries.length}
            </strong>{" "}
            total
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-mono-data font-semibold" style={{ color: "var(--unclear-fg)" }}>
              {pendingCount}
            </strong>{" "}
            Pending
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-mono-data font-semibold" style={{ color: "var(--confirmed-fg)" }}>
              {approvedCount}
            </strong>{" "}
            Approved
          </span>
          {approvedTotal > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                Approved add-on value:{" "}
                <strong className="font-mono-data font-semibold" style={{ color: "var(--confirmed-fg)" }}>
                  {formatMoney(approvedTotal, rateConfig.currency)}
                </strong>
              </span>
            </>
          )}
        </div>
      )}

      {/* Entries List with Cost Estimator & Diplomatic Pushback */}
      {entries.length === 0 ? (
        <div
          className="py-8 text-center text-sm border-t border-[var(--border-subtle)]"
          style={{ color: "var(--fg-muted)" }}
        >
          No post-kickoff changes logged yet. Check a message against Baseline
          v1 or log a request above.
        </div>
      ) : (
        <ul className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
          {entries.map((entry) => {
            const isOpen = openPushback?.id === entry.id;
            const channel = isOpen ? openPushback.channel : "whatsapp";
            const pushbackText = formatDiplomaticPushback(
              channel,
              title,
              entry,
              rateConfig.currency,
              baseline?.version
            );

            return (
              <li key={entry.id} className="py-4 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                      <span className="font-mono-data" style={{ color: "var(--fg-muted)" }}>
                        {entry.requestedDate}
                      </span>
                      <span aria-hidden="true" style={{ color: "var(--border-strong)" }}>
                        ·
                      </span>
                      <span className="font-medium" style={{ color: "var(--fg-secondary)" }}>
                        Impact: {entry.impact}
                      </span>
                      {(entry.estimatedCost ?? 0) > 0 && (
                        <>
                          <span aria-hidden="true" style={{ color: "var(--border-strong)" }}>
                            ·
                          </span>
                          <span
                            className="font-mono-data font-semibold"
                            style={{ color: "var(--fg-primary)" }}
                          >
                            Est. {formatMoney(entry.estimatedCost!, entry.currency ?? rateConfig.currency)}
                            {entry.estimatedHours ? ` (${entry.estimatedHours}h)` : ""}
                            {entry.estimatedDays ? ` · +${entry.estimatedDays}d` : ""}
                          </span>
                        </>
                      )}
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

                {/* Controls Row */}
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

                  <button
                    type="button"
                    onClick={() =>
                      setOpenPushback(
                        isOpen ? null : { id: entry.id, channel: "whatsapp" }
                      )
                    }
                    className="inline-flex h-7 items-center gap-1 px-2.5 text-xs font-semibold rounded whitespace-nowrap shrink-0 transition-colors duration-150"
                    style={{
                      backgroundColor: isOpen
                        ? "var(--accent)"
                        : "var(--accent-soft)",
                      color: isOpen ? "var(--accent-fg)" : "var(--accent-text)",
                    }}
                  >
                    <MessageCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
                    {isOpen ? "Hide Pushback" : "Diplomatic Pushback"}
                  </button>
                </div>

                {/* Diplomatic Pushback Reply Drawer */}
                {isOpen && (
                  <div
                    className="p-3.5 control-radius flex flex-col gap-2.5"
                    style={{
                      backgroundColor: "var(--bg-surface-alt)",
                      border: "1px solid var(--border-subtle)",
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setOpenPushback({ id: entry.id, channel: "whatsapp" })
                          }
                          className="px-2.5 py-1 text-xs font-semibold rounded whitespace-nowrap shrink-0"
                          style={{
                            backgroundColor:
                              channel === "whatsapp"
                                ? "var(--bg-surface)"
                                : "transparent",
                            color:
                              channel === "whatsapp"
                                ? "var(--fg-primary)"
                                : "var(--fg-muted)",
                            border:
                              channel === "whatsapp"
                                ? "1px solid var(--border-strong)"
                                : "1px solid transparent",
                          }}
                        >
                          WhatsApp Tone
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setOpenPushback({ id: entry.id, channel: "email" })
                          }
                          className="px-2.5 py-1 text-xs font-semibold rounded whitespace-nowrap shrink-0"
                          style={{
                            backgroundColor:
                              channel === "email"
                                ? "var(--bg-surface)"
                                : "transparent",
                            color:
                              channel === "email"
                                ? "var(--fg-primary)"
                                : "var(--fg-muted)",
                            border:
                              channel === "email"
                                ? "1px solid var(--border-strong)"
                                : "1px solid transparent",
                          }}
                        >
                          Email Tone
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onCopy(
                              formatDiplomaticPushback(
                                "whatsapp",
                                title,
                                entry,
                                rateConfig.currency,
                                baseline?.version
                              ),
                              "Copied pushback for WhatsApp!"
                            )
                          }
                          className="inline-flex h-7 items-center gap-1 px-2.5 text-xs font-semibold rounded whitespace-nowrap shrink-0"
                          style={{
                            backgroundColor: "var(--accent)",
                            color: "var(--accent-fg)",
                          }}
                        >
                          <MessageCircle className="h-3 w-3" aria-hidden="true" />
                          Copy WhatsApp
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onCopy(
                              formatDiplomaticPushback(
                                "email",
                                title,
                                entry,
                                rateConfig.currency,
                                baseline?.version
                              ),
                              "Copied pushback for Email!"
                            )
                          }
                          className="inline-flex h-7 items-center gap-1 px-2.5 text-xs font-semibold rounded whitespace-nowrap shrink-0"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            color: "var(--fg-primary)",
                            border: "1px solid var(--border-strong)",
                          }}
                        >
                          <Mail className="h-3 w-3" aria-hidden="true" />
                          Copy Email
                        </button>
                      </div>
                    </div>

                    <pre
                      className="whitespace-pre-wrap text-xs leading-relaxed font-mono-data p-3 rounded overflow-x-auto"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        color: "var(--fg-primary)",
                        border: "1px solid var(--border-subtle)",
                      }}
                    >
                      {pushbackText}
                    </pre>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
