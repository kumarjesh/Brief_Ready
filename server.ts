import "dotenv/config";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";
import { detectVagueTerms } from "./src/lib/vagueDetector.ts";
import { runLocalDeterministicParser } from "./src/lib/localParser.ts";
import extractMediaHandler from "./api/extract-media.ts";
import checkScopeHandler from "./api/check-scope.ts";
import type {
  AnalysisResult,
  AnalyzeApiResponse,
  ClientQuestion,
  ExtractedRequirement,
  QuestionPriority,
  RequirementCategory,
  RequirementStatus,
} from "./src/types/brief.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = "gemini-3.5-flash-lite";
const REQUEST_TIMEOUT_MS = 22000;
const MAX_INPUT_CHARS = 25000;

const SYSTEM_INSTRUCTION =
  "You are BriefReady, a zero-assumption project scope auditor. Analyze ONLY the provided client message. Never invent page counts, tech stacks, budgets, timelines, or content ownership. For every requirement across deliverables, features, constraints, dates, and responsibilities: label it 'Confirmed' ONLY if explicitly stated, 'Unclear' if mentioned vaguely, or 'Missing' if absent. For every 'Confirmed' and 'Unclear' item, copy the exact verbatim substring from the input into `exactQuote`. If a critical detail (like deadline, page count, content provider, or acceptance criteria) is not mentioned, add it as 'Missing' with `exactQuote: null` and set its brief field to 'To be confirmed'. Generate concise, practical P0/P1/P2 clarification questions.";

const ANALYSIS_SCHEMA = {
  type: "object",
  properties: {
    requirements: {
      type: "array",
      description:
        "Extracted requirements across deliverables, features, constraints, dates, and responsibilities.",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          category: {
            type: "string",
            enum: [
              "deliverables",
              "features",
              "constraints",
              "dates",
              "responsibilities",
            ],
          },
          title: { type: "string" },
          detail: { type: "string" },
          status: {
            type: "string",
            enum: ["Confirmed", "Unclear", "Missing"],
          },
          exactQuote: {
            type: "string",
            description:
              "Exact verbatim substring copied character-for-character from the client message for Confirmed and Unclear items. Use empty string for Missing items.",
          },
        },
        required: ["id", "category", "title", "detail", "status", "exactQuote"],
      },
    },
    brief: {
      type: "object",
      properties: {
        projectGoal: {
          type: "string",
          description: "Confirmed project goal only, or 'To be confirmed'.",
        },
        timeline: {
          type: "string",
          description: "Confirmed timeline only, or 'To be confirmed'.",
        },
        contentOwnership: {
          type: "string",
          description:
            "Confirmed content/asset ownership only, or 'To be confirmed'.",
        },
        acceptanceCriteria: {
          type: "string",
          description:
            "Confirmed acceptance criteria only, or 'To be confirmed'.",
        },
        checklist: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              text: { type: "string" },
              status: {
                type: "string",
                enum: ["Confirmed", "Unclear", "Missing"],
              },
            },
            required: ["id", "text", "status"],
          },
        },
      },
      required: [
        "projectGoal",
        "timeline",
        "contentOwnership",
        "acceptanceCriteria",
        "checklist",
      ],
    },
    questions: {
      type: "array",
      description:
        "Concise, practical client clarification questions prioritized as P0 (blocker), P1 (scope), or P2 (optional).",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          priority: {
            type: "string",
            enum: ["P0", "P1", "P2"],
          },
          question: { type: "string" },
          whyItMatters: { type: "string" },
          selected: { type: "boolean" },
        },
        required: ["id", "priority", "question", "whyItMatters", "selected"],
      },
    },
  },
  required: ["requirements", "brief", "questions"],
};

const VALID_CATEGORIES = new Set<RequirementCategory>([
  "deliverables",
  "features",
  "constraints",
  "dates",
  "responsibilities",
]);
const VALID_STATUSES = new Set<RequirementStatus>([
  "Confirmed",
  "Unclear",
  "Missing",
]);
const VALID_PRIORITIES = new Set<QuestionPriority>(["P0", "P1", "P2"]);

