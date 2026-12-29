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

type RequirementStatus = "Confirmed" | "Unclear" | "Missing";
type RequirementCategory =
  | "deliverables"
  | "features"
  | "constraints"
  | "dates"
  | "responsibilities";
type QuestionPriority = "P0" | "P1" | "P2";

interface ExtractedRequirement {
  id: string;
  category: RequirementCategory;
  title: string;
  detail: string;
  status: RequirementStatus;
  exactQuote: string | null;
  quoteVerified?: boolean;
  downgradedReason?: string;
}

interface VagueTermFlag {
  term: string;
  exactQuote: string;
  unsettledDecision: string;
}

interface ClientQuestion {
  id: string;
  priority: QuestionPriority;
  question: string;
  whyItMatters: string;
  selected: boolean;
}

interface BriefSummary {
  projectGoal: string;
  timeline: string;
  contentOwnership: string;
  acceptanceCriteria: string;
  checklist: { id: string; text: string; status: RequirementStatus }[];
}

interface AnalysisResult {
  requirements: ExtractedRequirement[];
  vagueTerms: VagueTermFlag[];
  brief: BriefSummary;
  questions: ClientQuestion[];
}

interface AnalyzeApiResponse {
  analysis: AnalysisResult;
  usedFallback: boolean;
  fallbackReason?: string;
  engine: "gemini" | "local-deterministic";
}

const MODEL_NAME = "gemini-3.5-flash-lite";
const REQUEST_TIMEOUT_MS = 22000;
const MAX_INPUT_CHARS = 25000;
const UNVERIFIED_QUOTE_LABEL = "Unverified quote — downgraded";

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

// --- Deterministic Vague-Term Detector ---
const VAGUE_TERM_RULES: Array<{
  term: string;
  pattern: RegExp;
  unsettledDecision: string;
}> = [
  {
    term: "modern",
    pattern: /\bmodern\b/gi,
    unsettledDecision:
      "Does not define visual direction, typography, color system, or reference sites to benchmark against.",
  },
  {
    term: "simple",
    pattern: /\bsimple\b/gi,
    unsettledDecision:
      "Does not specify exact screen/page count, user roles, workflows, or which features are intentionally excluded.",
  },
  {
    term: "clean",
    pattern: /\bclean\b/gi,
    unsettledDecision:
      "Subjective aesthetic preference — needs concrete visual examples, density expectations, or a brand style guide.",
  },
  {
    term: "quickly",
    pattern: /\bquickly\b/gi,
    unsettledDecision:
      "No target launch date, milestone schedule, or confirmation of client review turnaround times.",
  },
  {
    term: "ASAP",
    pattern: /\basap\b/gi,
    unsettledDecision:
      "No calendar deadline, launch event constraint, or phased MVP release date.",
  },
  {
    term: "professional",
    pattern: /\bprofessional\b/gi,
    unsettledDecision:
      "Ambiguous design polish level — needs brand assets, tone guidelines, or 2–3 reference apps/sites.",
  },
  {
    term: "tight",
    pattern: /\btight\b/gi,
    unsettledDecision:
      "Signals a constrained budget or schedule without stating a numeric range, cap, or scope trade-off priority.",
  },
  {
    term: "better",
    pattern: /\bbetter\b/gi,
    unsettledDecision:
      "No baseline problem statement, target conversion metric, or specific UX friction points to fix.",
  },
  {
    term: "soon",
    pattern: /\bsoon\b/gi,
    unsettledDecision:
      "Unanchored timing — requires a specific delivery date or sprint window.",
  },
  {
    term: "user-friendly",
    pattern: /\buser[- ]friendly\b/gi,
    unsettledDecision:
      "Does not define target user personas, accessibility criteria, or usability test expectations.",
  },
  {
    term: "fast",
    pattern: /\bfast\b/gi,
    unsettledDecision:
      "Ambiguous between delivery speed and runtime performance (e.g., Core Web Vitals / load-time target).",
  },
  {
    term: "cheap",
    pattern: /\bcheap\b/gi,
    unsettledDecision:
      "Indicates cost sensitivity without stating a maximum budget or willingness to cut secondary features.",
  },
];

