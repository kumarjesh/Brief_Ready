import type {
  ChangeLogEntry,
  QaShareDoc,
  SavedBrief,
  ScopeBaseline,
  SignoffReceiptDoc,
  TimelineEvent,
  WorkspaceTab,
} from "../types/brief.ts";
import { detectVagueTerms } from "./vagueDetector.ts";
import { validateRequirementQuotes } from "./quoteValidator.ts";

export interface DemoStepMeta {
  step: number;
  shortTitle: string;
  title: string;
  summary: string;
  tab: WorkspaceTab;
}

export const DEMO_STEPS: DemoStepMeta[] = [
  {
    step: 1,
    shortTitle: "Vague Audit",
    title: "Step 1: Vague Request Audit",
    summary:
      "A typical WhatsApp request scores low (High Scope Risk) with vague words flagged and unstated details kept “To be confirmed.”",
    tab: "audit",
  },
  {
    step: 2,
    shortTitle: "Q&A Loop",
    title: "Step 2: Client Q&A Reply Loop",
    summary:
      "The client answers via a zero-login Q&A link. Importing their reply re-audits the brief and lifts clarity to Safe to Quote.",
    tab: "questions",
  },
  {
    step: 3,
    shortTitle: "Creep Defense",
    title: "Step 3: Baseline Lock & Scope Creep",
    summary:
      "Baseline v1 is locked. A sneaky request for Stripe checkout & loyalty points is logged with cost estimate and diplomatic pushback.",
    tab: "changelog",
  },
  {
    step: 4,
    shortTitle: "Sign-Off PDF",
    title: "Step 4: One-Page Scope Receipt",
    summary:
      "Deliverables, “Not Included” exclusions, and approved add-ons freeze into a printable agreement signed electronically by the client.",
    tab: "brief",
  },
  {
    step: 5,
    shortTitle: "Timeline",
    title: "Step 5: Client Message Timeline",
    summary:
      "Every message, Q&A reply, score jump, baseline lock, change request, and sign-off is preserved in one searchable audit trail.",
    tab: "timeline",
  },
];

const DEMO_BRIEF_ID = "demo-bakery-walkthrough";
const DEMO_INITIAL_RAW =
  "Hey! We need a modern website for our new bakery ASAP. Should look clean and simple, show our menu, and let customers order cakes online. Let me know when you can start!";

const DEMO_REPLY_TEXT = [
  "Client: Priya Nair",
  "Q1: How many pages do you need and what does online ordering include?\nA1: 5 pages: Home, Menu, Custom Cake Form, About, Contact. No online payment yet — just an order request form that emails us.",
  "Q2: Who is providing text, logo, and photography?\nA2: We will provide the logo, menu text, and bakery photos by next Monday.",
  "Q3: What is your target launch date?\nA3: Target launch is 3 weeks from kickoff (Feb 15).",
  "Q4: How will we know the project is ready to approve?\nA4: Final approval when all 5 pages work on mobile and the form sends test emails.",
].join("\n\n");

const DEMO_COMBINED_RAW = `${DEMO_INITIAL_RAW}\n\n--- Client Q&A Link Reply (Jan 12) ---\n${DEMO_REPLY_TEXT}`;

export const DEMO_CHANGE_ENTRY_ID = "demo-chg-stripe";

const DEMO_CHANGE_ENTRY: ChangeLogEntry = {
  id: DEMO_CHANGE_ENTRY_ID,
  description:
    "Add Stripe checkout, customer login accounts, and a loyalty points system",
  sourceQuote:
    "Also can we add Stripe checkout, customer login accounts, and a loyalty points system?",
  requestedDate: "2027-01-18",
  impact: "Both",
  status: "Pending Approval",
  estimatedHours: 16,
  estimatedDays: 4,
  estimatedCost: 960,
  currency: "USD",
};

const DEMO_APPROVED_CHANGE_ENTRY: ChangeLogEntry = {
  ...DEMO_CHANGE_ENTRY,
  status: "Approved",
};

