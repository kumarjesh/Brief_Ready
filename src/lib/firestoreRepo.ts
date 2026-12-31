import {
  Timestamp,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from "firebase/firestore";
import {
  OperationType,
  db,
  generateShareToken,
  handleFirestoreError,
  sanitizeFirestoreId,
} from "./firebase.ts";
import { calculateClarityScore } from "./clarityScore.ts";
import type {
  ApprovedAddon,
  ClientQuestion,
  QaShareDoc,
  QaShareItem,
  SavedBrief,
  ScopeBaseline,
  SignoffReceiptDoc,
  TimelineEvent,
  TimelineEventType,
} from "../types/brief.ts";

// Mirror firebase-blueprint.json boundary constants verbatim
const MAX_TITLE = 200;
const MAX_RAW_TEXT = 25000;
const MAX_FALLBACK_REASON = 500;
const MAX_LABEL = 120;
const MAX_EVENT_CONTENT = 10000;
const MAX_NAME = 120;
const MAX_CLIENT_NOTE = 2000;
const MAX_COMMENT = 1000;
const MAX_SHARE_QUESTIONS = 30;
const MAX_BRIEF_LIST = 60;
const MAX_LOGS = 100;
const MAX_DELIVERABLES = 50;

function clamp(str: string, max: number): string {
  return str.slice(0, max);
}

function toIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === "string" && val.trim()) return val;
  return new Date().toISOString();
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value && typeof value === "object" && !(value instanceof Timestamp)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function buildBriefPayload(ownerId: string, brief: SavedBrief) {
  const metrics = calculateClarityScore(brief.analysis);
  const payload: Record<string, unknown> = {
    ownerId,
    title: clamp(brief.title.trim() || "Untitled Brief", MAX_TITLE),
    rawText: clamp(brief.rawText.trim() || "(empty)", MAX_RAW_TEXT),
    analysis: stripUndefined({
      requirements: brief.analysis.requirements.slice(0, MAX_BRIEF_LIST),
      vagueTerms: brief.analysis.vagueTerms.slice(0, MAX_BRIEF_LIST),
      brief: {
        ...brief.analysis.brief,
        checklist: brief.analysis.brief.checklist.slice(0, MAX_BRIEF_LIST),
        exclusions: (brief.analysis.brief.exclusions ?? []).slice(0, MAX_BRIEF_LIST),
      },
      questions: brief.analysis.questions.slice(0, MAX_BRIEF_LIST),
    }),
    changeLog: stripUndefined(brief.changeLog.slice(0, MAX_LOGS)),
    scoreHistory: stripUndefined((brief.scoreHistory ?? []).slice(0, MAX_LOGS)),
    clarityScore: Math.min(100, Math.max(0, metrics.score)),
    clarityVerdict: metrics.verdict,
    usedFallback: Boolean(brief.usedFallback),
  };

  if (brief.fallbackReason) {
    payload.fallbackReason = clamp(brief.fallbackReason, MAX_FALLBACK_REASON);
  }
  if (brief.activeQaShareId) {
    payload.activeQaShareId = sanitizeFirestoreId(brief.activeQaShareId).slice(0, 64);
  }
  if (brief.activeSignoffId) {
    payload.activeSignoffId = sanitizeFirestoreId(brief.activeSignoffId).slice(0, 64);
  }
  if (brief.baseline) {
    payload.baseline = stripUndefined(brief.baseline);
  }

  return payload;
}

