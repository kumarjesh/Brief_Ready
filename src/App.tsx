import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Clock,
  FileText,
  GitBranch,
  ListChecks,
  MessageSquareText,
  Quote,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import type {
  AnalysisResult,
  AnalyzeApiResponse,
  ApprovedAddon,
  BriefSummary,
  ChangeLogEntry,
  ClientQuestion,
  QaShareDoc,
  RateConfig,
  SavedBrief,
  ScopeBaseline,
  ScoreSnapshot,
  SignoffReceiptDoc,
  ThemeId,
  TimelineEvent,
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
import { formatMoney } from "./lib/exportFormatters.ts";
import {
  deriveBriefTitle,
  loadRateConfig,
  loadSavedBriefs,
  loadSavedTheme,
  persistRateConfig,
  persistSavedBriefs,
  persistTheme,
} from "./lib/storage.ts";
import { auth, googleProvider, testConnection } from "./lib/firebase.ts";
import {
  addTimelineEvent,
  createQaShare,
  createSignoffReceipt,
  deleteBriefFromFirestore,
  markQaShareImported,
  saveBriefToFirestore,
  subscribeQaShare,
  subscribeSignoffReceipt,
  subscribeTimeline,
  subscribeUserBriefs,
  type NewTimelineEventInput,
} from "./lib/firestoreRepo.ts";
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
import { TimelineTab } from "./components/TimelineTab.tsx";
import { PublicQaView } from "./components/PublicQaView.tsx";
import { PublicSignoffView } from "./components/PublicSignoffView.tsx";
import { ShareLinkModal } from "./components/ShareLinkModal.tsx";
import { DemoTourBar } from "./components/DemoTourBar.tsx";
import { DemoSignoffModal } from "./components/DemoSignoffModal.tsx";
import {
  DEMO_CHANGE_ENTRY_ID,
  DEMO_QA_SHARE,
  DEMO_SIGNOFF_RECEIPT,
  DEMO_STEPS,
  getDemoBriefForStep,
} from "./lib/demoData.ts";
import { Toast } from "./components/Toast.tsx";

const FALLBACK_BANNER_TEXT =
  "Live AI unavailable — switched to local deterministic mode";

function formatQaReplyForAudit(share: QaShareDoc): string {
  const lines: string[] = [];
  if (share.clientName.trim()) {
    lines.push(`Client: ${share.clientName.trim()}`);
  }
  share.questions.forEach((q, i) => {
    const ans = q.answer.trim();
    if (ans) {
      lines.push(`Q${i + 1}: ${q.question}\nA${i + 1}: ${ans}`);
    }
  });
  if (share.clientNote.trim()) {
    lines.push(`Additional Note: ${share.clientNote.trim()}`);
  }
  return lines.join("\n\n").trim();
}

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
  // Detect public client share links before initializing workspace state
  const shareRoute = useMemo(() => {
    if (typeof window === "undefined") {
      return { qaId: null as string | null, signoffId: null as string | null };
    }
    const params = new URLSearchParams(window.location.search);
    return {
      qaId: params.get("qa")?.trim() || null,
      signoffId: params.get("signoff")?.trim() || null,
    };
  }, []);

  const [theme, setTheme] = useState<ThemeId>(() => {
    const initial = loadSavedTheme();
    if (typeof document !== "undefined") {
      applyThemeToDocument(initial);
    }
    return initial;
  });

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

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

  // Round 3 cloud state
  const [cloudBriefIds, setCloudBriefIds] = useState<Set<string>>(
    () => new Set()
  );
  const [cloudTimeline, setCloudTimeline] = useState<TimelineEvent[]>([]);
  const [activeQaShare, setActiveQaShare] = useState<QaShareDoc | null>(null);
  const [activeSignoff, setActiveSignoff] = useState<SignoffReceiptDoc | null>(
    null
  );
  const [isCreatingShare, setIsCreatingShare] = useState(false);
  const [isCreatingSignoff, setIsCreatingSignoff] = useState(false);
  const [shareModal, setShareModal] = useState<{
    title: string;
    description: string;
    url: string;
    badgeText?: string;
  } | null>(null);

  // Isolated in-memory interactive demo walkthrough state (never hits Firestore/localStorage)
  const [demoStep, setDemoStep] = useState<number | null>(null);
  const [demoBrief, setDemoBrief] = useState<SavedBrief | null>(null);
  const [showDemoSignoff, setShowDemoSignoff] = useState(false);
  const isDemoActive = demoStep !== null && demoBrief !== null;

  const dirtyBriefIdsRef = useRef<Set<string>>(new Set());
  const saveTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map()
  );
  const savedBriefsRef = useRef<SavedBrief[]>(savedBriefs);
  const cloudBriefIdsRef = useRef<Set<string>>(cloudBriefIds);
  const notifiedQaIdsRef = useRef<Set<string>>(new Set());
  const loggedSignoffIdsRef = useRef<Set<string>>(new Set());

  savedBriefsRef.current = savedBriefs;
  cloudBriefIdsRef.current = cloudBriefIds;

  const isCloudUser = Boolean(authReady && user && user.emailVerified);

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
      saveTimersRef.current.forEach((t) => clearTimeout(t));
      saveTimersRef.current.clear();
    };
  }, []);

  // Auth Readiness Gate & Firestore startup connection test
  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const activeBrief = useMemo(
    () =>
      isDemoActive
        ? demoBrief
        : savedBriefs.find((b) => b.id === activeBriefId) ?? null,
    [isDemoActive, demoBrief, savedBriefs, activeBriefId]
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

  const activeTimeline = useMemo<TimelineEvent[]>(() => {
    if (!activeBrief) return [];
    const localEvents = activeBrief.timeline ?? [];
    if (isDemoActive || !isCloudUser || cloudTimeline.length === 0) {
      return localEvents;
    }
    const cloudIds = new Set(cloudTimeline.map((e) => e.id));
    const unsynced = localEvents.filter((e) => !cloudIds.has(e.id));
    return [...cloudTimeline, ...unsynced].sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [activeBrief, cloudTimeline, isCloudUser, isDemoActive]);

  const effectiveQaShare = useMemo<QaShareDoc | null>(
    () => (isDemoActive ? (demoStep >= 2 ? DEMO_QA_SHARE : null) : activeQaShare),
    [isDemoActive, demoStep, activeQaShare]
  );

  const effectiveSignoff = useMemo<SignoffReceiptDoc | null>(
    () =>
      isDemoActive ? (demoStep >= 4 ? DEMO_SIGNOFF_RECEIPT : null) : activeSignoff,
    [isDemoActive, demoStep, activeSignoff]
  );

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 2800);
  }, []);

  const handleCopy = useCallback(
    async (text: string, label: string) => {
      const ok = await copyTextToClipboard(text);
      showToast(ok ? label : "Copy blocked by browser");
    },
    [showToast]
  );

  // Subscribe to signed-in user's Firestore briefs (never writes inside onSnapshot)
  useEffect(() => {
    if (!isCloudUser || !user || shareRoute.qaId || shareRoute.signoffId) {
      return;
    }
    const unsub = subscribeUserBriefs(
      user.uid,
      (cloudBriefs) => {
        setCloudBriefIds(new Set(cloudBriefs.map((b) => b.id)));
        setSavedBriefs((prev) => {
          const map = new Map<string, SavedBrief>();
          // Keep existing local-only briefs and dirty in-flight edits
          for (const local of prev) {
            map.set(local.id, local);
          }
          for (const remote of cloudBriefs) {
            if (dirtyBriefIdsRef.current.has(remote.id)) continue;
            const existing = map.get(remote.id);
            map.set(remote.id, {
              ...remote,
              timeline: existing?.timeline ?? remote.timeline ?? [],
            });
          }
          return Array.from(map.values()).sort(
            (a, b) =>
              new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
          );
        });
      },
      () => {
        // Error logged by handleFirestoreError; keep local state usable
      }
    );
    return () => unsub();
  }, [isCloudUser, user, shareRoute.qaId, shareRoute.signoffId]);

  const markBriefInCloud = useCallback((briefId: string) => {
    setCloudBriefIds((prev) => {
      if (prev.has(briefId)) return prev;
      const next = new Set(prev);
      next.add(briefId);
      return next;
    });
  }, []);

  const ensureBriefInCloud = useCallback(
    async (briefId: string, briefOverride?: SavedBrief): Promise<boolean> => {
      if (!isCloudUser || !user) return false;
      if (cloudBriefIdsRef.current.has(briefId)) return true;
      const target =
        briefOverride ?? savedBriefsRef.current.find((b) => b.id === briefId);
      if (!target) return false;
      await saveBriefToFirestore(user.uid, target);
      markBriefInCloud(briefId);
      return true;
    },
    [isCloudUser, user, markBriefInCloud]
  );

  const scheduleCloudSave = useCallback(
    (briefId: string) => {
      if (!isCloudUser || !user) return;
      dirtyBriefIdsRef.current.add(briefId);
      const existingTimer = saveTimersRef.current.get(briefId);
      if (existingTimer) clearTimeout(existingTimer);

      const timer = setTimeout(() => {
        saveTimersRef.current.delete(briefId);
        const latest = savedBriefsRef.current.find((b) => b.id === briefId);
        if (!latest) {
          dirtyBriefIdsRef.current.delete(briefId);
          return;
        }
        saveBriefToFirestore(user.uid, latest)
          .then(() => {
            dirtyBriefIdsRef.current.delete(briefId);
            markBriefInCloud(briefId);
          })
          .catch(() => {
            // Logged by handleFirestoreError
          });
      }, 1200);

      saveTimersRef.current.set(briefId, timer);
    },
    [isCloudUser, user, markBriefInCloud]
  );

  const logTimelineEvent = useCallback(
    (briefId: string, input: NewTimelineEventInput) => {
      const localEvent: TimelineEvent = {
        id: `evt-local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        briefId,
        ownerId: user?.uid ?? "local",
        eventType: input.eventType,
        label: input.label,
        content: input.content,
        source: input.source,
        scoreBefore: input.scoreBefore,
        scoreAfter: input.scoreAfter,
        verdict: input.verdict,
        baselineVersion: input.baselineVersion,
        createdAt: new Date().toISOString(),
      };

      if (isDemoActive) {
        setDemoBrief((prev) =>
          prev ? { ...prev, timeline: [localEvent, ...(prev.timeline ?? [])] } : prev
        );
        return;
      }

      setSavedBriefs((prev) =>
        prev.map((b) =>
          b.id === briefId
            ? { ...b, timeline: [localEvent, ...(b.timeline ?? [])] }
            : b
        )
      );

      if (isCloudUser && user) {
        ensureBriefInCloud(briefId)
          .then((ready) => {
            if (!ready) return null;
            return addTimelineEvent(user.uid, briefId, input);
          })
          .then((persisted) => {
            if (!persisted) return;
            setSavedBriefs((prev) =>
              prev.map((b) =>
                b.id === briefId
                  ? {
                      ...b,
                      timeline: (b.timeline ?? []).map((e) =>
                        e.id === localEvent.id ? persisted : e
                      ),
                    }
                  : b
              )
            );
          })
          .catch(() => {
            // Keep local event visible even if network fails
          });
      }
    },
    [isDemoActive, isCloudUser, user, ensureBriefInCloud]
  );

  // Live subscription to active brief's Timeline subcollection (only once parent brief exists in cloud)
  const activeBriefInCloud = Boolean(
    activeBriefId && cloudBriefIds.has(activeBriefId)
  );
  useEffect(() => {
    if (
      !isCloudUser ||
      !user ||
      !activeBriefId ||
      shareRoute.qaId ||
      shareRoute.signoffId
    ) {
      setCloudTimeline([]);
      return;
    }
    if (!activeBriefInCloud) {
      // Ensure a local-only active brief is uploaded once before subscribing to its timeline
      void ensureBriefInCloud(activeBriefId).catch(() => {});
      setCloudTimeline([]);
      return;
    }
    const unsub = subscribeTimeline(user.uid, activeBriefId, (events) => {
      setCloudTimeline(events);
    });
    return () => unsub();
  }, [
    isCloudUser,
    user,
    activeBriefId,
    activeBriefInCloud,
    shareRoute.qaId,
    shareRoute.signoffId,
    ensureBriefInCloud,
  ]);

  // Live subscription to active Q&A Share link
  useEffect(() => {
    const shareId = activeBrief?.activeQaShareId;
    if (!isCloudUser || !shareId || shareRoute.qaId || shareRoute.signoffId) {
      setActiveQaShare(null);
      return;
    }
    const unsub = subscribeQaShare(shareId, (doc) => {
      setActiveQaShare(doc);
      if (
        doc &&
        doc.status === "submitted" &&
        !doc.importedToBrief &&
        !notifiedQaIdsRef.current.has(doc.shareId)
      ) {
        notifiedQaIdsRef.current.add(doc.shareId);
        showToast("Client answered your Q&A link! Open Questions to import.");
      }
    });
    return () => unsub();
  }, [
    isCloudUser,
    activeBrief?.activeQaShareId,
    shareRoute.qaId,
    shareRoute.signoffId,
    showToast,
  ]);

  // Live subscription to active Scope Sign-Off Receipt
  useEffect(() => {
    const receiptId = activeBrief?.activeSignoffId;
    if (!isCloudUser || !receiptId || shareRoute.qaId || shareRoute.signoffId) {
      setActiveSignoff(null);
      return;
    }
    const unsub = subscribeSignoffReceipt(receiptId, (doc) => {
      setActiveSignoff(doc);
      if (
        doc &&
        doc.status === "confirmed" &&
        activeBriefId &&
        !loggedSignoffIdsRef.current.has(doc.receiptId)
      ) {
        loggedSignoffIdsRef.current.add(doc.receiptId);
        const alreadyLogged = (activeBrief?.timeline ?? []).some(
          (e) =>
            e.eventType === "signoff_confirmed" &&
            e.content.includes(doc.clientSignedName)
        );
        if (!alreadyLogged) {
          logTimelineEvent(activeBriefId, {
            eventType: "signoff_confirmed",
            label: `Scope signed off by ${doc.clientSignedName}`,
            content: [
              `Baseline v${doc.baselineVersion} confirmed electronically`,
              doc.clientCompany ? `Company: ${doc.clientCompany}` : "",
              doc.clientComment ? `Comment: "${doc.clientComment}"` : "",
            ]
              .filter(Boolean)
              .join("\n"),
            source: "client",
            baselineVersion: doc.baselineVersion,
            verdict: "Confirmed",
          });
          showToast(
            `${doc.clientSignedName} signed off on Baseline v${doc.baselineVersion}!`
          );
        }
      }
    });
    return () => unsub();
  }, [
    isCloudUser,
    activeBrief?.activeSignoffId,
    activeBrief?.timeline,
    activeBriefId,
    shareRoute.qaId,
    shareRoute.signoffId,
    logTimelineEvent,
    showToast,
  ]);

  const handleSignIn = useCallback(async (): Promise<User | null> => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      showToast(
        `Signed in as ${result.user.displayName || result.user.email || "user"}`
      );
      return result.user;
    } catch (err) {
      const code =
        err && typeof err === "object" && "code" in err
          ? String((err as { code: unknown }).code)
          : "";
      if (code === "auth/popup-closed-by-user") {
        return null;
      }
      showToast("Sign-in failed. Please allow popups and try again.");
      return null;
    }
  }, [showToast]);

  const handleSignOut = useCallback(async () => {
    try {
      await signOut(auth);
      setCloudBriefIds(new Set());
      setCloudTimeline([]);
      setActiveQaShare(null);
      setActiveSignoff(null);
      showToast("Signed out — working locally in this browser");
    } catch {
      showToast("Could not sign out right now");
    }
  }, [showToast]);

  const updateActiveBrief = useCallback(
    (updater: (current: SavedBrief) => SavedBrief) => {
      if (isDemoActive) {
        setDemoBrief((prev) =>
          prev ? { ...updater(prev), updatedAt: new Date().toISOString() } : prev
        );
        return;
      }
      if (!activeBriefId) return;
      setSavedBriefs((prev) =>
        prev.map((item) =>
          item.id === activeBriefId
            ? { ...updater(item), updatedAt: new Date().toISOString() }
            : item
        )
      );
      scheduleCloudSave(activeBriefId);
    },
    [isDemoActive, activeBriefId, scheduleCloudSave]
  );

  const goToDemoStep = useCallback((step: number) => {
    const clamped = Math.min(DEMO_STEPS.length, Math.max(1, step));
    const meta = DEMO_STEPS.find((s) => s.step === clamped) ?? DEMO_STEPS[0];
    setDemoStep(clamped);
    setDemoBrief(getDemoBriefForStep(clamped));
    setActiveAnchor(null);
    setActiveTab(meta.tab);
    setMobilePane("review");
    setShowDemoSignoff(clamped === 4);
  }, []);

  const handleStartDemo = useCallback(() => {
    setIntakeError(null);
    goToDemoStep(1);
  }, [goToDemoStep]);

  const handleExitDemo = useCallback(() => {
    setDemoStep(null);
    setDemoBrief(null);
    setShowDemoSignoff(false);
    setActiveAnchor(null);
    setActiveTab("audit");
  }, []);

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
        scheduleCloudSave(targetBriefId);
        setActiveBriefId(targetBriefId);
        if (usedFallback) setDismissedFallbackId(null);

        if (snapshotLabel && priorScore) {
          const delta = nextScore.score - priorScore.score;
          const deltaText = delta >= 0 ? `+${delta}%` : `${delta}%`;
          showToast(
            `${snapshotLabel}: ${priorScore.score}% → ${nextScore.score}% (${deltaText})`
          );
          logTimelineEvent(targetBriefId, {
            eventType: snapshotLabel.toLowerCase().includes("q&a")
              ? "qa_submitted"
              : "client_reply",
            label: snapshotLabel,
            content: `Re-audited brief after "${snapshotLabel}".`,
            source: "client",
            scoreBefore: priorScore.score,
            scoreAfter: nextScore.score,
            verdict: nextScore.verdict,
          });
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
        const initialEvent: TimelineEvent = {
          id: `evt-init-${Date.now()}`,
          briefId: newId,
          ownerId: user?.uid ?? "local",
          eventType: "initial_brief",
          label: "Initial client request analyzed",
          content: text,
          source: "client",
          scoreAfter: nextScore.score,
          verdict: nextScore.verdict,
          createdAt: now,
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
          timeline: [initialEvent],
          usedFallback,
          fallbackReason,
        };
        setSavedBriefs((prev) => [newBrief, ...prev]);
        setActiveBriefId(newId);
        setActiveTab("audit");
        setMobilePane("review");
        setDismissedFallbackId(null);

        if (isCloudUser && user) {
          saveBriefToFirestore(user.uid, newBrief)
            .then(() => {
              markBriefInCloud(newId);
              return addTimelineEvent(user.uid, newId, {
                eventType: "initial_brief",
                label: initialEvent.label,
                content: initialEvent.content,
                source: "client",
                scoreAfter: nextScore.score,
                verdict: nextScore.verdict,
              });
            })
            .catch(() => {
              // Keep local state working
            });
        }
      }

      setRawInput(text);
      setIsAnalyzing(false);
    },
    [
      rawInput,
      savedBriefs,
      showToast,
      scheduleCloudSave,
      logTimelineEvent,
      markBriefInCloud,
      user,
      isCloudUser,
    ]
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

  const handleCreateQaShareLink = useCallback(async () => {
    if (!activeBrief) return;
    const selected = activeBrief.analysis.questions.filter((q) => q.selected);
    if (selected.length === 0) {
      showToast("Select at least one question to share.");
      return;
    }

    let authedUser = isCloudUser ? user : null;
    if (!authedUser) {
      authedUser = await handleSignIn();
      if (!authedUser || !authedUser.emailVerified) return;
    }

    setIsCreatingShare(true);
    try {
      const freelancerName =
        authedUser.displayName ||
        authedUser.email?.split("@")[0] ||
        "Project Lead";
      const { shareId, url } = await createQaShare(
        authedUser.uid,
        freelancerName,
        activeBrief,
        selected
      );
      markBriefInCloud(activeBrief.id);
      updateActiveBrief((cur) => ({ ...cur, activeQaShareId: shareId }));
      setShareModal({
        title: "Shareable Client Q&A Link",
        description:
          "Send this private link to your client. They can answer all questions without creating an account, and replies sync straight back here.",
        url,
        badgeText: `${selected.length} question${selected.length === 1 ? "" : "s"}`,
      });
      showToast("Shareable Q&A link created!");
    } catch (err) {
      let reason = "Please retry.";
      if (err instanceof Error) {
        try {
          const parsed = JSON.parse(err.message) as { error?: string };
          if (parsed?.error) reason = parsed.error;
        } catch {
          reason = err.message;
        }
      }
      showToast(`Could not create Q&A link: ${reason}`);
    } finally {
      setIsCreatingShare(false);
    }
  }, [
    activeBrief,
    isCloudUser,
    user,
    handleSignIn,
    markBriefInCloud,
    updateActiveBrief,
    showToast,
  ]);

  const handleImportQaAnswers = useCallback(
    async (share: QaShareDoc) => {
      if (!activeBrief) return;
      const formatted = formatQaReplyForAudit(share);
      if (!formatted) {
        showToast("No written answers found to import.");
        return;
      }
      const dateLabel = new Date().toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      });
      const combined = `${activeBrief.rawText.trim()}\n\n--- Client Q&A Link Reply (${dateLabel}) ---\n${formatted}`;
      await handleAnalyze(combined, activeBrief.id, "Q&A Link reply");

      if (isCloudUser) {
        markQaShareImported(share.shareId).catch(() => {
          // Non-fatal
        });
      }
      setActiveQaShare((cur) =>
        cur && cur.shareId === share.shareId
          ? { ...cur, importedToBrief: true }
          : cur
      );
    },
    [activeBrief, handleAnalyze, isCloudUser, showToast]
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
    logTimelineEvent(activeBrief.id, {
      eventType: "baseline_locked",
      label: `Baseline v${nextVersion} locked`,
      content: `${baseline.deliverables.length} deliverables and ${baseline.exclusions.length} exclusions frozen at ${metrics.score}% clarity.`,
      source: "freelancer",
      baselineVersion: nextVersion,
      scoreAfter: metrics.score,
      verdict: metrics.verdict,
    });
    showToast(`Baseline v${nextVersion} locked`);
  }, [
    activeBrief,
    activeBriefSummary,
    metrics,
    showToast,
    updateActiveBrief,
    logTimelineEvent,
  ]);

  const handleUnlockBaseline = useCallback(() => {
    if (!activeBrief?.baseline) return;
    updateActiveBrief((cur) => ({ ...cur, baseline: undefined }));
    showToast("Baseline unlocked — edit and re-lock when ready");
  }, [activeBrief, showToast, updateActiveBrief]);

  const handleCreateSignoff = useCallback(async () => {
    if (!activeBrief || !activeBrief.baseline) return;

    let authedUser = isCloudUser ? user : null;
    if (!authedUser) {
      authedUser = await handleSignIn();
      if (!authedUser || !authedUser.emailVerified) return;
    }

    setIsCreatingSignoff(true);
    try {
      const freelancerName =
        authedUser.displayName ||
        authedUser.email?.split("@")[0] ||
        "Project Lead";
      const approvedAddons: ApprovedAddon[] = activeBrief.changeLog
        .filter((entry) => entry.status === "Approved")
        .map((entry) => ({
          description: entry.description,
          costLabel:
            typeof entry.estimatedCost === "number" && entry.estimatedCost > 0
              ? formatMoney(
                  entry.estimatedCost,
                  entry.currency ?? rateConfig.currency
                )
              : "Agreed",
          days: entry.estimatedDays ?? 0,
        }));

      const { receiptId, url } = await createSignoffReceipt(
        authedUser.uid,
        freelancerName,
        activeBrief,
        activeBrief.baseline,
        approvedAddons
      );
      markBriefInCloud(activeBrief.id);
      updateActiveBrief((cur) => ({ ...cur, activeSignoffId: receiptId }));
      setShareModal({
        title: "One-Page Scope Sign-Off Receipt",
        description:
          "Share this printable agreement page with your client. They can review deliverables, exclusions, and approved add-ons, save a PDF, and confirm scope without logging in.",
        url,
        badgeText: `Baseline v${activeBrief.baseline.version}`,
      });
      showToast("Scope Sign-Off Receipt created!");
    } catch (err) {
      let reason = "Please retry.";
      if (err instanceof Error) {
        try {
          const parsed = JSON.parse(err.message) as { error?: string };
          if (parsed?.error) reason = parsed.error;
        } catch {
          reason = err.message;
        }
      }
      showToast(`Could not create receipt: ${reason}`);
    } finally {
      setIsCreatingSignoff(false);
    }
  }, [
    activeBrief,
    isCloudUser,
    user,
    handleSignIn,
    rateConfig.currency,
    markBriefInCloud,
    updateActiveBrief,
    showToast,
  ]);

  const handleOpenActiveSignoff = useCallback(() => {
    if (!activeSignoff) return;
    const url = `${window.location.origin}/?signoff=${encodeURIComponent(
      activeSignoff.receiptId
    )}`;
    setShareModal({
      title: "One-Page Scope Sign-Off Receipt",
      description:
        activeSignoff.status === "confirmed"
          ? `Confirmed electronically by ${activeSignoff.clientSignedName}. Open the page anytime to print or save as PDF.`
          : "Waiting for client confirmation. Share this link so they can review and confirm scope.",
      url,
      badgeText:
        activeSignoff.status === "confirmed"
          ? "Confirmed"
          : `Baseline v${activeSignoff.baselineVersion}`,
    });
  }, [activeSignoff]);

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
    setDemoStep(null);
    setDemoBrief(null);
    setShowDemoSignoff(false);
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
      setDemoStep(null);
      setDemoBrief(null);
      setShowDemoSignoff(false);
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
      const pendingTimer = saveTimersRef.current.get(id);
      if (pendingTimer) {
        clearTimeout(pendingTimer);
        saveTimersRef.current.delete(id);
      }
      dirtyBriefIdsRef.current.delete(id);

      const wasInCloud = cloudBriefIdsRef.current.has(id);
      if (wasInCloud) {
        setCloudBriefIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
      }

      setSavedBriefs((prev) => prev.filter((b) => b.id !== id));
      if (isCloudUser && wasInCloud) {
        deleteBriefFromFirestore(id).catch(() => {
          // Logged by handleFirestoreError
        });
      }
      if (activeBriefId === id) {
        setActiveBriefId(null);
        setRawInput("");
        setActiveAnchor(null);
      }
      showToast(
        isCloudUser && wasInCloud
          ? "Brief deleted"
          : "Brief deleted from local history"
      );
    },
    [activeBriefId, isCloudUser, showToast]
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
        {
          id: "timeline",
          label: "Timeline",
          shortLabel: "Timeline",
          count: activeTimeline.length,
          icon: Clock,
        },
      ]
    : [];

  // Standalone public client views (zero login required)
  if (shareRoute.qaId) {
    return <PublicQaView shareId={shareRoute.qaId} />;
  }
  if (shareRoute.signoffId) {
    return <PublicSignoffView receiptId={shareRoute.signoffId} />;
  }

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
        user={user}
        authReady={authReady}
        onSignIn={() => void handleSignIn()}
        onSignOut={() => void handleSignOut()}
      />

      {/* Interactive Demo Tour Bar */}
      {isDemoActive && demoStep !== null && (
        <DemoTourBar
          currentStep={demoStep}
          onSelectStep={goToDemoStep}
          onExit={handleExitDemo}
        />
      )}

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
          onStartDemo={handleStartDemo}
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
            activeSignoff={effectiveSignoff}
            isCreatingSignoff={isCreatingSignoff}
            onCreateSignoff={() =>
              isDemoActive
                ? setShowDemoSignoff(true)
                : void handleCreateSignoff()
            }
            onOpenActiveSignoff={() =>
              isDemoActive
                ? setShowDemoSignoff(true)
                : handleOpenActiveSignoff()
            }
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
                      activeQaShare={effectiveQaShare}
                      isCreatingShare={isCreatingShare}
                      isAnalyzing={isAnalyzing}
                      onCreateShareLink={() =>
                        isDemoActive
                          ? goToDemoStep(2)
                          : void handleCreateQaShareLink()
                      }
                      onImportShareAnswers={(share) =>
                        isDemoActive
                          ? goToDemoStep(2)
                          : void handleImportQaAnswers(share)
                      }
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
                      defaultOpenPushbackId={
                        isDemoActive && demoStep !== null && demoStep >= 3
                          ? DEMO_CHANGE_ENTRY_ID
                          : undefined
                      }
                      onChangeEntries={(nextEntries: ChangeLogEntry[]) => {
                        if (nextEntries.length > activeBrief.changeLog.length) {
                          const added = nextEntries[0];
                          if (added) {
                            logTimelineEvent(activeBrief.id, {
                              eventType: "change_logged",
                              label: "Change request logged",
                              content: added.description,
                              source: "client",
                              verdict: added.status,
                            });
                          }
                        }
                        updateActiveBrief((cur) => ({
                          ...cur,
                          changeLog: nextEntries,
                        }));
                      }}
                      onCopy={handleCopy}
                    />
                  )}

                  {activeTab === "timeline" && (
                    <TimelineTab
                      events={activeTimeline}
                      isCloudSynced={isCloudUser && !isDemoActive}
                      onAddNote={(label, content, source) =>
                        logTimelineEvent(activeBrief.id, {
                          eventType:
                            source === "client" ? "client_reply" : "initial_brief",
                          label,
                          content,
                          source,
                        })
                      }
                    />
                  )}
                </div>
              </section>
            </div>
          </main>
        </>
      )}

      {isDemoActive && showDemoSignoff && (
        <DemoSignoffModal
          receipt={DEMO_SIGNOFF_RECEIPT}
          onContinueToTimeline={() => goToDemoStep(5)}
          onClose={() => setShowDemoSignoff(false)}
        />
      )}

      {shareModal && (
        <ShareLinkModal
          title={shareModal.title}
          description={shareModal.description}
          url={shareModal.url}
          badgeText={shareModal.badgeText}
          onCopy={handleCopy}
          onClose={() => setShareModal(null)}
        />
      )}

      <Toast message={toastMessage} />
    </div>
  );
}