const DEMO_EXCLUSIONS = [
  {
    id: "excl-1",
    text: "Copywriting, menu wording, and product photography",
    reason: "Client agreed to supply logo, menu text, and bakery photos.",
    included: true,
  },
  {
    id: "excl-2",
    text: "Online payment gateway / Stripe checkout & customer accounts",
    reason: "v1 uses an email order-request form only; payments are quoted separately.",
    included: true,
  },
  {
    id: "excl-3",
    text: "Domain registration, hosting fees, and email service subscriptions",
    reason: "Recurring third-party infrastructure costs are billed directly to the client.",
    included: true,
  },
  {
    id: "excl-4",
    text: "Post-launch content updates, SEO campaigns, and paid ads",
    reason: "Outside initial 3-week build unless added via a maintenance retainer.",
    included: true,
  },
];

const DEMO_BASELINE: ScopeBaseline = {
  version: 1,
  lockedAt: "2027-01-13T10:15:00.000Z",
  clarityScore: 83,
  projectGoal:
    "Launch a 5-page mobile-ready website for Crumb & Crust Bakery with a menu showcase and email-based custom cake order request form.",
  timeline: "3 weeks from kickoff — target launch Feb 15.",
  contentOwnership:
    "Client provides logo, menu text, and bakery photos by next Monday.",
  acceptanceCriteria:
    "All 5 pages render cleanly on mobile and the order request form delivers test emails.",
  deliverables: [
    "Home page highlighting bakery story and signature cakes",
    "Menu page showcasing cakes and pricing",
    "Custom Cake order request form sending email notifications",
    "About page",
    "Contact page with location and inquiry details",
    "Responsive mobile layout verification and test email check",
  ],
  exclusions: DEMO_EXCLUSIONS.map((e) => e.text),
};

export const DEMO_QA_SHARE: QaShareDoc = {
  shareId: "demo-qa-crumb-crust-2027",
  briefId: DEMO_BRIEF_ID,
  ownerId: "demo-user",
  briefTitle: "Crumb & Crust Bakery Website",
  freelancerName: "Rajesh Kumar",
  status: "submitted",
  clientName: "Priya Nair",
  clientNote: "Thanks for keeping this simple — happy to jump on a quick kickoff call Monday!",
  importedToBrief: true,
  createdAt: "2027-01-12T09:10:00.000Z",
  submittedAt: "2027-01-12T14:25:00.000Z",
  questions: [
    {
      id: "dq-1",
      priority: "P0",
      question: "How many pages do you need and what does online ordering include?",
      answer:
        "5 pages: Home, Menu, Custom Cake Form, About, Contact. No online payment yet — just an order request form that emails us.",
    },
    {
      id: "dq-2",
      priority: "P0",
      question: "Who is providing text, logo, and photography?",
      answer:
        "We will provide the logo, menu text, and bakery photos by next Monday.",
    },
    {
      id: "dq-3",
      priority: "P1",
      question: "What is your target launch date?",
      answer: "Target launch is 3 weeks from kickoff (Feb 15).",
    },
    {
      id: "dq-4",
      priority: "P1",
      question: "How will we know the project is ready to approve?",
      answer:
        "Final approval when all 5 pages work on mobile and the form sends test emails.",
    },
  ],
};