function mapDocToBrief(id: string, data: Record<string, unknown>): SavedBrief {
  const brief: SavedBrief = {
    id,
    title: typeof data.title === "string" ? data.title : "Untitled Brief",
    rawText: typeof data.rawText === "string" ? data.rawText : "",
    createdAt: toIso(data.createdAt),
    updatedAt: toIso(data.updatedAt),
    analysis: data.analysis as SavedBrief["analysis"],
    changeLog: Array.isArray(data.changeLog)
      ? (data.changeLog as SavedBrief["changeLog"])
      : [],
    scoreHistory: Array.isArray(data.scoreHistory)
      ? (data.scoreHistory as SavedBrief["scoreHistory"])
      : [],
    usedFallback: Boolean(data.usedFallback),
  };

  if (typeof data.fallbackReason === "string") {
    brief.fallbackReason = data.fallbackReason;
  }
  if (data.baseline && typeof data.baseline === "object") {
    brief.baseline = data.baseline as ScopeBaseline;
  }
  if (typeof data.activeQaShareId === "string" && data.activeQaShareId) {
    brief.activeQaShareId = data.activeQaShareId;
  }
  if (typeof data.activeSignoffId === "string" && data.activeSignoffId) {
    brief.activeSignoffId = data.activeSignoffId;
  }

  return brief;
}

export function subscribeUserBriefs(
  ownerId: string,
  onData: (briefs: SavedBrief[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = "briefs";
  const q = query(
    collection(db, path),
    where("ownerId", "==", ownerId),
    limit(50)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => mapDocToBrief(d.id, d.data() as Record<string, unknown>))
        .sort(
          (a, b) =>
            new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
        );
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // Logged by handleFirestoreError; surfaced to caller via onError
      }
    }
  );
}

const inFlightBriefSaves = new Map<string, Promise<void>>();

