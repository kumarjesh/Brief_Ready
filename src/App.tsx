import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  FileText,
  GitBranch,
  ListChecks,
  MessageSquareText,
  Quote,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react";
import type {
  AnalysisResult,
  AnalyzeApiResponse,
  BriefSummary,
  ChangeLogEntry,
  ClientQuestion,
  RateConfig,
  SavedBrief,
  ScopeBaseline,
  ScoreSnapshot,
  ThemeId,
  WorkspaceTab,
} from "./types/brief.ts";
import {
  validateRequirementQuotes,
  validateVagueQuotes,
} from "./lib/quoteValidator.ts";
import { detectVagueTerms } from "./lib/vagueDetector.ts";
import { calculateClarityScore } from "./lib/clarityScore.ts";
import { runLocalDeterministicParser } from "./lib/localParser.ts";
import { generateExplicitExclusions } from "./lib/exclusionsGenerator.ts";
import {
  deriveBriefTitle,
  loadRateConfig,
  loadSavedBriefs,
  loadSavedTheme,
  persistRateConfig,
  persistSavedBriefs,
  persistTheme,
} from "./lib/storage.ts";
import { Header } from "./components/Header.tsx";
import { IntakeView } from "./components/IntakeView.tsx";
import { MetricsBar } from "./components/MetricsBar.tsx";
import {
  SourceAnchorPane,
  type ActiveAnchor,
} from "./components/SourceAnchorPane.tsx";
import { ScopeAuditTab } from "./components/ScopeAuditTab.tsx";
import { BriefTab } from "./components/BriefTab.tsx";
import { QuestionsTab } from "./components/QuestionsTab.tsx";
import { ChangeLogTab } from "./components/ChangeLogTab.tsx";
import { Toast } from "./components/Toast.tsx";

const FALLBACK_BANNER_TEXT =
  "Live AI unavailable — switched to local deterministic mode";