export const DEMO_SIGNOFF_RECEIPT: SignoffReceiptDoc = {
  receiptId: "DEMO-RECEIPT-CRUMB-V1",
  briefId: DEMO_BRIEF_ID,
  ownerId: "demo-user",
  briefTitle: "Crumb & Crust Bakery Website",
  freelancerName: "Rajesh Kumar",
  baselineVersion: 1,
  clarityScore: 83,
  projectGoal: DEMO_BASELINE.projectGoal,
  timeline: DEMO_BASELINE.timeline,
  contentOwnership: DEMO_BASELINE.contentOwnership,
  acceptanceCriteria: DEMO_BASELINE.acceptanceCriteria,
  deliverables: DEMO_BASELINE.deliverables,
  exclusions: DEMO_BASELINE.exclusions,
  approvedAddons: [
    {
      description:
        "Add Stripe checkout, customer login accounts, and a loyalty points system",
      costLabel: "$960",
      days: 4,
    },
  ],
  status: "confirmed",
  clientSignedName: "Priya Nair",
  clientCompany: "Crumb & Crust Bakery",
  clientComment: "Confirmed — excited to kick off on Monday!",
  createdAt: "2027-01-13T10:30:00.000Z",
  confirmedAt: "2027-01-13T15:02:00.000Z",
};

const DEMO_TIMELINE_EVENTS: TimelineEvent[] = [
  {
    id: "demo-evt-5",
    briefId: DEMO_BRIEF_ID,
    ownerId: "demo-user",
    eventType: "signoff_confirmed",
    label: "Scope signed off by Priya Nair",
    content:
      'Baseline v1 confirmed electronically\nCompany: Crumb & Crust Bakery\nComment: "Confirmed — excited to kick off on Monday!"',
    source: "client",
    baselineVersion: 1,
    verdict: "Confirmed",
    createdAt: "2027-01-18T16:40:00.000Z",
  },
  {
    id: "demo-evt-4",
    briefId: DEMO_BRIEF_ID,
    ownerId: "demo-user",
    eventType: "change_logged",
    label: "Out-of-scope request logged ($960)",
    content:
      "Add Stripe checkout, customer login accounts, and a loyalty points system — flagged Out-of-Scope against Baseline v1 (+16h / +4 days).",
    source: "client",
    verdict: "Out-of-Scope",
    createdAt: "2027-01-18T11:20:00.000Z",
  },
  {
    id: "demo-evt-3",
    briefId: DEMO_BRIEF_ID,
    ownerId: "demo-user",
    eventType: "baseline_locked",
    label: "Baseline v1 locked",
    content:
      "6 deliverables and 4 explicit exclusions frozen at 83% clarity.",
    source: "freelancer",
    baselineVersion: 1,
    scoreAfter: 83,
    verdict: "Safe to Quote",
    createdAt: "2027-01-13T10:15:00.000Z",
  },
  {
    id: "demo-evt-2",
    briefId: DEMO_BRIEF_ID,
    ownerId: "demo-user",
    eventType: "qa_submitted",
    label: "Q&A Link reply imported (Priya Nair)",
    content: DEMO_REPLY_TEXT,
    source: "client",
    scoreBefore: 22,
    scoreAfter: 83,
    verdict: "Safe to Quote",
    createdAt: "2027-01-12T14:28:00.000Z",
  },
  {
    id: "demo-evt-1",
    briefId: DEMO_BRIEF_ID,
    ownerId: "demo-user",
    eventType: "initial_brief",
    label: "Initial client request analyzed",
    content: DEMO_INITIAL_RAW,
    source: "client",
    scoreAfter: 22,
    verdict: "High Scope Risk",
    createdAt: "2027-01-12T09:00:00.000Z",
  },
];