function sanitizeModelAnalysis(
  parsed: unknown,
  rawText: string
): AnalysisResult {
  const data = (parsed && typeof parsed === "object" ? parsed : {}) as Record<
    string,
    unknown
  >;

  const rawReqs = Array.isArray(data.requirements) ? data.requirements : [];
  const requirements: ExtractedRequirement[] = rawReqs
    .map((entry, idx): ExtractedRequirement | null => {
      if (!entry || typeof entry !== "object") return null;
      const item = entry as Record<string, unknown>;
      const category = VALID_CATEGORIES.has(item.category as RequirementCategory)
        ? (item.category as RequirementCategory)
        : "deliverables";
      const status = VALID_STATUSES.has(item.status as RequirementStatus)
        ? (item.status as RequirementStatus)
        : "Unclear";
      const title =
        typeof item.title === "string" && item.title.trim()
          ? item.title.trim()
          : `Requirement ${idx + 1}`;
      const detail =
        typeof item.detail === "string" && item.detail.trim()
          ? item.detail.trim()
          : "Requires clarification.";
      const rawQuote =
        typeof item.exactQuote === "string" ? item.exactQuote.trim() : "";
      const exactQuote =
        status === "Missing" || rawQuote.length === 0 ? null : rawQuote;

      return {
        id:
          typeof item.id === "string" && item.id.trim()
            ? item.id.trim()
            : `req-${idx + 1}`,
        category,
        title,
        detail,
        status,
        exactQuote,
      };
    })
    .filter((r): r is ExtractedRequirement => r !== null);

  if (requirements.length === 0) {
    throw new Error("Model returned zero requirements.");
  }

  const rawBrief =
    data.brief && typeof data.brief === "object"
      ? (data.brief as Record<string, unknown>)
      : {};
  const strOrTbc = (val: unknown) =>
    typeof val === "string" && val.trim() ? val.trim() : "To be confirmed";

  const rawChecklist = Array.isArray(rawBrief.checklist)
    ? rawBrief.checklist
    : [];
  const checklist = rawChecklist
    .map((entry, idx) => {
      if (!entry || typeof entry !== "object") return null;
      const item = entry as Record<string, unknown>;
      const text =
        typeof item.text === "string" && item.text.trim()
          ? item.text.trim()
          : "";
      if (!text) return null;
      const status = VALID_STATUSES.has(item.status as RequirementStatus)
        ? (item.status as RequirementStatus)
        : "Unclear";
      return {
        id:
          typeof item.id === "string" && item.id.trim()
            ? item.id.trim()
            : `chk-${idx + 1}`,
        text,
        status,
      };
    })
    .filter(
      (c): c is { id: string; text: string; status: RequirementStatus } =>
        c !== null
    );

  const rawQuestions = Array.isArray(data.questions) ? data.questions : [];
  const questions: ClientQuestion[] = rawQuestions
    .map((entry, idx): ClientQuestion | null => {
      if (!entry || typeof entry !== "object") return null;
      const item = entry as Record<string, unknown>;
      const question =
        typeof item.question === "string" ? item.question.trim() : "";
      if (!question) return null;
      const priority = VALID_PRIORITIES.has(item.priority as QuestionPriority)
        ? (item.priority as QuestionPriority)
        : "P1";
      const whyItMatters =
        typeof item.whyItMatters === "string" ? item.whyItMatters.trim() : "";
      const selected = priority === "P0" || priority === "P1";

      return {
        id:
          typeof item.id === "string" && item.id.trim()
            ? item.id.trim()
            : `q-${idx + 1}`,
        priority,
        question,
        whyItMatters,
        selected,
      };
    })
    .filter((q): q is ClientQuestion => q !== null);

  return {
    requirements,
    vagueTerms: detectVagueTerms(rawText),
    brief: {
      projectGoal: strOrTbc(rawBrief.projectGoal),
      timeline: strOrTbc(rawBrief.timeline),
      contentOwnership: strOrTbc(rawBrief.contentOwnership),
      acceptanceCriteria: strOrTbc(rawBrief.acceptanceCriteria),
      checklist,
    },
    questions,
  };
}