export async function saveBriefToFirestore(
  ownerId: string,
  brief: SavedBrief
): Promise<void> {
  const safeId = sanitizeFirestoreId(brief.id);
  const path = `briefs/${safeId}`;
  const ref = doc(db, "briefs", safeId);

  const runSave = async () => {
    try {
      const existing = await getDoc(ref);
      const payload = buildBriefPayload(ownerId, brief);
      if (!existing.exists()) {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const updatePayload: Record<string, unknown> = {
          ...payload,
          updatedAt: serverTimestamp(),
        };
        if (!brief.baseline && existing.data()?.baseline !== undefined) {
          updatePayload.baseline = deleteField();
        }
        if (
          !brief.fallbackReason &&
          existing.data()?.fallbackReason !== undefined
        ) {
          updatePayload.fallbackReason = deleteField();
        }
        await updateDoc(ref, updatePayload);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  };

  // Serialize saves for the same brief so timeline/share writes wait for parent creation
  const prior = inFlightBriefSaves.get(safeId);
  const next = prior ? prior.catch(() => {}).then(runSave) : runSave();
  inFlightBriefSaves.set(safeId, next);
  try {
    await next;
  } finally {
    if (inFlightBriefSaves.get(safeId) === next) {
      inFlightBriefSaves.delete(safeId);
    }
  }
}

export async function deleteBriefFromFirestore(briefId: string): Promise<void> {
  const safeId = sanitizeFirestoreId(briefId);
  const path = `briefs/${safeId}`;
  try {
    await deleteDoc(doc(db, "briefs", safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ------------------------------------------------------------------
// Client Message Timeline (/briefs/{briefId}/timeline/{eventId})
// ------------------------------------------------------------------
export interface NewTimelineEventInput {
  eventType: TimelineEventType;
  label: string;
  content: string;
  source: "freelancer" | "client" | "system";
  scoreBefore?: number;
  scoreAfter?: number;
  verdict?: string;
  baselineVersion?: number;
}

export async function addTimelineEvent(
  ownerId: string,
  briefId: string,
  input: NewTimelineEventInput
): Promise<TimelineEvent> {
  const safeBriefId = sanitizeFirestoreId(briefId);
  const eventId = `evt-${Date.now()}-${generateShareToken().slice(0, 6)}`;
  const path = `briefs/${safeBriefId}/timeline/${eventId}`;

  const docData: Record<string, unknown> = {
    briefId: safeBriefId,
    ownerId,
    eventType: input.eventType,
    label: clamp(input.label.trim() || "Timeline event", MAX_LABEL),
    content: clamp(input.content, MAX_EVENT_CONTENT),
    source: input.source,
    createdAt: serverTimestamp(),
  };

  if (typeof input.scoreBefore === "number") {
    docData.scoreBefore = Math.min(100, Math.max(0, Math.round(input.scoreBefore)));
  }
  if (typeof input.scoreAfter === "number") {
    docData.scoreAfter = Math.min(100, Math.max(0, Math.round(input.scoreAfter)));
  }
  if (input.verdict) {
    docData.verdict = clamp(input.verdict, 60);
  }
  if (typeof input.baselineVersion === "number" && input.baselineVersion >= 1) {
    docData.baselineVersion = Math.min(1000, Math.round(input.baselineVersion));
  }

  try {
    await setDoc(doc(db, "briefs", safeBriefId, "timeline", eventId), docData);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  return {
    id: eventId,
    briefId: safeBriefId,
    ownerId,
    eventType: input.eventType,
    label: String(docData.label),
    content: String(docData.content),
    source: input.source,
    scoreBefore: docData.scoreBefore as number | undefined,
    scoreAfter: docData.scoreAfter as number | undefined,
    verdict: docData.verdict as string | undefined,
    baselineVersion: docData.baselineVersion as number | undefined,
    createdAt: new Date().toISOString(),
  };
}

export function subscribeTimeline(
  ownerId: string,
  briefId: string,
  onData: (events: TimelineEvent[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const safeBriefId = sanitizeFirestoreId(briefId);
  const path = `briefs/${safeBriefId}/timeline`;
  const q = query(
    collection(db, "briefs", safeBriefId, "timeline"),
    where("ownerId", "==", ownerId),
    limit(100)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const events: TimelineEvent[] = snapshot.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            briefId: safeBriefId,
            ownerId: String(data.ownerId ?? ownerId),
            eventType: data.eventType as TimelineEventType,
            label: String(data.label ?? ""),
            content: String(data.content ?? ""),
            source: (data.source as TimelineEvent["source"]) ?? "system",
            scoreBefore:
              typeof data.scoreBefore === "number" ? data.scoreBefore : undefined,
            scoreAfter:
              typeof data.scoreAfter === "number" ? data.scoreAfter : undefined,
            verdict:
              typeof data.verdict === "string" ? data.verdict : undefined,
            baselineVersion:
              typeof data.baselineVersion === "number"
                ? data.baselineVersion
                : undefined,
            createdAt: toIso(data.createdAt),
          };
        })
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      onData(events);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // Logged
      }
    }
  );
}

// ------------------------------------------------------------------
// Shareable Client Q&A Link (/qaShares/{shareId})
// ------------------------------------------------------------------
function mapDocToQaShare(data: Record<string, unknown>): QaShareDoc {
  return {
    shareId: String(data.shareId ?? ""),
    briefId: String(data.briefId ?? ""),
    ownerId: String(data.ownerId ?? ""),
    briefTitle: String(data.briefTitle ?? "Project Brief"),
    freelancerName: String(data.freelancerName ?? "Project Lead"),
    questions: Array.isArray(data.questions)
      ? (data.questions as QaShareItem[])
      : [],
    status: data.status === "submitted" ? "submitted" : "open",
    clientName: String(data.clientName ?? ""),
    clientNote: String(data.clientNote ?? ""),
    importedToBrief: Boolean(data.importedToBrief),
    createdAt: toIso(data.createdAt),
    submittedAt: data.submittedAt ? toIso(data.submittedAt) : undefined,
  };
}

export async function createQaShare(
  ownerId: string,
  freelancerName: string,
  brief: SavedBrief,
  selectedQuestions: ClientQuestion[]
): Promise<{ shareId: string; url: string }> {
  const safeBriefId = sanitizeFirestoreId(brief.id);
  const shareId = generateShareToken();
  const path = `qaShares/${shareId}`;

  // Ensure parent brief exists in Firestore before creating share (rule invariant)
  await saveBriefToFirestore(ownerId, { ...brief, activeQaShareId: shareId });

  const questions: QaShareItem[] = selectedQuestions
    .slice(0, MAX_SHARE_QUESTIONS)
    .map((q) => ({
      id: clamp(q.id, 64),
      priority: q.priority,
      question: clamp(q.question.trim(), 500),
      answer: "",
    }));

  if (questions.length === 0) {
    throw new Error("Select at least one question to share.");
  }

  try {
    await setDoc(doc(db, "qaShares", shareId), {
      shareId,
      briefId: safeBriefId,
      ownerId,
      briefTitle: clamp(brief.title.trim() || "Project Brief", MAX_TITLE),
      freelancerName: clamp(freelancerName.trim() || "Freelancer", MAX_NAME),
      questions,
      status: "open",
      clientName: "",
      clientNote: "",
      importedToBrief: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  const url = `${window.location.origin}/?qa=${encodeURIComponent(shareId)}`;
  return { shareId, url };
}

export async function getQaShare(shareId: string): Promise<QaShareDoc | null> {
  const path = `qaShares/${shareId}`;
  try {
    const snap = await getDoc(doc(db, "qaShares", shareId));
    if (!snap.exists()) return null;
    return mapDocToQaShare(snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeQaShare(
  shareId: string,
  onData: (doc: QaShareDoc | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `qaShares/${shareId}`;
  return onSnapshot(
    doc(db, "qaShares", shareId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(mapDocToQaShare(snap.data() as Record<string, unknown>));
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch {
        // Logged
      }
    }
  );
}

export async function submitQaShareAnswers(
  shareId: string,
  questions: QaShareItem[],
  clientName: string,
  clientNote: string
): Promise<void> {
  const path = `qaShares/${shareId}`;
  const cleanedQuestions = questions.slice(0, MAX_SHARE_QUESTIONS).map((q) => ({
    id: clamp(q.id, 64),
    priority: q.priority,
    question: clamp(q.question, 500),
    answer: clamp(q.answer.trim(), 2000),
  }));
  try {
    await updateDoc(doc(db, "qaShares", shareId), {
      questions: cleanedQuestions,
      status: "submitted",
      clientName: clamp(clientName.trim(), MAX_NAME),
      clientNote: clamp(clientNote.trim(), MAX_CLIENT_NOTE),
      submittedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markQaShareImported(shareId: string): Promise<void> {
  const path = `qaShares/${shareId}`;
  try {
    await updateDoc(doc(db, "qaShares", shareId), {
      importedToBrief: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ------------------------------------------------------------------
// One-Page Scope Sign-Off Receipt (/signoffs/{receiptId})
// ------------------------------------------------------------------
function mapDocToSignoff(data: Record<string, unknown>): SignoffReceiptDoc {
  return {
    receiptId: String(data.receiptId ?? ""),
    briefId: String(data.briefId ?? ""),
    ownerId: String(data.ownerId ?? ""),
    briefTitle: String(data.briefTitle ?? "Project Scope"),
    freelancerName: String(data.freelancerName ?? "Project Lead"),
    baselineVersion:
      typeof data.baselineVersion === "number" ? data.baselineVersion : 1,
    clarityScore: typeof data.clarityScore === "number" ? data.clarityScore : 0,
    projectGoal: String(data.projectGoal ?? "To be confirmed"),
    timeline: String(data.timeline ?? "To be confirmed"),
    contentOwnership: String(data.contentOwnership ?? "To be confirmed"),
    acceptanceCriteria: String(data.acceptanceCriteria ?? "To be confirmed"),
    deliverables: Array.isArray(data.deliverables)
      ? (data.deliverables as string[])
      : [],
    exclusions: Array.isArray(data.exclusions)
      ? (data.exclusions as string[])
      : [],
    approvedAddons: Array.isArray(data.approvedAddons)
      ? (data.approvedAddons as ApprovedAddon[])
      : [],
    status: data.status === "confirmed" ? "confirmed" : "pending",
    clientSignedName: String(data.clientSignedName ?? ""),
    clientCompany: String(data.clientCompany ?? ""),
    clientComment: String(data.clientComment ?? ""),
    createdAt: toIso(data.createdAt),
    confirmedAt: data.confirmedAt ? toIso(data.confirmedAt) : undefined,
  };
}

export async function createSignoffReceipt(
  ownerId: string,
  freelancerName: string,
  brief: SavedBrief,
  baseline: ScopeBaseline,
  approvedAddons: ApprovedAddon[]
): Promise<{ receiptId: string; url: string }> {
  const safeBriefId = sanitizeFirestoreId(brief.id);
  const receiptId = generateShareToken();
  const path = `signoffs/${receiptId}`;

  // Ensure parent brief exists in Firestore before creating receipt (rule invariant)
  await saveBriefToFirestore(ownerId, {
    ...brief,
    baseline,
    activeSignoffId: receiptId,
  });

  try {
    await setDoc(doc(db, "signoffs", receiptId), {
      receiptId,
      briefId: safeBriefId,
      ownerId,
      briefTitle: clamp(brief.title.trim() || "Project Scope", MAX_TITLE),
      freelancerName: clamp(freelancerName.trim() || "Freelancer", MAX_NAME),
      baselineVersion: Math.min(1000, Math.max(1, baseline.version)),
      clarityScore: Math.min(100, Math.max(0, baseline.clarityScore)),
      projectGoal: clamp(baseline.projectGoal.trim() || "To be confirmed", 2000),
      timeline: clamp(baseline.timeline.trim() || "To be confirmed", 1000),
      contentOwnership: clamp(
        baseline.contentOwnership.trim() || "To be confirmed",
        1000
      ),
      acceptanceCriteria: clamp(
        baseline.acceptanceCriteria.trim() || "To be confirmed",
        1500
      ),
      deliverables: baseline.deliverables
        .slice(0, MAX_DELIVERABLES)
        .map((d) => clamp(d, 400)),
      exclusions: baseline.exclusions
        .slice(0, MAX_DELIVERABLES)
        .map((e) => clamp(e, 400)),
      approvedAddons: approvedAddons.slice(0, MAX_DELIVERABLES).map((a) => ({
        description: clamp(a.description, 300),
        costLabel: clamp(a.costLabel, 60),
        days: Number.isFinite(a.days) ? a.days : 0,
      })),
      status: "pending",
      clientSignedName: "",
      clientCompany: "",
      clientComment: "",
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  const url = `${window.location.origin}/?signoff=${encodeURIComponent(receiptId)}`;
  return { receiptId, url };
}

export async function getSignoffReceipt(
  receiptId: string
): Promise<SignoffReceiptDoc | null> {
  const path = `signoffs/${receiptId}`;
  try {
    const snap = await getDoc(doc(db, "signoffs", receiptId));
    if (!snap.exists()) return null;
    return mapDocToSignoff(snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeSignoffReceipt(
  receiptId: string,
  onData: (doc: SignoffReceiptDoc | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `signoffs/${receiptId}`;
  return onSnapshot(
    doc(db, "signoffs", receiptId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(mapDocToSignoff(snap.data() as Record<string, unknown>));
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch {
        // Logged
      }
    }
  );
}

export async function confirmSignoffReceipt(
  receiptId: string,
  clientSignedName: string,
  clientCompany: string,
  clientComment: string
): Promise<void> {
  const path = `signoffs/${receiptId}`;
  const cleanName = clientSignedName.trim();
  if (cleanName.length < 2) {
    throw new Error("Please enter your full name (at least 2 characters).");
  }
  try {
    await updateDoc(doc(db, "signoffs", receiptId), {
      status: "confirmed",
      clientSignedName: clamp(cleanName, MAX_NAME),
      clientCompany: clamp(clientCompany.trim(), MAX_NAME),
      clientComment: clamp(clientComment.trim(), MAX_COMMENT),
      confirmedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