function buildStep1Brief(): SavedBrief {
  const requirements = validateRequirementQuotes(DEMO_INITIAL_RAW, [
    {
      id: "dr-1",
      category: "deliverables",
      title: "Bakery website",
      detail: "Website requested for a new bakery.",
      status: "Confirmed",
      exactQuote: "new bakery",
    },
    {
      id: "dr-2",
      category: "features",
      title: "Menu display",
      detail: "Site must display the bakery's menu.",
      status: "Confirmed",
      exactQuote: "show our menu",
    },
    {
      id: "dr-3",
      category: "features",
      title: "Online cake ordering",
      detail:
        "Mentions ordering online, but does not clarify payments vs. inquiry form.",
      status: "Unclear",
      exactQuote: "order cakes online",
    },
    {
      id: "dr-4",
      category: "constraints",
      title: "Visual style direction",
      detail: "Uses subjective wording without visual references or brand guide.",
      status: "Unclear",
      exactQuote: "modern website",
    },
    {
      id: "dr-5",
      category: "deliverables",
      title: "Exact page count",
      detail: "Number and names of pages are not specified.",
      status: "Missing",
      exactQuote: null,
    },
    {
      id: "dr-6",
      category: "dates",
      title: "Target launch date",
      detail: "Only says ASAP — no concrete calendar deadline given.",
      status: "Missing",
      exactQuote: null,
    },
    {
      id: "dr-7",
      category: "responsibilities",
      title: "Content & photo ownership",
      detail: "Unclear who provides logo, menu copy, and cake photography.",
      status: "Missing",
      exactQuote: null,
    },
  ]);

  return {
    id: DEMO_BRIEF_ID,
    title: "Crumb & Crust Bakery Website (Demo)",
    rawText: DEMO_INITIAL_RAW,
    createdAt: "2027-01-12T09:00:00.000Z",
    updatedAt: "2027-01-12T09:00:00.000Z",
    usedFallback: false,
    changeLog: [],
    scoreHistory: [
      {
        id: "snap-demo-1",
        label: "Initial audit",
        score: 22,
        verdict: "High Scope Risk",
        timestamp: "2027-01-12T09:00:00.000Z",
      },
    ],
    timeline: [DEMO_TIMELINE_EVENTS[4]],
    analysis: {
      requirements,
      vagueTerms: detectVagueTerms(DEMO_INITIAL_RAW),
      brief: {
        projectGoal: "Build a website for a new bakery showing the menu and cake ordering.",
        timeline: "To be confirmed",
        contentOwnership: "To be confirmed",
        acceptanceCriteria: "To be confirmed",
        checklist: [
          { id: "chk-1", text: "Display bakery menu", status: "Confirmed" },
          { id: "chk-2", text: "Online cake ordering workflow", status: "Unclear" },
          { id: "chk-3", text: "Confirm exact page count & sitemap", status: "Missing" },
          { id: "chk-4", text: "Confirm target launch date", status: "Missing" },
          { id: "chk-5", text: "Confirm logo, copy & photo provider", status: "Missing" },
        ],
        exclusions: DEMO_EXCLUSIONS,
      },
      questions: DEMO_QA_SHARE.questions.map((q) => ({
        id: q.id,
        priority: q.priority,
        question: q.question,
        whyItMatters:
          q.priority === "P0"
            ? "Blocker required before giving a fixed quote."
            : "Protects schedule and final handoff criteria.",
        selected: true,
      })),
    },
  };
}