function applyThemeToDocument(theme: ThemeId) {
  const root = document.documentElement;
  root.setAttribute("data-theme", theme);
  if (theme === "dark-focus") {
    root.classList.add("dark");
  } else {
    root.classList.remove("dark");
  }
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback
  }
  try {
    const el = document.createElement("textarea");
    el.value = text;
    el.setAttribute("readonly", "");
    el.style.position = "fixed";
    el.style.opacity = "0";
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

function finalizeClientValidation(
  rawText: string,
  incoming: AnalysisResult
): AnalysisResult {
  const validatedRequirements = validateRequirementQuotes(
    rawText,
    incoming.requirements
  );

  // Merge deterministic vague terms so subjective keywords are always caught
  const deterministicVague = detectVagueTerms(rawText);
  const existingTerms = new Set(
    deterministicVague.map((v) => v.term.toLowerCase())
  );
  const extraVerified = validateVagueQuotes(rawText, incoming.vagueTerms).filter(
    (v) => !existingTerms.has(v.term.toLowerCase())
  );

  return {
    ...incoming,
    requirements: validatedRequirements,
    vagueTerms: [...deterministicVague, ...extraVerified],
  };
}

export default function App() {
  const [theme, setTheme] = useState<ThemeId>(() => {
    const initial = loadSavedTheme();
    if (typeof document !== "undefined") {
      applyThemeToDocument(initial);
    }
    return initial;
  });

  const [savedBriefs, setSavedBriefs] = useState<SavedBrief[]>(() =>
    loadSavedBriefs()
  );
  const [rateConfig, setRateConfig] = useState<RateConfig>(() =>
    loadRateConfig()
  );
  const [activeBriefId, setActiveBriefId] = useState<string | null>(null);
  const [rawInput, setRawInput] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [intakeError, setIntakeError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("audit");
  const [mobilePane, setMobilePane] = useState<"source" | "review">("review");
  const [activeAnchor, setActiveAnchor] = useState<ActiveAnchor | null>(null);
  const [dismissedFallbackId, setDismissedFallbackId] = useState<string | null>(
    null
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    applyThemeToDocument(theme);
    persistTheme(theme);
  }, [theme]);

  useEffect(() => {
    persistSavedBriefs(savedBriefs);
  }, [savedBriefs]);

  useEffect(() => {
    persistRateConfig(rateConfig);
  }, [rateConfig]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const activeBrief = useMemo(
    () => savedBriefs.find((b) => b.id === activeBriefId) ?? null,
    [savedBriefs, activeBriefId]
  );

  const metrics = useMemo(
    () => (activeBrief ? calculateClarityScore(activeBrief.analysis) : null),
    [activeBrief]
  );

  // Backfill explicit exclusions for older briefs loaded from localStorage
  const activeBriefSummary = useMemo<BriefSummary | null>(() => {
    if (!activeBrief) return null;
    if (
      activeBrief.analysis.brief.exclusions &&
      activeBrief.analysis.brief.exclusions.length > 0
    ) {
      return activeBrief.analysis.brief;
    }
    return {
      ...activeBrief.analysis.brief,
      exclusions: generateExplicitExclusions(
        activeBrief.rawText,
        activeBrief.analysis
      ),
    };
  }, [activeBrief]);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 2400);
  }, []);

  const handleCopy = useCallback(
    async (text: string, label: string) => {
      const ok = await copyTextToClipboard(text);
      showToast(ok ? label : "Copy blocked by browser");
    },
    [showToast]
  );

  const updateActiveBrief = useCallback(
    (updater: (current: SavedBrief) => SavedBrief) => {
      if (!activeBriefId) return;
      setSavedBriefs((prev) =>
        prev.map((item) =>
          item.id === activeBriefId
            ? { ...updater(item), updatedAt: new Date().toISOString() }
            : item
        )
      );
    },
    [activeBriefId]
  );

  const handleAnalyze = useCallback(
    async (
      textOverride?: string,
      targetBriefId?: string | null,
      snapshotLabel?: string
    ) => {
      const text = (textOverride ?? rawInput).trim();
      if (text.length < 15) {
        setIntakeError(
          "Please paste at least 15 characters from the client message."
        );
        return;
      }

      setIntakeError(null);
      setIsAnalyzing(true);
      setActiveAnchor(null);

      let rawAnalysis: AnalysisResult;
      let usedFallback = false;
      let fallbackReason: string | undefined;

      try {
        const response = await fetch("/api/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ rawText: text }),
        });

        if (!response.ok) {
          throw new Error(`API returned HTTP ${response.status}`);
        }

        const contentType = response.headers.get("content-type") || "";
        if (!contentType.includes("application/json")) {
          throw new Error(
            `API route returned ${contentType || "non-JSON"} instead of JSON (check Vercel /api/analyze deployment)`
          );
        }

        const data = (await response.json()) as AnalyzeApiResponse;
        rawAnalysis = data.analysis;
        usedFallback = Boolean(data.usedFallback);
        fallbackReason = data.fallbackReason;
      } catch (err) {
        rawAnalysis = runLocalDeterministicParser(text);
        usedFallback = true;
        fallbackReason =
          err instanceof Error ? err.message : "Network error contacting API.";
      }

      // Run client-side verbatim quote-locking validator & merge vague detector
      const validatedAnalysis = finalizeClientValidation(text, rawAnalysis);
      const nextScore = calculateClarityScore(validatedAnalysis);
      const now = new Date().toISOString();

      if (targetBriefId) {
        const existing = savedBriefs.find((b) => b.id === targetBriefId);
        const priorScore = existing
          ? calculateClarityScore(existing.analysis)
          : null;

        setSavedBriefs((prev) =>
          prev.map((b) => {
            if (b.id !== targetBriefId) return b;
            const prevExclusions = b.analysis.brief.exclusions;
            const nextExclusions =
              prevExclusions && prevExclusions.length > 0
                ? prevExclusions
                : generateExplicitExclusions(text, validatedAnalysis);

            const baseHistory: ScoreSnapshot[] =
              b.scoreHistory && b.scoreHistory.length > 0
                ? b.scoreHistory
                : priorScore
                ? [
                    {
                      id: `snap-init-${b.id}`,
                      label: "Initial audit",
                      score: priorScore.score,
                      verdict: priorScore.verdict,
                      timestamp: b.createdAt,
                    },
                  ]
                : [];

            const nextSnapshot: ScoreSnapshot = {
              id: `snap-${Date.now()}`,
              label: snapshotLabel || "Re-audited",
              score: nextScore.score,
              verdict: nextScore.verdict,
              timestamp: now,
            };

            return {
              ...b,
              rawText: text,
              analysis: {
                ...validatedAnalysis,
                brief: {
                  ...validatedAnalysis.brief,
                  exclusions: nextExclusions,
                },
              },
              scoreHistory: [...baseHistory, nextSnapshot],
              updatedAt: now,
              usedFallback,
              fallbackReason,
            };
          })
        );
        setActiveBriefId(targetBriefId);
        if (usedFallback) setDismissedFallbackId(null);

        if (snapshotLabel && priorScore) {
          const delta = nextScore.score - priorScore.score;
          const deltaText = delta >= 0 ? `+${delta}%` : `${delta}%`;
          showToast(
            `${snapshotLabel}: ${priorScore.score}% → ${nextScore.score}% (${deltaText})`
          );
        }
      } else {
        const newId = `brief-${Date.now()}`;
        const defaultExclusions = generateExplicitExclusions(
          text,
          validatedAnalysis
        );
        const initialSnapshot: ScoreSnapshot = {
          id: `snap-${Date.now()}`,
          label: "Initial audit",
          score: nextScore.score,
          verdict: nextScore.verdict,
          timestamp: now,
        };
        const newBrief: SavedBrief = {
          id: newId,
          title: deriveBriefTitle(text, validatedAnalysis.brief.projectGoal),
          rawText: text,
          createdAt: now,
          updatedAt: now,
          analysis: {
            ...validatedAnalysis,
            brief: {
              ...validatedAnalysis.brief,
              exclusions: defaultExclusions,
            },
          },
          changeLog: [],
          scoreHistory: [initialSnapshot],
          usedFallback,
          fallbackReason,
        };
        setSavedBriefs((prev) => [newBrief, ...prev]);
        setActiveBriefId(newId);
        setActiveTab("audit");
        setMobilePane("review");
        setDismissedFallbackId(null);
      }

      setRawInput(text);
      setIsAnalyzing(false);
    },
    [rawInput, savedBriefs, showToast]
  );

  const handleAppendClientReply = useCallback(
    (replyText: string) => {
      if (!activeBrief) return;
      const clean = replyText.trim();
      if (!clean) return;
      const dateLabel = new Date().toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      });
      const combined = `${activeBrief.rawText.trim()}\n\n--- Client Reply (${dateLabel}) ---\n${clean}`;
      void handleAnalyze(combined, activeBrief.id, "Client reply");
    },
    [activeBrief, handleAnalyze]
  );

  const handleLockBaseline = useCallback(() => {
    if (!activeBrief || !metrics || !activeBriefSummary) return;
    const nextVersion = (activeBrief.baseline?.version ?? 0) + 1;
    const baseline: ScopeBaseline = {
      version: nextVersion,
      lockedAt: new Date().toISOString(),
      clarityScore: metrics.score,
      projectGoal: activeBriefSummary.projectGoal,
      timeline: activeBriefSummary.timeline,
      contentOwnership: activeBriefSummary.contentOwnership,
      acceptanceCriteria: activeBriefSummary.acceptanceCriteria,
      deliverables: activeBriefSummary.checklist.map((item) => item.text),
      exclusions: (activeBriefSummary.exclusions ?? [])
        .filter((e) => e.included)
        .map((e) => e.text),
    };
    updateActiveBrief((cur) => ({ ...cur, baseline }));
    showToast(`Baseline v${nextVersion} locked`);
  }, [activeBrief, activeBriefSummary, metrics, showToast, updateActiveBrief]);

  const handleUnlockBaseline = useCallback(() => {
    if (!activeBrief?.baseline) return;
    updateActiveBrief((cur) => ({ ...cur, baseline: undefined }));
    showToast("Baseline unlocked — edit and re-lock when ready");
  }, [activeBrief, showToast, updateActiveBrief]);

  const handleRegenerateExclusions = useCallback(() => {
    if (!activeBrief) return;
    const defaults = generateExplicitExclusions(
      activeBrief.rawText,
      activeBrief.analysis
    );
    updateActiveBrief((cur) => ({
      ...cur,
      analysis: {
        ...cur.analysis,
        brief: {
          ...cur.analysis.brief,
          exclusions: defaults,
        },
      },
    }));
    showToast("Default exclusions regenerated");
  }, [activeBrief, showToast, updateActiveBrief]);

  const handleNewRequest = useCallback(() => {
    setActiveBriefId(null);
    setRawInput("");
    setIntakeError(null);
    setActiveAnchor(null);
    setActiveTab("audit");
  }, []);

  const handleSelectBrief = useCallback(
    (id: string) => {
      const found = savedBriefs.find((b) => b.id === id);
      if (!found) return;
      setActiveBriefId(id);
      setRawInput(found.rawText);
      setActiveAnchor(null);
      setActiveTab("audit");
      setMobilePane("review");
    },
    [savedBriefs]
  );

  const handleDeleteBrief = useCallback(
    (id: string) => {
      setSavedBriefs((prev) => prev.filter((b) => b.id !== id));
      if (activeBriefId === id) {
        setActiveBriefId(null);
        setRawInput("");
        setActiveAnchor(null);
      }
      showToast("Brief deleted from local history");
    },
    [activeBriefId, showToast]
  );

  const showFallbackBanner =
    activeBrief &&
    activeBrief.usedFallback &&
    dismissedFallbackId !== activeBrief.id;

  const tabs: Array<{
    id: WorkspaceTab;
    label: string;
    shortLabel: string;
    count: number;
    icon: typeof ShieldCheck;
  }> = activeBrief
    ? [
        {
          id: "audit",
          label: "Scope Audit",
          shortLabel: "Audit",
          count:
            activeBrief.analysis.requirements.length +
            activeBrief.analysis.vagueTerms.length,
          icon: ShieldCheck,
        },
        {
          id: "brief",
          label: "Editable Brief & Checklist",
          shortLabel: "Brief",
          count: activeBrief.analysis.brief.checklist.length,
          icon: ListChecks,
        },
        {
          id: "questions",
          label: "Client Questions",
          shortLabel: "Questions",
          count: activeBrief.analysis.questions.length,
          icon: MessageSquareText,
        },
        {
          id: "changelog",
          label: "Change Log",
          shortLabel: "Changes",
          count: activeBrief.changeLog.length,
          icon: GitBranch,
        },
      ]
    : [];

  return (
    <div
      className="min-h-screen flex flex-col transition-colors duration-200"
      style={{
        backgroundColor: "var(--bg-canvas)",
        color: "var(--fg-primary)",
      }}
    >
      <Header
        theme={theme}
        onThemeChange={setTheme}
        savedBriefs={savedBriefs}
        activeBriefId={activeBriefId}
        onSelectBrief={handleSelectBrief}
        onDeleteBrief={handleDeleteBrief}
        onNewRequest={handleNewRequest}
      />

      {/* Fallback Banner */}
      {showFallbackBanner && (
        <div
          role="status"
          className="border-b"
          style={{
            backgroundColor: "var(--unclear-bg)",
            borderColor: "var(--unclear-border)",
            color: "var(--unclear-fg)",
          }}
        >
          <div className="mx-auto max-w-[1440px] px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
            <div className="flex items-start gap-2 min-w-0">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <div className="font-medium">{FALLBACK_BANNER_TEXT}</div>
                {activeBrief.fallbackReason && (
                  <div className="text-xs opacity-85 mt-0.5 break-words">
                    Reason: {activeBrief.fallbackReason}
                  </div>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isAnalyzing}
                onClick={() =>
                  handleAnalyze(activeBrief.rawText, activeBrief.id)
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded transition-opacity hover:opacity-85 whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  color: "var(--unclear-fg)",
                  border: "1px solid var(--unclear-border)",
                }}
              >
                <RefreshCw
                  className={`h-3 w-3 ${isAnalyzing ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                Retry Live AI
              </button>
              <button
                type="button"
                onClick={() => setDismissedFallbackId(activeBrief.id)}
                aria-label="Dismiss notice"
                className="p-1 rounded hover:bg-black/5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {!activeBrief || !metrics ? (
        <IntakeView
          rawInput={rawInput}
          onChangeInput={(val) => {
            setRawInput(val);
            if (intakeError) setIntakeError(null);
          }}
          onAnalyze={(override) => handleAnalyze(override, null)}
          isAnalyzing={isAnalyzing}
          errorMessage={intakeError}
        />
      ) : (
        <>
          <MetricsBar
            title={activeBrief.title}
            onUpdateTitle={(newTitle) =>
              updateActiveBrief((cur) => ({ ...cur, title: newTitle }))
            }
            metrics={metrics}
            baseline={activeBrief.baseline}
            scoreHistory={activeBrief.scoreHistory}
            onLockBaseline={handleLockBaseline}
            onUnlockBaseline={handleUnlockBaseline}
          />

          {/* Mobile Pane Switcher */}
          <div
            className="lg:hidden border-b px-4 py-2 flex items-center gap-1"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
            role="tablist"
            aria-label="Mobile view switcher"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mobilePane === "review"}
              onClick={() => setMobilePane("review")}
              className="flex-1 flex items-center justify-center gap-1.5 h-9 text-xs font-semibold control-radius transition-colors duration-150"
              style={{
                backgroundColor:
                  mobilePane === "review"
                    ? "var(--accent)"
                    : "var(--bg-surface-alt)",
                color:
                  mobilePane === "review"
                    ? "var(--accent-fg)"
                    : "var(--fg-secondary)",
              }}
            >
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              Review Workspace
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mobilePane === "source"}
              onClick={() => setMobilePane("source")}
              className="flex-1 flex items-center justify-center gap-1.5 h-9 text-xs font-semibold control-radius transition-colors duration-150"
              style={{
                backgroundColor:
                  mobilePane === "source"
                    ? "var(--accent)"
                    : "var(--bg-surface-alt)",
                color:
                  mobilePane === "source"
                    ? "var(--accent-fg)"
                    : "var(--fg-secondary)",
              }}
            >
              <Quote className="h-3.5 w-3.5" aria-hidden="true" />
              Source Message
            </button>
          </div>

          {/* Main Split-Pane Workspace */}
          <main className="flex-1 mx-auto w-full max-w-[1440px] px-4 sm:px-6 py-5 sm:py-6">
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(320px,38%)_1fr] gap-5 lg:gap-6 items-start">
              {/* Left Pane: Pinned Verbatim Source Anchor */}
              <div
                className={
                  mobilePane === "source" ? "block" : "hidden lg:block"
                }
              >
                <SourceAnchorPane
                  rawText={activeBrief.rawText}
                  requirements={activeBrief.analysis.requirements}
                  vagueTerms={activeBrief.analysis.vagueTerms}
                  activeAnchor={activeAnchor}
                  onSelectAnchor={(anchor) => {
                    setActiveAnchor(anchor);
                  }}
                  onReanalyze={(newRawText, label) =>
                    handleAnalyze(newRawText, activeBrief.id, label)
                  }
                  onAppendClientReply={handleAppendClientReply}
                  isAnalyzing={isAnalyzing}
                />
              </div>

              {/* Right Pane: 4-Tab Structured Review Workspace */}
              <section
                aria-label="Structured review workspace"
                className={`surface-card overflow-hidden ${
                  mobilePane === "review" ? "block" : "hidden lg:block"
                }`}
              >
                {/* Workspace Tabs */}
                <div
                  role="tablist"
                  aria-label="Review sections"
                  className="flex overflow-x-auto border-b px-2 sm:px-4"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-surface-alt)",
                  }}
                >
                  {tabs.map((tab) => {
                    const Icon = tab.icon;
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setActiveTab(tab.id)}
                        className="relative flex items-center gap-1.5 px-3 sm:px-4 py-3 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors duration-150"
                        style={{
                          color: active
                            ? "var(--accent-text)"
                            : "var(--fg-muted)",
                        }}
                      >
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="hidden sm:inline">{tab.label}</span>
                        <span className="sm:hidden">{tab.shortLabel}</span>
                        <span
                          className="font-mono-data text-xs tabular-nums opacity-75"
                        >
                          {tab.count}
                        </span>
                        {active && (
                          <span
                            className="absolute inset-x-2 bottom-0 h-0.5 rounded-t"
                            style={{ backgroundColor: "var(--accent)" }}
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Tab Panel Body */}
                <div className="p-4 sm:p-6">
                  {activeTab === "audit" && (
                    <ScopeAuditTab
                      requirements={activeBrief.analysis.requirements}
                      vagueTerms={activeBrief.analysis.vagueTerms}
                      activeAnchor={activeAnchor}
                      onHighlightAnchor={setActiveAnchor}
                      onJumpToSourceMobile={() => setMobilePane("source")}
                    />
                  )}

                  {activeTab === "brief" && activeBriefSummary && (
                    <BriefTab
                      title={activeBrief.title}
                      brief={activeBriefSummary}
                      metrics={metrics}
                      onChangeBrief={(nextBrief: BriefSummary) =>
                        updateActiveBrief((cur) => ({
                          ...cur,
                          analysis: {
                            ...cur.analysis,
                            brief: nextBrief,
                          },
                        }))
                      }
                      onRegenerateExclusions={handleRegenerateExclusions}
                      onCopy={handleCopy}
                    />
                  )}

                  {activeTab === "questions" && (
                    <QuestionsTab
                      title={activeBrief.title}
                      questions={activeBrief.analysis.questions}
                      onChangeQuestions={(nextQuestions: ClientQuestion[]) =>
                        updateActiveBrief((cur) => ({
                          ...cur,
                          analysis: {
                            ...cur.analysis,
                            questions: nextQuestions,
                          },
                        }))
                      }
                      onCopy={handleCopy}
                    />
                  )}

                  {activeTab === "changelog" && (
                    <ChangeLogTab
                      title={activeBrief.title}
                      entries={activeBrief.changeLog}
                      baseline={activeBrief.baseline}
                      rateConfig={rateConfig}
                      onChangeRateConfig={setRateConfig}
                      onLockBaseline={handleLockBaseline}
                      onChangeEntries={(nextEntries: ChangeLogEntry[]) =>
                        updateActiveBrief((cur) => ({
                          ...cur,
                          changeLog: nextEntries,
                        }))
                      }
                      onCopy={handleCopy}
                    />
                  )}
                </div>
              </section>
            </div>
          </main>
        </>
      )}

      <Toast message={toastMessage} />
    </div>
  );
}