function extractVerbatimSnippet(
  rawText: string,
  start: number,
  end: number
): string {
  const maxContextBefore = 28;
  const maxContextAfter = 28;
  let snippetStart = Math.max(0, start - maxContextBefore);
  let snippetEnd = Math.min(rawText.length, end + maxContextAfter);

  if (snippetStart > 0) {
    const hardStop = Math.max(
      rawText.lastIndexOf(".", start - 1),
      rawText.lastIndexOf("\n", start - 1)
    );
    if (hardStop >= snippetStart) {
      snippetStart = hardStop + 1;
    } else {
      const nextSpace = rawText.indexOf(" ", snippetStart);
      if (nextSpace !== -1 && nextSpace < start) snippetStart = nextSpace + 1;
    }
  }

  if (snippetEnd < rawText.length) {
    const candidates = [
      rawText.indexOf(".", end),
      rawText.indexOf("\n", end),
    ].filter((n) => n !== -1);
    const hardStop = candidates.length > 0 ? Math.min(...candidates) : -1;
    if (hardStop !== -1 && hardStop <= snippetEnd) {
      snippetEnd = hardStop;
    } else {
      const prevSpace = rawText.lastIndexOf(" ", snippetEnd);
      if (prevSpace > end) snippetEnd = prevSpace;
    }
  }

  return rawText.slice(snippetStart, snippetEnd).trim();
}

function detectVagueTerms(rawText: string): VagueTermFlag[] {
  if (!rawText.trim()) return [];
  const flags: VagueTermFlag[] = [];
  const seen = new Set<string>();

  for (const rule of VAGUE_TERM_RULES) {
    rule.pattern.lastIndex = 0;
    const match = rule.pattern.exec(rawText);
    if (match && !seen.has(rule.term.toLowerCase())) {
      seen.add(rule.term.toLowerCase());
      const start = match.index;
      const end = start + match[0].length;
      flags.push({
        term: match[0],
        exactQuote: extractVerbatimSnippet(rawText, start, end) || match[0],
        unsettledDecision: rule.unsettledDecision,
      });
    }
  }

  return flags;
}

// --- Quote Validator ---
function normalize(text: string): string {
  return text.replace(/\s+/g, " ").trim().toLowerCase();
}

function isQuoteInSource(
  rawInput: string,
  exactQuote: string | null | undefined
): boolean {
  if (!exactQuote) return false;
  const q = normalize(exactQuote);
  return q.length > 0 && normalize(rawInput).includes(q);
}

function validateRequirementQuotes(
  rawInput: string,
  requirements: ExtractedRequirement[]
): ExtractedRequirement[] {
  return requirements.map((req) => {
    if (req.status === "Missing") {
      return {
        ...req,
        exactQuote: null,
        quoteVerified: undefined,
        downgradedReason: undefined,
      };
    }
    const verified = isQuoteInSource(rawInput, req.exactQuote);
    if (req.status === "Confirmed" && !verified) {
      return {
        ...req,
        status: "Unclear",
        quoteVerified: false,
        downgradedReason: UNVERIFIED_QUOTE_LABEL,
      };
    }
    if (req.status === "Unclear" && req.exactQuote && !verified) {
      return {
        ...req,
        quoteVerified: false,
        downgradedReason: UNVERIFIED_QUOTE_LABEL,
      };
    }
    return {
      ...req,
      quoteVerified: verified,
      downgradedReason: verified ? undefined : req.downgradedReason,
    };
  });
}

// --- Local Deterministic Fallback Parser ---
function extractMatch(raw: string, pattern: RegExp): string | null {
  const m = raw.match(pattern);
  return m ? m[0].trim() : null;
}