function buildResolvedBrief(includeBaseline: boolean, approved: boolean): SavedBrief {
  const requirements = validateRequirementQuotes(DEMO_COMBINED_RAW, [
    {
      id: "dr-1",
      category: "deliverables",
      title: "5-page bakery website",
      detail: "Home, Menu, Custom Cake Form, About, and Contact pages.",
      status: "Confirmed",
      exactQuote: "5 pages: Home, Menu, Custom Cake Form, About, Contact",
    },
    {
      id: "dr-2",
      category: "features",
      title: "Menu showcase page",
      detail: "Display cakes and menu items.",
      status: "Confirmed",
      exactQuote: "show our menu",
    },
    {
      id: "dr-3",
      category: "features",
      title: "Email order request form",
      detail: "Custom cake order form emailing the bakery (no payment gateway in v1).",
      status: "Confirmed",
      exactQuote: "just an order request form that emails us",
    },
    {
      id: "dr-4",
      category: "constraints",
      title: "No online payment in v1",
      detail: "Explicitly excludes payment processing in the initial release.",
      status: "Confirmed",
      exactQuote: "No online payment yet",
    },
    {
      id: "dr-5",
      category: "responsibilities",
      title: "Logo & menu copy ownership",
      detail: "Client supplies logo and written menu copy.",
      status: "Confirmed",
      exactQuote: "We will provide the logo, menu text",
    },
    {
      id: "dr-6",
      category: "responsibilities",
      title: "Bakery photography delivery",
      detail: "Client delivers photos by next Monday.",
      status: "Confirmed",
      exactQuote: "bakery photos by next Monday",
    },
    {
      id: "dr-7",
      category: "dates",
      title: "3-week target launch",
      detail: "Launch targeted 3 weeks from kickoff (Feb 15).",
      status: "Confirmed",
      exactQuote: "Target launch is 3 weeks from kickoff (Feb 15)",
    },
    {
      id: "dr-8",
      category: "constraints",
      title: "Mobile readiness criteria",
      detail: "All 5 pages must work properly on mobile devices.",
      status: "Confirmed",
      exactQuote: "all 5 pages work on mobile",
    },
    {
      id: "dr-9",
      category: "constraints",
      title: "Form email test approval",
      detail: "Final approval confirmed after test order emails arrive.",
      status: "Confirmed",
      exactQuote: "the form sends test emails",
    },
    {
      id: "dr-10",
      category: "deliverables",
      title: "New bakery storefront presence",
      detail: "Primary launch site for the new bakery.",
      status: "Confirmed",
      exactQuote: "new bakery",
    },
  ]);

  const timeline = includeBaseline
    ? approved
      ? DEMO_TIMELINE_EVENTS
      : DEMO_TIMELINE_EVENTS.slice(1)
    : DEMO_TIMELINE_EVENTS.slice(3);

  return {
    id: DEMO_BRIEF_ID,
    title: "Crumb & Crust Bakery Website (Demo)",
    rawText: DEMO_COMBINED_RAW,
    createdAt: "2027-01-12T09:00:00.000Z",
    updatedAt: "2027-01-18T16:40:00.000Z",
    usedFallback: false,
    baseline: includeBaseline ? DEMO_BASELINE : undefined,
    changeLog: includeBaseline
      ? [approved ? DEMO_APPROVED_CHANGE_ENTRY : DEMO_CHANGE_ENTRY]
      : [],
    scoreHistory: [
      {
        id: "snap-demo-1",
        label: "Initial audit",
        score: 22,
        verdict: "High Scope Risk",
        timestamp: "2027-01-12T09:00:00.000Z",
      },
      {
        id: "snap-demo-2",
        label: "Q&A Link reply",
        score: 83,
        verdict: "Safe to Quote",
        timestamp: "2027-01-12T14:28:00.000Z",
      },
    ],
    timeline,
    analysis: {
      requirements,
      vagueTerms: detectVagueTerms(DEMO_COMBINED_RAW),
      brief: {
        projectGoal: DEMO_BASELINE.projectGoal,
        timeline: DEMO_BASELINE.timeline,
        contentOwnership: DEMO_BASELINE.contentOwnership,
        acceptanceCriteria: DEMO_BASELINE.acceptanceCriteria,
        checklist: DEMO_BASELINE.deliverables.map((text, idx) => ({
          id: `dchk-${idx + 1}`,
          text,
          status: "Confirmed" as const,
        })),
        exclusions: DEMO_EXCLUSIONS,
      },
      questions: DEMO_QA_SHARE.questions.map((q) => ({
        id: q.id,
        priority: q.priority,
        question: q.question,
        whyItMatters:
          q.priority === "P0"
            ? "Blocker required before giving a fixed quote."
            : "Protects schedule and final handoff criteria.",
        selected: true,
      })),
    },
  };
}

export function getDemoBriefForStep(step: number): SavedBrief {
  if (step <= 1) return buildStep1Brief();
  if (step === 2) return buildResolvedBrief(false, false);
  if (step === 3) return buildResolvedBrief(true, false);
  return buildResolvedBrief(true, true);
}
