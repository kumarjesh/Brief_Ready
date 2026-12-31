export type RequirementStatus = "Confirmed" | "Unclear" | "Missing";
export type RequirementCategory =
  | "deliverables"
  | "features"
  | "constraints"
  | "dates"
  | "responsibilities";
export type QuestionPriority = "P0" | "P1" | "P2";

export interface ExtractedRequirement {
  id: string;
  category: RequirementCategory;
  title: string;
  detail: string;
  status: RequirementStatus;
  exactQuote: string | null;
  quoteVerified?: boolean;
  downgradedReason?: string;
}

export interface VagueTermFlag {
  term: string;
  exactQuote: string;
  unsettledDecision: string;
}

export interface ClientQuestion {
  id: string;
  priority: QuestionPriority;
  question: string;
  whyItMatters: string;
  selected: boolean;
}

export interface ExclusionItem {
  id: string;
  text: string;
  reason: string;
  included: boolean;
}

export interface BriefSummary {
  projectGoal: string;
  timeline: string;
  contentOwnership: string;
  acceptanceCriteria: string;
  checklist: { id: string; text: string; status: RequirementStatus }[];
  exclusions?: ExclusionItem[];
}

export interface ChangeLogEntry {
  id: string;
  description: string;
  sourceQuote: string;
  requestedDate: string;
  impact: "Timeline" | "Cost" | "Both" | "None";
  status: "Pending Approval" | "Approved" | "Declined";
  estimatedHours?: number;
  estimatedDays?: number;
  estimatedCost?: number;
  currency?: CurrencyCode;
}

export type CurrencyCode = "USD" | "EUR" | "GBP" | "INR";

export interface RateConfig {
  currency: CurrencyCode;
  hourlyRate: number;
}

export interface ScopeBaseline {
  version: number;
  lockedAt: string;
  clarityScore: number;
  projectGoal: string;
  timeline: string;
  contentOwnership: string;
  acceptanceCriteria: string;
  deliverables: string[];
  exclusions: string[];
}

export type CreepVerdict = "In-Scope" | "Ambiguous" | "Out-of-Scope";

export interface ScopeCheckResult {
  verdict: CreepVerdict;
  summary: string;
  reasoning: string;
  baselineReferences: string[];
  suggestedImpact: "Timeline" | "Cost" | "Both" | "None";
  suggestedHours: number;
  suggestedDays: number;
  usedFallback?: boolean;
  fallbackReason?: string;
  engine?: "gemini" | "local-deterministic";
}

export interface ScoreSnapshot {
  id: string;
  label: string;
  score: number;
  verdict: ClarityVerdict;
  timestamp: string;
}

export interface AnalysisResult {
  requirements: ExtractedRequirement[];
  vagueTerms: VagueTermFlag[];
  brief: BriefSummary;
  questions: ClientQuestion[];
}

export type ThemeId = "executive" | "editorial" | "dark-focus";

export type ClarityVerdict =
  | "Safe to Quote"
  | "Clarify Before Quoting"
  | "High Scope Risk";

export interface ClarityMetrics {
  confirmed: number;
  unclear: number;
  downgraded: number;
  missing: number;
  vagueTerms: number;
  totalWeight: number;
  score: number;
  verdict: ClarityVerdict;
}

export type TimelineEventType =
  | "initial_brief"
  | "screenshot"
  | "voice_note"
  | "client_reply"
  | "qa_submitted"
  | "score_update"
  | "baseline_locked"
  | "scope_check"
  | "change_logged"
  | "signoff_confirmed";

export interface TimelineEvent {
  id: string;
  briefId: string;
  ownerId: string;
  eventType: TimelineEventType;
  label: string;
  content: string;
  source: "freelancer" | "client" | "system";
  scoreBefore?: number;
  scoreAfter?: number;
  verdict?: string;
  baselineVersion?: number;
  createdAt: string;
}

export interface QaShareItem {
  id: string;
  priority: QuestionPriority;
  question: string;
  answer: string;
}

export interface QaShareDoc {
  shareId: string;
  briefId: string;
  ownerId: string;
  briefTitle: string;
  freelancerName: string;
  questions: QaShareItem[];
  status: "open" | "submitted";
  clientName: string;
  clientNote: string;
  importedToBrief: boolean;
  createdAt: string;
  submittedAt?: string;
}

export interface ApprovedAddon {
  description: string;
  costLabel: string;
  days: number;
}

export interface SignoffReceiptDoc {
  receiptId: string;
  briefId: string;
  ownerId: string;
  briefTitle: string;
  freelancerName: string;
  baselineVersion: number;
  clarityScore: number;
  projectGoal: string;
  timeline: string;
  contentOwnership: string;
  acceptanceCriteria: string;
  deliverables: string[];
  exclusions: string[];
  approvedAddons: ApprovedAddon[];
  status: "pending" | "confirmed";
  clientSignedName: string;
  clientCompany: string;
  clientComment: string;
  createdAt: string;
  confirmedAt?: string;
}

export interface SavedBrief {
  id: string;
  title: string;
  rawText: string;
  createdAt: string;
  updatedAt: string;
  analysis: AnalysisResult;
  changeLog: ChangeLogEntry[];
  usedFallback: boolean;
  fallbackReason?: string;
  baseline?: ScopeBaseline;
  scoreHistory?: ScoreSnapshot[];
  activeQaShareId?: string;
  activeSignoffId?: string;
  timeline?: TimelineEvent[];
}

export interface AnalyzeApiResponse {
  analysis: AnalysisResult;
  usedFallback: boolean;
  fallbackReason?: string;
  engine: "gemini" | "local-deterministic";
}

export interface MediaExtractResponse {
  text: string;
  mediaType: "image" | "audio";
  modelUsed: string;
}

export type WorkspaceTab =
  | "audit"
  | "brief"
  | "questions"
  | "changelog"
  | "timeline";
