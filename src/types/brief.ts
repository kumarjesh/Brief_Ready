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

export interface BriefSummary {
  projectGoal: string;
  timeline: string;
  contentOwnership: string;
  acceptanceCriteria: string;
  checklist: { id: string; text: string; status: RequirementStatus }[];
}

export interface ChangeLogEntry {
  id: string;
  description: string;
  sourceQuote: string;
  requestedDate: string;
  impact: "Timeline" | "Cost" | "Both" | "None";
  status: "Pending Approval" | "Approved" | "Declined";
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
}

export interface AnalyzeApiResponse {
  analysis: AnalysisResult;
  usedFallback: boolean;
  fallbackReason?: string;
  engine: "gemini" | "local-deterministic";
}

export type WorkspaceTab = "audit" | "brief" | "questions" | "changelog";
