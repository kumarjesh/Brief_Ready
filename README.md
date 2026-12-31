<div align="center">

<img src="./docs/images/banner.jpg" alt="BriefReady — Evidence-Locked Project Scoping & Zero-Assumption Briefs" width="100%" />

# BriefReady

**Evidence-Locked Project Scoping & Zero-Assumption Brief Generator for Freelancers and Small Teams**

Turn messy WhatsApp chats, emails, screenshots, and voice notes into a verifiable, quote-ready project brief — separating **Confirmed** facts, **Unclear** phrases, and **Missing** decisions with verbatim client quotes.

[![React](https://img.shields.io/badge/React-19-0f172a?style=flat-square&logo=react&logoColor=61dafb)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-8-0f172a?style=flat-square&logo=vite&logoColor=646cff)](https://vite.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-0f172a?style=flat-square&logo=typescript&logoColor=3178c6)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-0f172a?style=flat-square&logo=tailwindcss&logoColor=38bdf8)](https://tailwindcss.com/)
[![Gemini AI](https://img.shields.io/badge/Gemini-3.5_Flash--Lite_%26_Transcribe-3730a3?style=flat-square&logo=googlegemini&logoColor=white)](https://ai.google.dev/)
[![Firebase](https://img.shields.io/badge/Firebase-Auth_%26_Firestore-059669?style=flat-square&logo=firebase&logoColor=ffca28)](https://firebase.google.com/)
[![Vercel](https://img.shields.io/badge/Deploy-Vercel-0f172a?style=flat-square&logo=vercel&logoColor=white)](https://brief-ready-psi-ten.vercel.app/)

**[Live App](https://brief-ready-psi-ten.vercel.app/)** · **[Quick Start](#-quick-start-run-locally)** · **[Architecture](#-system-architecture)** · **[API Reference](#-api-endpoints)** · **[Firestore Model](#-firestore-data-model--security)**

</div>

---

## Why BriefReady?

Freelancers and boutique agencies lose revenue when projects start from vague messages like *"Build a modern website quickly."* Most AI summarizers silently hallucinate page counts, deadlines, and tech stacks to fill the blanks.

**BriefReady enforces a Zero-Assumption Framework:**
- **Verbatim Quote Locking** — Every `Confirmed` and `Unclear` requirement must carry an exact character-for-character substring from the client's message. A client-side validator (`src/lib/quoteValidator.ts`) automatically downgrades any claim whose quote cannot be matched verbatim.
- **No Silent Hallucinations** — Missing critical details (deadline, page count, content ownership, acceptance criteria) remain explicitly labeled **`To be confirmed`**.
- **Deterministic Offline Fallback** — If the live Gemini API is unreachable or no key is configured, BriefReady seamlessly switches to a deterministic local parser (`src/lib/localParser.ts`) and flags it transparently.

---

## How It Works

<p align="center">
  <img src="./docs/images/workflow.jpg" alt="BriefReady 4-step workflow: Paste or Upload, Audit and Lock, Share Q&A Link, Sign-Off Receipt" width="100%" />
</p>

1. **Paste or Upload** raw client requests (text, WhatsApp screenshots, uploaded audio, or live microphone recording).
2. **Audit & Lock** extracted requirements side-by-side with highlighted verbatim source quotes, a Clarity Score, vague-term flags, explicit exclusions, and **Baseline v1** lock.
3. **Share Q&A Link** (`?qa=<shareId>`) so clients answer `P0`/`P1`/`P2` questions with zero login — replies sync back live for one-click **Import & Re-Audit** and show the Clarity Score delta.
4. **Sign-Off Receipt** (`?signoff=<receiptId>`) generates a crisp, printable / PDF-saveable agreement page with deliverables, exclusions, approved add-ons, and one-time electronic client confirmation logged in the **Timeline** tab.

---

## Features

### Core Scoping & Quote Protection
- **Split-Pane Verbatim Source Anchor** — Click any requirement or vague-term flag to highlight and scroll straight to its exact substring inside the original client message.
- **Tri-State Classification** — Categorizes deliverables, features, constraints, dates, and responsibilities as `Confirmed`, `Unclear`, or `Missing`.
- **Self-Auditing Clarity Score** — Real-time weighted score (`0–100%`) with verdict badges (`Safe to Quote`, `Clarify Before Quoting`, `High Scope Risk`) and live before/after deltas after client replies.
- **Vague-Term Detector** — Deterministically catches subjective words (*"modern"*, *"simple"*, *"ASAP"*, *"user-friendly"*) and explains the missing decision.
- **Multimodal Intake** — Extract text from **WhatsApp screenshots** (OCR via `gemini-3.5-flash-lite`) and **voice notes / live mic recordings** (transcription via `gemini-3.5-transcribe`).

### Scope Control & Commercial Guardrails
- **Editable Brief & Checklist** — Live editing of project goal, timeline, content ownership, acceptance criteria, and deliverables with Markdown / plain-text export.
- **Auto-Generated Explicit Exclusions** — Builds a tailored *"Not Included in This Quote"* list to prevent unbilled rework.
- **Baseline v1 Scope Lock & Creep Checker** — Freeze deliverables and exclusions as a versioned baseline, then run follow-up client messages through `/api/check-scope` for an `In-Scope`, `Ambiguous`, or `Out-of-Scope` verdict.
- **Change Log, Cost Estimator & Diplomatic Pushback** — Track hourly rate & currency (`USD`, `EUR`, `GBP`, `INR`), estimate hours/days/cost, and generate polite WhatsApp/email pushback scripts.

### Round 3 — Client Loop & Cloud Persistence
- **Shareable Client Q&A Link (`?qa=<shareId>`)** — Zero-login, single-use link generated from selected questions. Client replies lock on submission and sync back live to the freelancer for one-click **Import & Re-Audit**.
- **One-Page Scope Sign-Off Receipt (`?signoff=<receiptId>`)** — Printable / PDF-ready agreement frozen from any locked baseline (with included deliverables, exclusions, and approved add-ons) featuring one-time client confirmation (`Name`, optional `Company` & `Comment`, server timestamp).
- **Persistent Client Message Timeline** — Dedicated 5th tab with search, category filters (`All Events`, `Messages & Media`, `Q&A & Replies`, `Scope & Changes`, `Sign-Off`), score deltas, expandable verbatim text, and manual note logging.
- **Dual Mode Persistence (Cloud + Guest Local)** — Works immediately offline using `localStorage`; signing in with **Google** unlocks cross-device **Firebase Firestore** sync and shareable client links.

---

## System Architecture

<p align="center">
  <img src="./docs/images/architecture.jpg" alt="BriefReady 4-column system architecture diagram" width="100%" />
</p>

### Client Share Link & Sign-Off Flow (Zero-Login Security Model)

Clients **never** need an account and **never** get access to a freelancer's `/briefs` collection. Public links use unguessable 24-character tokens and enforce single-shot terminal state transitions inside `firestore.rules`.

```mermaid
sequenceDiagram
    participant F as Freelancer (Google Auth)
    participant FS as Cloud Firestore
    participant C as Client (No Login)

    F->>FS: Create /qaShares/{shareId} (status: "open")
    F-->>C: Sends https://app/?qa={shareId}
    C->>FS: Read single /qaShares/{shareId} doc
    C->>FS: One-time update (status: "open" -> "submitted")
    FS-->>F: Live onSnapshot detects reply
    F->>F: Import & Re-Audit (Clarity Score delta)
    F->>FS: Log event in /briefs/{briefId}/timeline

    F->>FS: Create /signoffs/{receiptId} from locked Baseline
    F-->>C: Sends https://app/?signoff={receiptId}
    C->>FS: Read single /signoffs/{receiptId} doc
    C->>FS: One-time confirm (status: "pending" -> "confirmed")
    FS-->>F: Live onSnapshot logs signoff_confirmed
```

---

## Project Structure

```text
Brief_Ready/
├── api/                          # Vercel serverless functions (also mounted in Express dev)
│   ├── analyze.ts                # POST /api/analyze (Gemini JSON schema + local fallback)
│   ├── check-scope.ts            # POST /api/check-scope (Baseline v1+ creep detection)
│   ├── extract-media.ts          # POST /api/extract-media (Screenshot OCR + Audio transcription)
│   └── health.ts                 # GET  /api/health
├── docs/
│   └── images/                   # README visuals (banner, workflow, architecture, themes)
├── public/                       # Static assets & submission PDF
├── src/
│   ├── components/
│   │   ├── Header.tsx            # Brand bar, Saved Briefs, Theme Switcher, Google Auth menu
│   │   ├── IntakeView.tsx        # Initial paste/sample/screenshot/voice intake screen
│   │   ├── MetricsBar.tsx        # Title editor, Clarity Score, Baseline lock & Scope Receipt
│   │   ├── SourceAnchorPane.tsx  # Pinned verbatim message + highlight sync + Reply Loop
│   │   ├── ScopeAuditTab.tsx     # Requirements & vague-term flags with quote links
│   │   ├── BriefTab.tsx          # Editable brief, deliverables checklist & exclusions
│   │   ├── QuestionsTab.tsx      # P0/P1/P2 questions, WhatsApp/Email export & Share Q&A Link
│   │   ├── ChangeLogTab.tsx      # Creep checker, rate/cost estimator & pushback templates
│   │   ├── TimelineTab.tsx       # Searchable, filterable Client Message Timeline
│   │   ├── PublicQaView.tsx      # Zero-login client Q&A submission page (?qa=...)
│   │   ├── PublicSignoffView.tsx # Printable One-Page Scope Sign-Off Receipt (?signoff=...)
│   │   ├── ShareLinkModal.tsx    # Copyable link dialog with new-tab preview
│   │   ├── MediaIntakeButtons.tsx# Screenshot upload, audio upload & live mic recording
│   │   ├── StatusBadges.tsx      # Verdict, status & priority badge components
│   │   ├── ErrorBoundary.tsx     # Graceful React error recovery UI
│   │   └── Toast.tsx             # Non-blocking toast notifications
│   ├── lib/
│   │   ├── firebase.ts           # Firebase app, named Firestore DB, Google Auth & error helper
│   │   ├── firestoreRepo.ts      # Schema-clamped CRUD & real-time subscriptions
│   │   ├── quoteValidator.ts     # Client-side verbatim substring verifier
│   │   ├── vagueDetector.ts      # Deterministic subjective keyword detector
│   │   ├── clarityScore.ts       # Weighted clarity score & verdict calculator
│   │   ├── localParser.ts        # Deterministic fallback brief analyzer
│   │   ├── scopeCreepChecker.ts  # Deterministic fallback creep checker
│   │   ├── exclusionsGenerator.ts# Default "Not Included" exclusion builder
│   │   ├── exportFormatters.ts   # WhatsApp, Email, Markdown & currency formatters
│   │   ├── mediaHelpers.ts       # Image compression & base64 conversion
│   │   ├── samples.ts            # Built-in sample client messages
│   │   └── storage.ts            # localStorage persistence (briefs, theme, rates)
│   ├── types/
│   │   └── brief.ts              # Shared TypeScript interfaces
│   ├── App.tsx                   # Routing (?qa / ?signoff), Auth gate, cloud sync & workspace
│   ├── index.css                 # Tailwind v4 + 3-theme semantic tokens + @media print rules
│   └── main.tsx                  # Root mount wrapped in ErrorBoundary
├── server.ts                     # Local/full-stack Express server + Vite dev middleware
├── firebase-blueprint.json       # Strict JSON Schema IR for Firestore collections
├── firestore.rules               # Hardened Firestore security rules (ESLint verified)
├── eslint.config.mjs             # Flat ESLint config for security rules auditing
├── security_spec.md              # Data invariants & adversarial test matrix
├── vercel.json                   # Vercel build & SPA rewrite rules
├── vite.config.ts                # Vite 8 configuration
├── .env.example                  # Environment variable template
└── package.json
```

---

## API Endpoints

All AI calls run **exclusively server-side** so API keys are never exposed in the browser.

| Method | Endpoint | Purpose | Model / Engine |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/analyze` | Parse raw client message into strict tri-state JSON schema (`requirements`, `brief`, `questions`) | `gemini-3.5-flash-lite` (fallback: `localParser.ts`) |
| `POST` | `/api/extract-media` | OCR WhatsApp screenshots or transcribe uploaded/recorded voice notes | `gemini-3.5-flash-lite` (images) / `gemini-3.5-transcribe` (audio) |
| `POST` | `/api/check-scope` | Compare a new client request against a locked `ScopeBaseline` (`In-Scope` / `Ambiguous` / `Out-of-Scope`) | `gemini-3.5-flash-lite` (fallback: `scopeCreepChecker.ts`) |
| `GET` | `/api/health` | Runtime health check reporting key configuration presence (booleans only) | Express / Serverless |

---

## Firestore Data Model & Security

BriefReady uses a **named Firestore database** configured in `firebase-applet-config.json` (initialized explicitly via `getFirestore(app, firebaseConfig.firestoreDatabaseId)`).

| Collection Path | Owner / Access Pattern | Key Security Invariants |
| :--- | :--- | :--- |
| `/briefs/{briefId}` | Signed-in owner only | Scoped `ownerId == request.auth.uid`, strict field allowlist, bounded array/string sizes |
| `/briefs/{briefId}/timeline/{eventId}` | Signed-in parent owner only | Master Gate `get()` checks parent ownership; immutable audit entries |
| `/qaShares/{shareId}` | Owner creates/reads; public reads single unguessable token & submits once | Terminal lock `status: "open" -> "submitted"`; zero `list` access; no PII leakage |
| `/signoffs/{receiptId}` | Owner creates/reads; public reads single unguessable token & confirms once | Terminal lock `status: "pending" -> "confirmed"`; `clientSignedName >= 2` chars; server timestamp |

Security rules are audited with `@firebase/eslint-plugin-security-rules`:

```bash
npx eslint firestore.rules
```

---

## UI Themes

Switch live from the top bar — persisted automatically in `localStorage`, with WCAG-conscious semantic CSS custom properties across all screens and modals:

<p align="center">
  <img src="./docs/images/themes.jpg" alt="BriefReady 3 UI themes: Executive Slate, Editorial Paper, and Dark Focus" width="100%" />
</p>

- **Executive Slate** *(default)* — Deep slate header (`#0f172a`), crisp white surfaces, indigo accents (`#3730a3`).
- **Editorial Paper** — Warm stone paper (`#fafaf9`), serif display headings, studio charcoal accents (`#18181b`).
- **Dark Focus** — Deep navy canvas (`#0b1120`), slate cards (`#1e293b`), teal accents (`#14b8a6`).

---

## Quick Start (Run Locally)

### Prerequisites
- **Node.js 18+** (Node 20 or 22 recommended)
- **npm** (comes with Node.js)
- Optional: a **Gemini API key** from [Google AI Studio](https://aistudio.google.com/) (app still works via deterministic local fallback without one)

### 1. Clone the repository
```bash
git clone https://github.com/kumarjesh/Brief_Ready.git
cd Brief_Ready
```

### 2. Install dependencies
```bash
npm install
```

### 3. Configure environment variables
Copy `.env.example` to `.env` and add your Gemini API key:
```bash
cp .env.example .env
```

Edit `.env`:
```env
GEMINI_API_KEY="your-gemini-api-key-here"
APP_URL="http://localhost:3000"
```

> **Note:** Never commit `.env` — it is ignored by `.gitignore`. All Gemini API calls run server-side through `server.ts` (locally) or `/api/*.ts` (on Vercel).

### 4. Start the development server
```bash
npm run dev
```

Open **[http://localhost:3000](http://localhost:3000)** in your browser.
- **Guest Mode works immediately** with zero sign-in (saved in browser `localStorage`).
- **Cloud Sync & Shareable Links** require signing in with Google using the Firebase project configured in `firebase-applet-config.json`.

### 5. Optional: Use your own Firebase project
If you fork this repo for your own deployment:
1. Create a Firebase project with **Google Sign-In** enabled under **Authentication**.
2. Create a **Cloud Firestore** database.
3. Replace `firebase-applet-config.json` with your project's web config (including `firestoreDatabaseId` if using a named database).
4. Add `localhost` and your deployed domain under **Authentication → Settings → Authorized domains**.
5. Deploy `firestore.rules` to your Firebase project.

---

## Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Express + Vite dev server on port `3000` (`tsx server.ts`) |
| `npm run build` | Build production frontend bundle to `dist/` |
| `npm run start` | Start production Express server (`node server.ts`) |
| `npm run preview` | Preview the built `dist/` bundle locally |
| `npm run lint` | Run TypeScript type check (`tsc --noEmit`) |
| `npx eslint firestore.rules` | Audit Firestore security rules against best-practice policies |

---

## Deploying to Vercel

1. Push this repository to GitHub and import it into [Vercel](https://vercel.com/).
2. Vercel auto-detects `vercel.json` (`buildCommand: npm run build`, `outputDirectory: dist`, SPA rewrite excluding `/api/*`).
3. Under **Project Settings → Environment Variables**, add:
   - `GEMINI_API_KEY` — your Gemini API key
4. Under **Firebase Console → Authentication → Settings → Authorized domains**, add your Vercel domain (e.g., `your-app.vercel.app`) so Google Sign-In works in production.

---

## Security & Responsible Design

- **No client-side API keys** — All Gemini requests are proxied server-side.
- **No silent AI fabrication** — Client-side quote validation downgrades unverifiable claims before rendering.
- **Human-in-the-loop** — BriefReady never auto-sends messages to clients; users review and edit every brief, exclusion, and question first.
- **Hardened Firestore Rules** — Strict schema blueprints, bounded list queries, and single-shot terminal updates on public share links. *(Always review `firestore.rules` for your specific policies before broad public launch.)*

---

<div align="center">

Built by **Rajesh Kumar P** · Team **SoloAgent** · *We Code Coders Hackathon*

</div>