function getGeminiClient(): GoogleGenAI | null {
  const rawKey =
    process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";
  const apiKey = rawKey.trim().replace(/^["']|["']$/g, "");
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

async function analyzeWithGemini(rawText: string): Promise<AnalysisResult> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error("GEMINI_API_KEY is not configured.");
  }

  const prompt = [
    "Audit the following client project message under strict zero-assumption rules.",
    "Copy exact verbatim substrings from the message into exactQuote for Confirmed and Unclear requirements.",
    "Leave exactQuote as an empty string for Missing items.",
    "Never invent details that are not explicitly written in the message.",
    "",
    "CLIENT MESSAGE:",
    '"""',
    rawText,
    '"""',
  ].join("\n");

  let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutHandle = setTimeout(
      () => reject(new Error("Gemini API request timed out.")),
      REQUEST_TIMEOUT_MS
    );
  });

  try {
    const interaction = await Promise.race([
      ai.interactions.create({
        model: MODEL_NAME,
        input: prompt,
        system_instruction: SYSTEM_INSTRUCTION,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: ANALYSIS_SCHEMA,
        },
      }),
      timeoutPromise,
    ]);

    const outputText = interaction.output_text?.trim();
    if (!outputText) {
      throw new Error("Empty response received from Gemini API.");
    }

    const parsed = JSON.parse(outputText);
    return sanitizeModelAnalysis(parsed, rawText);
  } finally {
    if (timeoutHandle) clearTimeout(timeoutHandle);
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "12mb" }));

  // Server-side Brief Analysis Endpoint
  app.post("/api/analyze", async (req, res) => {
    const body = req.body as { rawText?: unknown; forceLocal?: unknown };
    const rawText = typeof body?.rawText === "string" ? body.rawText.trim() : "";

    if (rawText.length < 15) {
      res.status(400).json({
        error: "Please paste at least 15 characters from the client message.",
      });
      return;
    }

    if (rawText.length > MAX_INPUT_CHARS) {
      res.status(400).json({
        error: `Message is too long. Please keep input under ${MAX_INPUT_CHARS.toLocaleString()} characters.`,
      });
      return;
    }

    try {
      const analysis = await analyzeWithGemini(rawText);
      const payload: AnalyzeApiResponse = {
        analysis,
        usedFallback: false,
        engine: "gemini",
      };
      res.status(200).json(payload);
    } catch (error) {
      const reason =
        error instanceof Error ? error.message : "Live AI service error.";
      console.warn("[BriefReady /api/analyze] Falling back to local parser:", reason);

      const fallbackAnalysis = runLocalDeterministicParser(rawText);
      const payload: AnalyzeApiResponse = {
        analysis: fallbackAnalysis,
        usedFallback: true,
        fallbackReason: reason,
        engine: "local-deterministic",
      };
      res.status(200).json(payload);
    }
  });

  // Reject non-POST requests to /api/analyze with 405
  app.all("/api/analyze", (_req, res) => {
    res.status(405).json({ error: "Method not allowed. Use POST." });
  });

  // Multimodal extraction (WhatsApp screenshots & voice notes)
  app.all("/api/extract-media", (req, res) => {
    void extractMediaHandler(req, res);
  });

  // Baseline v1 scope creep checker
  app.all("/api/check-scope", (req, res) => {
    void checkScopeHandler(req, res);
  });

  // Health check endpoint
  app.get("/api/health", (_req, res) => {
    const check = (name: string) => {
      const val = (process.env[name] || "").trim().replace(/^["']|["']$/g, "");
      return val.length > 0 && val !== "MY_GEMINI_API_KEY";
    };
    res.json({
      status: "ok",
      runtime: "express",
      hasGeminiKey: check("GEMINI_API_KEY"),
      hasGoogleKey: check("GOOGLE_API_KEY"),
    });
  });

  // Ensure unknown /api/* routes return JSON 404 instead of falling through to Vite
  app.all("/api/*", (_req, res) => {
    res.status(404).json({ error: "API route not found." });
  });

  const isProd = process.env.NODE_ENV === "production";
  const distDir = path.resolve(__dirname, "dist");

  if (!isProd || !fs.existsSync(distDir)) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`BriefReady server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start BriefReady server:", err);
  process.exit(1);
});
