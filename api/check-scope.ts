import { GoogleGenAI } from "@google/genai";

export const config = {
  maxDuration: 30,
};

interface ApiRequestLike {
  method?: string;
  body?: unknown;
}

interface ApiResponseLike {
  status: (code: number) => ApiResponseLike;
  setHeader: (name: string, value: string) => void;
  json: (body: unknown) => void;
  end: () => void;
}

interface ScopeBaseline {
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

type CreepVerdict = "In-Scope" | "Ambiguous" | "Out-of-Scope";

interface ScopeCheckResult {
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

const MODEL_NAME = "gemini-3.5-flash-lite";
const REQUEST_TIMEOUT_MS = 22000;

const SCOPE_CHECK_SCHEMA = {
  type: "object",
  properties: {
    verdict: {
      type: "string",
      enum: ["In-Scope", "Ambiguous", "Out-of-Scope"],
    },
    summary: { type: "string" },
    reasoning: { type: "string" },
    baselineReferences: {
      type: "array",
      items: { type: "string" },
    },
    suggestedImpact: {
      type: "string",
      enum: ["Timeline", "Cost", "Both", "None"],
    },
    suggestedHours: { type: "number" },
    suggestedDays: { type: "number" },
  },
  required: [
    "verdict",
    "summary",
    "reasoning",
    "baselineReferences",
    "suggestedImpact",
    "suggestedHours",
    "suggestedDays",
  ],
};

function runLocalFallback(
  baseline: ScopeBaseline,
  newMessage: string
): ScopeCheckResult {
  const lower = newMessage.trim().toLowerCase();
  const signals = [
    { re: /\b(spanish|french|german|hindi|multi[- ]?language|translat(?:e|ion))\b/i, label: "Multi-language / translation", hours: 8, days: 2 },
    { re: /\b(ios|iphone|ipad|web portal|admin dashboard|panel)\b/i, label: "New platform / dashboard", hours: 24, days: 5 },
    { re: /\b(payment|stripe|razorpay|paypal|subscription|billing)\b/i, label: "Payment integration", hours: 10, days: 2 },
    { re: /\b(ai|chatbot|automation|whatsapp api|crm|zapier|analytics)\b/i, label: "Automation / integration", hours: 8, days: 2 },
    { re: /\b(seo|blog|marketing|newsletter|email campaign|logo design|copywriting|photos?)\b/i, label: "Content / marketing / branding", hours: 6, days: 2 },
    { re: /\b(redesign|redo|rework|change the whole|different style)\b/i, label: "Rework / redesign", hours: 10, days: 2 },
    { re: /\b(also|additionally|one more thing|can we add|extra|new feature|by the way)\b/i, label: "Additional scope request", hours: 4, days: 1 },
  ];
  const matched = signals.filter((s) => s.re.test(lower));
  const exclusionHits = baseline.exclusions.filter((exc) =>
    exc
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 5)
      .some((w) => lower.includes(w))
  );
  const deliverableHits = baseline.deliverables.filter((del) =>
    del
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 4)
      .some((w) => lower.includes(w))
  );

  if (exclusionHits.length > 0) {
    return {
      verdict: "Out-of-Scope",
      summary: "Conflicts with an explicit exclusion in Baseline v1.",
      reasoning: `Touches explicitly excluded work: ${exclusionHits.slice(0, 2).join(" / ")}.`,
      baselineReferences: exclusionHits.slice(0, 2),
      suggestedImpact: "Both",
      suggestedHours: Math.max(4, matched.reduce((a, b) => a + b.hours, 0)),
      suggestedDays: Math.max(1, matched.reduce((a, b) => a + b.days, 0)),
      usedFallback: true,
      engine: "local-deterministic",
    };
  }

  if (matched.length > 0) {
    return {
      verdict: "Out-of-Scope",
      summary: `Detected ${matched.map((m) => m.label).join(", ")} outside Baseline v1.`,
      reasoning: "Requests work not listed in the locked Baseline v1 deliverables.",
      baselineReferences:
        baseline.deliverables.length > 0
          ? [`Locked deliverables: ${baseline.deliverables.slice(0, 3).join(", ")}`]
          : [`Baseline goal: ${baseline.projectGoal}`],
      suggestedImpact: "Both",
      suggestedHours: Math.min(40, Math.max(2, matched.reduce((a, b) => a + b.hours, 0))),
      suggestedDays: Math.min(10, Math.max(1, matched.reduce((a, b) => a + b.days, 0))),
      usedFallback: true,
      engine: "local-deterministic",
    };
  }

  if (deliverableHits.length > 0) {
    return {
      verdict: "In-Scope",
      summary: "Appears aligned with locked Baseline v1 deliverables.",
      reasoning: `Matches locked deliverables: ${deliverableHits.slice(0, 2).join(", ")}.`,
      baselineReferences: deliverableHits.slice(0, 2),
      suggestedImpact: "None",
      suggestedHours: 0,
      suggestedDays: 0,
      usedFallback: true,
      engine: "local-deterministic",
    };
  }

