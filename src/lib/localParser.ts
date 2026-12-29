import type {
  AnalysisResult,
  ClientQuestion,
  ExtractedRequirement,
} from "../types/brief.ts";
import { detectVagueTerms } from "./vagueDetector.ts";
import { validateRequirementQuotes } from "./quoteValidator.ts";

function extractMatch(raw: string, pattern: RegExp): string | null {
  const m = raw.match(pattern);
  return m ? m[0].trim() : null;
}

/**
 * Zero-assumption deterministic local parser used only when the live Gemini API
 * is unavailable or times out. Strictly extracts verbatim substrings from rawText
 * and never invents budgets, page counts, tech stacks, or timelines.
 */
export function runLocalDeterministicParser(rawInput: string): AnalysisResult {
  const raw = rawInput.trim();
  const vagueTerms = detectVagueTerms(raw);
  const requirements: ExtractedRequirement[] = [];
  const questions: ClientQuestion[] = [];
  let reqCounter = 1;
  let qCounter = 1;

  const addReq = (item: Omit<ExtractedRequirement, "id">) => {
    requirements.push({
      id: `req-${reqCounter++}`,
      ...item,
    });
  };

  const addQ = (item: Omit<ClientQuestion, "id">) => {
    questions.push({
      id: `q-${qCounter++}`,
      ...item,
    });
  };

  // --- Platform / Core Deliverable signals ---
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
    const isVagueWeb = /\b(modern|simple|clean|quickly|basic|nice)\b/i.test(websiteMatch);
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
    // Fallback to first sentence as an unclear primary deliverable
    const firstSentence = extractMatch(raw, /^[^.!?\n]+/);
    addReq({
      category: "deliverables",
      title: "Primary deliverable",
      detail: "Core project deliverable and exact format are not clearly bounded in the message.",
      status: "Unclear",
      exactQuote: firstSentence,
    });
  }

  // --- Feature signals ---
  const responsiveMatch = extractMatch(raw, /works?\s+well\s+on\s+phones|mobile[- ]friendly|responsive/i);
  if (responsiveMatch) {
    addReq({
      category: "features",
      title: "Mobile responsiveness",
      detail: "Explicitly requires phone usability.",
      status: "Confirmed",
      exactQuote: responsiveMatch,
    });
  }

  const trackingMatch = extractMatch(raw, /track\s+orders\s+in\s+real\s+time|real[- ]time\s+tracking/i);
  if (trackingMatch) {
    addReq({
      category: "features",
      title: "Real-time order tracking",
      detail: "Explicitly requested; GPS update frequency, map provider, and backend feed are unspecified.",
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

  const loginMatch = extractMatch(raw, /simple\s+login|user\s+login|authentication|sign\s*in/i);
  if (loginMatch) {
    addReq({
      category: "features",
      title: "User login / authentication",
      detail: "Login requested, but auth method (email/password, OTP, SSO) and account provisioning are unstated.",
      status: "Unclear",
      exactQuote: loginMatch,
    });
    addQ({
      priority: "P1",
      question:
        "Which login method do you need (email/password, phone OTP, or company SSO), and can drivers self-register or are accounts created by an admin?",
      whyItMatters: "Auth flows and admin account management change backend and testing scope.",
      selected: true,
    });
  }

  const checkoutMatch = extractMatch(raw, /better\s+checkout|checkout\s+(?:flow|revamp|redesign)/i);
  if (checkoutMatch) {
    addReq({
      category: "features",
      title: "Checkout improvement",
      detail: "Goal stated vaguely without specifying current friction, payment gateways, or Shopify Plus limitations.",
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

  const productPagesMatch = extractMatch(raw, /clean\s+product\s+pages|product\s+pages/i);
  if (productPagesMatch) {
    addReq({
      category: "features",
      title: "Product pages redesign",
      detail: "Mentions product pages without SKU count, variant complexity, or content readiness.",
      status: "Unclear",
      exactQuote: productPagesMatch,
    });
  }

  const whatsappMatch = extractMatch(raw, /whatsapp\s+chat/i);
  if (whatsappMatch) {
    addReq({
      category: "features",
      title: "WhatsApp chat integration",
      detail: "Explicitly requests WhatsApp chat; unclear whether a simple chat link/widget or WhatsApp Business API automation is expected.",
      status: "Confirmed",
      exactQuote: whatsappMatch,
    });
    addQ({
      priority: "P1",
      question:
        "For WhatsApp chat, do you want a click-to-chat floating button or automated messaging via the WhatsApp Business API?",
      whyItMatters: "A widget takes under an hour; API automation requires Meta approval and ongoing fees.",
      selected: true,
    });
  }

  const salesGoalMatch = extractMatch(raw, /to\s+boost\s+sales|increase\s+conversions?/i);
  if (salesGoalMatch) {
    addReq({
      category: "constraints",
      title: "Business objective: increase sales",
      detail: "States desired business outcome without baseline metrics or target KPI.",
      status: "Unclear",
      exactQuote: salesGoalMatch,
    });
  }

  // --- Dates / Timeline signals ---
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
      detail: "Relative deadline ('next month') without a fixed launch date or milestone schedule.",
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
      detail: "No delivery date, start date, or milestone schedule is stated in the message.",
      status: "Missing",
      exactQuote: null,
    });
  }

  // --- Budget / Constraints signals ---
  const numericBudgetMatch = extractMatch(raw, /(?:USD|EUR|GBP|INR|\$|€|£)\s?\d[\d,.]*\s*[kKmM]?/);
  const tightBudgetMatch = extractMatch(raw, /budget\s+is\s+tight|tight\s+budget|limited\s+budget|low\s+budget/i);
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
      detail: "Budget sensitivity stated without an actual dollar range or ceiling.",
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

  // --- Responsibilities / Content Ownership ---
  const logosLaterMatch = extractMatch(raw, /we['’]ll\s+send\s+logos\s+later|send\s+(?:the\s+)?logos?\s+later/i);
  let contentOwnershipField = "To be confirmed";
  if (logosLaterMatch) {
    addReq({
      category: "responsibilities",
      title: "Brand logo & asset handoff",
      detail: "Client states logos will follow later, with no delivery date or mention of copy/product photography ownership.",
      status: "Unclear",
      exactQuote: logosLaterMatch,
    });
    contentOwnershipField = "To be confirmed (client mentioned sending logos later; copy & photos unconfirmed)";
  } else {
    addReq({
      category: "responsibilities",
      title: "Content, copy & asset ownership",
      detail: "Message does not specify who provides copywriting, photography, logos, or brand guidelines.",
      status: "Missing",
      exactQuote: null,
    });
  }

  // --- Missing Critical Scope Anchors ---
  if (websiteMatch || shopifyMatch || storeMatch) {
    addReq({
      category: "deliverables",
      title: "Exact page count / template scope",
      detail: "Number of unique pages, templates, or product templates to design and build is not stated.",
      status: "Missing",
      exactQuote: null,
    });
  }

  addReq({
    category: "constraints",
    title: "Acceptance criteria & sign-off",
    detail: "No measurable definition of done, revision cap, browser/device matrix, or approval process is defined.",
    status: "Missing",
    exactQuote: null,
  });

  // --- Prioritized P0/P1/P2 Client Questions ---
  if (!exactDateMatch) {
    addQ({
      priority: "P0",
      question: "What is your exact target launch date, and is it tied to a fixed business event?",
      whyItMatters: "Determines whether scope must be phased into an MVP and sets realistic delivery staffing.",
      selected: true,
    });
  }

  if (!numericBudgetMatch) {
    addQ({
      priority: "P0",
      question: "What budget range have you set aside for this project?",
      whyItMatters: "Prevents quoting an oversized solution and helps prioritize must-have vs. later-phase features.",
      selected: true,
    });
  }

  if (websiteMatch || shopifyMatch || storeMatch) {
    addQ({
      priority: "P0",
      question:
        "Exactly which pages or templates need to be built/redesigned (for example: Home, About, Services, Contact, Product, Cart)?",
      whyItMatters: "Page and template count is the primary driver of design, development, and QA effort.",
      selected: true,
    });
  }

  if (androidAppMatch) {
    addQ({
      priority: "P0",
      question:
        "Do drivers also need an admin/dispatch web dashboard, or does one already exist? And should the app be published to the Google Play Store or distributed internally?",
      whyItMatters: "Dispatch tooling and Play Store compliance add significant timeline and effort.",
      selected: true,
    });
  }

  addQ({
    priority: "P1",
    question:
      "Will you be supplying final copy, photos, and logos — and by what date can those assets be delivered?",
    whyItMatters: "Missing assets are the #1 cause of launch delays on fixed-scope projects.",
    selected: true,
  });

  addQ({
    priority: "P1",
    question:
      "What does successful launch look like to you (acceptance criteria), and how many rounds of design revisions should we include?",
    whyItMatters: "Prevents open-ended revision loops and locks down objective project sign-off.",
    selected: true,
  });

  if (vagueTerms.length > 0) {
    const sampleTerms = vagueTerms.slice(0, 3).map((v) => `"${v.term}"`).join(", ");
    addQ({
      priority: "P2",
      question: `Could you share 2–3 reference sites or apps that reflect what you mean by ${sampleTerms}?`,
      whyItMatters: "Turns subjective adjectives into shared visual expectations before design starts.",
      selected: false,
    });
  }

  addQ({
    priority: "P2",
    question:
      "Who will handle hosting, domain/account access, and ongoing maintenance after launch?",
    whyItMatters: "Clarifies post-launch ownership and optional retainer needs early.",
    selected: false,
  });

  // Determine grounded Project Goal (only confirmed core statement)
  const confirmedDeliverable = requirements.find(
    (r) => r.category === "deliverables" && r.status === "Confirmed"
  );
  const projectGoal = confirmedDeliverable?.exactQuote
    ? confirmedDeliverable.exactQuote
    : "To be confirmed";

  const validatedRequirements = validateRequirementQuotes(raw, requirements);

  const checklist = validatedRequirements
    .filter((r) => r.category === "deliverables" || r.category === "features")
    .map((r, i) => ({
      id: `chk-${i + 1}`,
      text: r.title,
      status: r.status,
    }));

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