function runLocalDeterministicParser(rawInput: string): AnalysisResult {
  const raw = rawInput.trim();
  const vagueTerms = detectVagueTerms(raw);
  const requirements: ExtractedRequirement[] = [];
  const questions: ClientQuestion[] = [];
  let reqCounter = 1;
  let qCounter = 1;

  const addReq = (item: Omit<ExtractedRequirement, "id">) => {
    requirements.push({ id: `req-${reqCounter++}`, ...item });
  };
  const addQ = (item: Omit<ClientQuestion, "id">) => {
    questions.push({ id: `q-${qCounter++}`, ...item });
  };

  const shopifyMatch = extractMatch(raw, /[^.!?]*\bshopify\s+store\b[^.!?]*/i);
  const websiteMatch = extractMatch(raw, /[^.!?]*\bwebsite\b[^.!?]*/i);
  const androidAppMatch = extractMatch(raw, /[^.!?]*\bandroid\s+app\b[^.!?]*/i);
  const iosAppMatch = extractMatch(raw, /[^.!?]*\bios\s+app\b[^.!?]*/i);
  const mobileAppMatch = extractMatch(raw, /[^.!?]*\bmobile\s+app\b[^.!?]*/i);
  const webAppMatch = extractMatch(raw, /[^.!?]*\bweb\s+app\b[^.!?]*/i);
  const storeMatch = extractMatch(raw, /[^.!?]*\be-?commerce\b[^.!?]*/i);

  if (shopifyMatch) {
    addReq({
      category: "deliverables",
      title: "Shopify store revamp",
      detail: "Client explicitly referenced revamping their existing Shopify store.",
      status: "Confirmed",
      exactQuote: shopifyMatch,
    });
  } else if (androidAppMatch) {
    addReq({
      category: "deliverables",
      title: "Android mobile application",
      detail: "Client explicitly requested an Android app.",
      status: "Confirmed",
      exactQuote: androidAppMatch,
    });
  } else if (iosAppMatch) {
    addReq({
      category: "deliverables",
      title: "iOS mobile application",
      detail: "Client explicitly requested an iOS app.",
      status: "Confirmed",
      exactQuote: iosAppMatch,
    });
  } else if (mobileAppMatch) {
    addReq({
      category: "deliverables",
      title: "Mobile application",
      detail: "Target operating systems (iOS/Android) are not specified.",
      status: "Unclear",
      exactQuote: mobileAppMatch,
    });
  } else if (webAppMatch) {
    addReq({
      category: "deliverables",
      title: "Web application",
      detail: "Application scope, modules, and user roles require breakdown.",
      status: "Unclear",
      exactQuote: webAppMatch,
    });
  } else if (websiteMatch) {
    const isVagueWeb = /\b(modern|simple|clean|quickly|basic|nice)\b/i.test(
      websiteMatch
    );
    addReq({
      category: "deliverables",
      title: "Business website",
      detail: isVagueWeb
        ? "Website requested with subjective qualifiers; exact page count and features are unstated."
        : "Website explicitly requested; exact page count still requires confirmation.",
      status: isVagueWeb ? "Unclear" : "Confirmed",
      exactQuote: websiteMatch,
    });
  } else if (storeMatch) {
    addReq({
      category: "deliverables",
      title: "E-commerce storefront",
      detail: "Online store mentioned without specifying platform or catalog size.",
      status: "Unclear",
      exactQuote: storeMatch,
    });
  } else {
    const firstSentence = extractMatch(raw, /^[^.!?\n]+/);
    addReq({
      category: "deliverables",
      title: "Primary deliverable",
      detail:
        "Core project deliverable and exact format are not clearly bounded in the message.",
      status: "Unclear",
      exactQuote: firstSentence,
    });
  }

  const responsiveMatch = extractMatch(
    raw,
    /works?\s+well\s+on\s+phones|mobile[- ]friendly|responsive/i
  );
  if (responsiveMatch) {
    addReq({
      category: "features",
      title: "Mobile responsiveness",
      detail: "Explicitly requires phone usability.",
      status: "Confirmed",
      exactQuote: responsiveMatch,
    });
  }

  const trackingMatch = extractMatch(
    raw,
    /track\s+orders\s+in\s+real\s+time|real[- ]time\s+tracking/i
  );
  if (trackingMatch) {
    addReq({
      category: "features",
      title: "Real-time order tracking",
      detail:
        "Explicitly requested; GPS update frequency, map provider, and backend feed are unspecified.",
      status: "Confirmed",
      exactQuote: trackingMatch,
    });
    addQ({
      priority: "P0",
      question:
        "Where will live order and driver location data come from (existing backend/API or a new backend we need to build)?",
      whyItMatters:
        "Real-time tracking requires GPS polling, maps licensing, and backend infrastructure that heavily drive cost.",
      selected: true,
    });
  }

  const loginMatch = extractMatch(
    raw,
    /simple\s+login|user\s+login|authentication|sign\s*in/i
  );
  if (loginMatch) {
    addReq({
      category: "features",
      title: "User login / authentication",
      detail:
        "Login requested, but auth method (email/password, OTP, SSO) and account provisioning are unstated.",
      status: "Unclear",
      exactQuote: loginMatch,
    });
    addQ({
      priority: "P1",
      question:
        "Which login method do you need (email/password, phone OTP, or company SSO), and can drivers self-register or are accounts created by an admin?",
      whyItMatters:
        "Auth flows and admin account management change backend and testing scope.",
      selected: true,
    });
  }

  const checkoutMatch = extractMatch(
    raw,
    /better\s+checkout|checkout\s+(?:flow|revamp|redesign)/i
  );
  if (checkoutMatch) {
    addReq({
      category: "features",
      title: "Checkout improvement",
      detail:
        "Goal stated vaguely without specifying current friction, payment gateways, or Shopify Plus limitations.",
      status: "Unclear",
      exactQuote: checkoutMatch,
    });
    addQ({
      priority: "P0",
      question:
        "Are you on Shopify Plus (which allows checkout UI extensions), and what specific checkout issues are causing drop-offs today?",
      whyItMatters: "Standard Shopify plans restrict checkout customization.",
      selected: true,
    });
  }

  const productPagesMatch = extractMatch(
    raw,
    /clean\s+product\s+pages|product\s+pages/i
  );
  if (productPagesMatch) {
    addReq({
      category: "features",
      title: "Product pages redesign",
      detail:
        "Mentions product pages without SKU count, variant complexity, or content readiness.",
      status: "Unclear",
      exactQuote: productPagesMatch,
    });
  }

  const whatsappMatch = extractMatch(raw, /whatsapp\s+chat/i);
  if (whatsappMatch) {
    addReq({
      category: "features",
      title: "WhatsApp chat integration",
      detail:
        "Explicitly requests WhatsApp chat; unclear whether a simple chat link/widget or WhatsApp Business API automation is expected.",
      status: "Confirmed",
      exactQuote: whatsappMatch,
    });
    addQ({
      priority: "P1",
      question:
        "For WhatsApp chat, do you want a click-to-chat floating button or automated messaging via the WhatsApp Business API?",
      whyItMatters:
        "A widget takes under an hour; API automation requires Meta approval and ongoing fees.",
      selected: true,
    });
  }

  const salesGoalMatch = extractMatch(
    raw,
    /to\s+boost\s+sales|increase\s+conversions?/i
  );
  if (salesGoalMatch) {
    addReq({
      category: "constraints",
      title: "Business objective: increase sales",
      detail:
        "States desired business outcome without baseline metrics or target KPI.",
      status: "Unclear",
      exactQuote: salesGoalMatch,
    });
  }

  const nextMonthMatch = extractMatch(raw, /by\s+next\s+month|next\s+month/i);
  const asapMatch = extractMatch(raw, /let\s+us\s+know\s+asap|\basap\b/i);
  const quicklyMatch = extractMatch(raw, /\bquickly\b/i);
  const exactDateMatch = extractMatch(
    raw,
    /\b(?:by\s+)?(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:,?\s*\d{4})?\b|\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b|\b\d+\s+(?:days?|weeks?|months?)\b/i
  );

  let timelineField = "To be confirmed";
  if (exactDateMatch) {
    addReq({
      category: "dates",
      title: "Target timeline / deadline",
      detail: "Numeric timeframe or date explicitly stated in message.",
      status: "Confirmed",
      exactQuote: exactDateMatch,
    });
    timelineField = exactDateMatch;
  } else if (nextMonthMatch) {
    addReq({
      category: "dates",
      title: "Target delivery window",
      detail:
        "Relative deadline ('next month') without a fixed launch date or milestone schedule.",
      status: "Unclear",
      exactQuote: nextMonthMatch,
    });
    timelineField = `To be confirmed (mentioned: "${nextMonthMatch}")`;
  } else if (asapMatch || quicklyMatch) {
    addReq({
      category: "dates",
      title: "Delivery timeline",
      detail: "Urgency implied without a concrete launch date or phase schedule.",
      status: "Unclear",
      exactQuote: asapMatch || quicklyMatch,
    });
  } else {
    addReq({
      category: "dates",
      title: "Project deadline & launch date",
      detail:
        "No delivery date, start date, or milestone schedule is stated in the message.",
      status: "Missing",
      exactQuote: null,
    });
  }

  const numericBudgetMatch = extractMatch(
    raw,
    /(?:USD|EUR|GBP|INR|\$|€|£)\s?\d[\d,.]*\s*[kKmM]?/
  );
  const tightBudgetMatch = extractMatch(
    raw,
    /budget\s+is\s+tight|tight\s+budget|limited\s+budget|low\s+budget/i
  );
  if (numericBudgetMatch) {
    addReq({
      category: "constraints",
      title: "Stated budget",
      detail: "Explicit numeric budget reference found in message.",
      status: "Confirmed",
      exactQuote: numericBudgetMatch,
    });
  } else if (tightBudgetMatch) {
    addReq({
      category: "constraints",
      title: "Budget constraint",
      detail:
        "Budget sensitivity stated without an actual dollar range or ceiling.",
      status: "Unclear",
      exactQuote: tightBudgetMatch,
    });
  } else {
    addReq({
      category: "constraints",
      title: "Budget range",
      detail: "No budget range or payment structure is mentioned.",
      status: "Missing",
      exactQuote: null,
    });
  }

  const logosLaterMatch = extractMatch(
    raw,
    /we['’]ll\s+send\s+logos\s+later|send\s+(?:the\s+)?logos?\s+later/i
  );
  let contentOwnershipField = "To be confirmed";
  if (logosLaterMatch) {
    addReq({
      category: "responsibilities",
      title: "Brand logo & asset handoff",
      detail:
        "Client states logos will follow later, with no delivery date or mention of copy/product photography ownership.",
      status: "Unclear",
      exactQuote: logosLaterMatch,
    });
    contentOwnershipField =
      "To be confirmed (client mentioned sending logos later; copy & photos unconfirmed)";
  } else {
    addReq({
      category: "responsibilities",
      title: "Content, copy & asset ownership",
      detail:
        "Message does not specify who provides copywriting, photography, logos, or brand guidelines.",
      status: "Missing",
      exactQuote: null,
    });
  }

  if (websiteMatch || shopifyMatch || storeMatch) {
    addReq({
      category: "deliverables",
      title: "Exact page count / template scope",
      detail:
        "Number of unique pages, templates, or product templates to design and build is not stated.",
      status: "Missing",
      exactQuote: null,
    });
  }

  addReq({
    category: "constraints",
    title: "Acceptance criteria & sign-off",
    detail:
      "No measurable definition of done, revision cap, browser/device matrix, or approval process is defined.",
    status: "Missing",
    exactQuote: null,
  });

  if (!exactDateMatch) {
    addQ({
      priority: "P0",
      question:
        "What is your exact target launch date, and is it tied to a fixed business event?",
      whyItMatters:
        "Determines whether scope must be phased into an MVP and sets realistic delivery staffing.",
      selected: true,
    });
  }

  if (!numericBudgetMatch) {
    addQ({
      priority: "P0",
      question: "What budget range have you set aside for this project?",
      whyItMatters:
        "Prevents quoting an oversized solution and helps prioritize must-have vs. later-phase features.",
      selected: true,
    });
  }

  if (websiteMatch || shopifyMatch || storeMatch) {
    addQ({
      priority: "P0",
      question:
        "Exactly which pages or templates need to be built/redesigned (for example: Home, About, Services, Contact, Product, Cart)?",
      whyItMatters:
        "Page and template count is the primary driver of design, development, and QA effort.",
      selected: true,
    });
  }

  if (androidAppMatch) {
    addQ({
      priority: "P0",
      question:
        "Do drivers also need an admin/dispatch web dashboard, or does one already exist? And should the app be published to the Google Play Store or distributed internally?",
      whyItMatters:
        "Dispatch tooling and Play Store compliance add significant timeline and effort.",
      selected: true,
    });
  }

  addQ({
    priority: "P1",
    question:
      "Will you be supplying final copy, photos, and logos — and by what date can those assets be delivered?",
    whyItMatters:
      "Missing assets are the #1 cause of launch delays on fixed-scope projects.",
    selected: true,
  });

  addQ({
    priority: "P1",
    question:
      "What does successful launch look like to you (acceptance criteria), and how many rounds of design revisions should we include?",
    whyItMatters:
      "Prevents open-ended revision loops and locks down objective project sign-off.",
    selected: true,
  });

  if (vagueTerms.length > 0) {
    const sampleTerms = vagueTerms
      .slice(0, 3)
      .map((v) => `"${v.term}"`)
      .join(", ");
    addQ({
      priority: "P2",
      question: `Could you share 2–3 reference sites or apps that reflect what you mean by ${sampleTerms}?`,
      whyItMatters:
        "Turns subjective adjectives into shared visual expectations before design starts.",
      selected: false,
    });
  }

  addQ({
    priority: "P2",
    question:
      "Who will handle hosting, domain/account access, and ongoing maintenance after launch?",
    whyItMatters:
      "Clarifies post-launch ownership and optional retainer needs early.",
    selected: false,
  });

  const confirmedDeliverable = requirements.find(
    (r) => r.category === "deliverables" && r.status === "Confirmed"
  );
  const projectGoal = confirmedDeliverable?.exactQuote
    ? confirmedDeliverable.exactQuote
    : "To be confirmed";

  const validatedRequirements = validateRequirementQuotes(raw, requirements);
  const checklist = validatedRequirements
    .filter((r) => r.category === "deliverables" || r.category === "features")
    .map((r, i) => ({ id: `chk-${i + 1}`, text: r.title, status: r.status }));

  if (checklist.length === 0) {
    checklist.push({
      id: "chk-1",
      text: "Confirm exact deliverables list",
      status: "Missing",
    });
  }

  return {
    requirements: validatedRequirements,
    vagueTerms,
    brief: {
      projectGoal,
      timeline: timelineField,
      contentOwnership: contentOwnershipField,
      acceptanceCriteria: "To be confirmed",
      checklist,
    },
    questions,
  };
}

// --- Gemini Sanitization & Execution ---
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
      return {
        id:
          typeof item.id === "string" && item.id.trim()
            ? item.id.trim()
            : `q-${idx + 1}`,
        priority,
        question,
        whyItMatters,
        selected: priority === "P0" || priority === "P1",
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

function formatFallbackReason(error: unknown): string {
  const raw =
    error instanceof Error ? error.message : "Live AI service error.";
  const upper = raw.toUpperCase();
  if (raw.includes("GEMINI_API_KEY is not configured")) {
    return "GEMINI_API_KEY is missing in environment variables (add it in Vercel Settings and redeploy).";
  }
  if (upper.includes("API_KEY_INVALID") || upper.includes("INVALID API KEY")) {
    return "API key was rejected (invalid key). Double-check GEMINI_API_KEY in Vercel.";
  }
  if (upper.includes("PERMISSION_DENIED") || upper.includes("403")) {
    return "API key permission denied (403). Check key restrictions and Gemini API access.";
  }
  if (upper.includes("RESOURCE_EXHAUSTED") || upper.includes("429")) {
    return "Gemini API quota exceeded (429). Wait a moment or check billing/quota.";
  }
  if (upper.includes("NOT_FOUND") || upper.includes("404")) {
    return `Model or endpoint not found (404): ${raw.slice(0, 140)}`;
  }
  if (upper.includes("TIMED OUT") || upper.includes("TIMEOUT")) {
    return "Gemini API request timed out. Tap Retry Live AI to try again.";
  }
  return raw.replace(/\s+/g, " ").trim().slice(0, 180);
}

async function analyzeWithGemini(rawText: string): Promise<AnalysisResult> {
  const rawKey =
    process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";
  const apiKey = rawKey.trim().replace(/^["']|["']$/g, "");
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error("GEMINI_API_KEY is not configured.");
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });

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

  const rawText =
    body &&
    typeof body === "object" &&
    typeof (body as { rawText?: unknown }).rawText === "string"
      ? (body as { rawText: string }).rawText.trim()
      : "";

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
    const reason = formatFallbackReason(error);
    console.warn(
      "[BriefReady api/analyze] Falling back to local parser:",
      error instanceof Error ? error.message : error
    );

    const fallbackAnalysis = runLocalDeterministicParser(rawText);
    const payload: AnalyzeApiResponse = {
      analysis: fallbackAnalysis,
      usedFallback: true,
      fallbackReason: reason,
      engine: "local-deterministic",
    };
    res.status(200).json(payload);
  }
}