  return {
    verdict: "Ambiguous",
    summary: "Vague or borderline request — confirm before committing.",
    reasoning: "Does not clearly match a locked deliverable or explicit exclusion.",
    baselineReferences: [`Baseline v${baseline.version} goal: ${baseline.projectGoal}`],
    suggestedImpact: "Timeline",
    suggestedHours: 2,
    suggestedDays: 1,
    usedFallback: true,
    engine: "local-deterministic",
  };
}

export default async function handler(
  req: ApiRequestLike,
  res: ApiResponseLike
) {
  if (req.method === "OPTIONS") {
    res.setHeader("Allow", "POST, OPTIONS");
    res.status(204).end();
    return;
  }

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST, OPTIONS");
    res.status(405).json({ error: "Method not allowed. Use POST." });
    return;
  }

  let body: unknown = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      res.status(400).json({ error: "Invalid JSON request body." });
      return;
    }
  }

  const data = (body && typeof body === "object" ? body : {}) as {
    baseline?: ScopeBaseline;
    newMessage?: unknown;
  };
  const baseline = data.baseline;
  const newMessage =
    typeof data.newMessage === "string" ? data.newMessage.trim() : "";

  if (!baseline || newMessage.length < 10) {
    res.status(400).json({
      error: "Locked baseline and a client message (10+ characters) are required.",
    });
    return;
  }

  const rawKey =
    process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";
  const apiKey = rawKey.trim().replace(/^["']|["']$/g, "");

  try {
    if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
      throw new Error("GEMINI_API_KEY is not configured.");
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });

    const prompt = [
      "Compare the NEW CLIENT MESSAGE strictly against the LOCKED BASELINE SCOPE.",
      "Label it:",
      "- 'In-Scope' ONLY if clearly covered by Baseline deliverables and not excluded.",
      "- 'Out-of-Scope' if it adds new deliverables/features, conflicts with exclusions, or expands timeline/cost.",
      "- 'Ambiguous' if vague or borderline.",
      "Provide concise, practical reasoning, cite exact relevant Baseline clauses in baselineReferences, and estimate realistic extra hours (0 if In-Scope) and extra business days (0 if In-Scope).",
      "",
      `LOCKED BASELINE v${baseline.version}:`,
      `Goal: ${baseline.projectGoal}`,
      `Timeline: ${baseline.timeline}`,
      `Content Ownership: ${baseline.contentOwnership}`,
      `Acceptance Criteria: ${baseline.acceptanceCriteria}`,
      `Deliverables: ${(baseline.deliverables || []).join("; ") || "None listed"}`,
      `Explicit Exclusions: ${(baseline.exclusions || []).join("; ") || "None listed"}`,
      "",
      "NEW CLIENT MESSAGE:",
      '"""',
      newMessage,
      '"""',
    ].join("\n");

    let handle: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      handle = setTimeout(
        () => reject(new Error("Scope check timed out.")),
        REQUEST_TIMEOUT_MS
      );
    });

    let outputText = "";
    try {
      const interaction = await Promise.race([
        ai.interactions.create({
          model: MODEL_NAME,
          input: prompt,
          system_instruction:
            "You are BriefReady Scope Guard, an objective contract-baseline reviewer. Never invent extra scope allowances. Protect the freelancer's locked baseline fairly and neutrally.",
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: SCOPE_CHECK_SCHEMA,
          },
        }),
        timeout,
      ]);
      outputText = interaction.output_text?.trim() || "";
    } finally {
      if (handle) clearTimeout(handle);
    }

    if (!outputText) throw new Error("Empty scope-check response.");
    const parsed = JSON.parse(outputText) as ScopeCheckResult;

    res.status(200).json({
      verdict:
        parsed.verdict === "In-Scope" ||
        parsed.verdict === "Out-of-Scope" ||
        parsed.verdict === "Ambiguous"
          ? parsed.verdict
          : "Ambiguous",
      summary: String(parsed.summary || "Scope comparison completed."),
      reasoning: String(parsed.reasoning || ""),
      baselineReferences: Array.isArray(parsed.baselineReferences)
        ? parsed.baselineReferences.map(String).slice(0, 5)
        : [],
      suggestedImpact:
        parsed.suggestedImpact === "Timeline" ||
        parsed.suggestedImpact === "Cost" ||
        parsed.suggestedImpact === "Both" ||
        parsed.suggestedImpact === "None"
          ? parsed.suggestedImpact
          : "Both",
      suggestedHours:
        typeof parsed.suggestedHours === "number" && parsed.suggestedHours >= 0
          ? Math.round(parsed.suggestedHours * 10) / 10
          : 0,
      suggestedDays:
        typeof parsed.suggestedDays === "number" && parsed.suggestedDays >= 0
          ? Math.round(parsed.suggestedDays * 10) / 10
          : 0,
      usedFallback: false,
      engine: "gemini",
    } satisfies ScopeCheckResult);
  } catch (err) {
    const reason = err instanceof Error ? err.message : "Live AI unavailable.";
    const fb = runLocalFallback(baseline, newMessage);
    res.status(200).json({
      ...fb,
      fallbackReason: reason,
    } satisfies ScopeCheckResult);
  }
}
