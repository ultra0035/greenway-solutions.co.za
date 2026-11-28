Implementation Plan
Artifact updated by agent
Greenway Solutions BOS — Implementation Plan

Brand Identity: Greenway Solutions — "Bringing ideas to life" Product: BOS (Business Operating System) — Solo-Founder Internal Command Center

Goal Description

Design and build Phase 1 of Greenway Solutions BOS: a production-structured Next.js (App Router, React, TypeScript, Tailwind CSS) internal dashboard tailored for a solo founder, backed by durable local persistence (localStorage + JSON backup/restore + seeded realistic South African dataset) and pre-wired Phase 2 API route stubs so live credentials (Meta WhatsApp Business Cloud API, Hostking IMAP Email, Vision AI, Google Calendar) drop in without rewriting the UI.

Core Capabilities Locked During Discovery
Area	Locked Specification
Architecture & Phases	Phase 1: Full interactive Next.js + TypeScript + Tailwind app with local persistence & realistic live event simulators. Phase 2 Ready: Pre-scaffolded /api/* stubs for Meta WhatsApp webhooks, Hostking IMAP listener, Vision AI batch processor, and Google Calendar sync.
Brand & Aesthetic	Botanical Executive Dark (with Light Mode toggle) — obsidian/slate surfaces, refined emerald & sage Greenway accents, crisp Plus Jakarta Sans + JetBrains Mono typography, hairline borders, high-signal studio cockpit density. Sharp internal Greenway Solutions copywriting throughout.
Access Model	Solo founder workspace — zero login friction, zero multi-user/assignee clutter.
Lead Sorter Agent	Creative hybrid batch uploader supporting 100+ TikTok & Facebook business profile screenshots (+ Phase 2 URL/scraper tab). Extracts Name, Company, Industry, Phone, Email, Website, Likes, Followers, Platform, Bio / Signals, Save Date, plus AI Lead Heat Score & Opportunity Flags (e.g., "High followers, no website"). Auto-deduplicates against Contacts, offers side-by-side screenshot inspection + inline edit, and 1-click "Approve & Save to Contacts" (activating Listener Watch).
Read-Only Listener Inbox & 3-Reply Copilot	Read-only listener architecture: BOS never sends automated bulk outbound messages. Once a contact is saved from Lead Sorter, BOS begins listening to inbound & outbound WhatsApp Business API + Hostking Email events. For every contact, BOS prepares 3 copy-ready tailored reply/outreach templates (Direct, Value Hook, Soft Follow-Up) with 1-click Copy & wa.me / mailto: handoff to send manually from phone. Detecting outbound/inbound events triggers in-app pipeline automation.
9-Stage Outreach Pipeline	Exact stages: 1st Outreach → 2nd Outreach → 3rd Outreach → Call → Interested → Offer → Booked Meeting → Won → Lost / Ghosted. Drag-and-drop Kanban + List view. Moving to Won triggers 1-click conversion into Client + Active Project / Monthly Retainer.
Meeting Calendar	Built-in Month / Week / Agenda calendar linked directly to leads & clients. Booking a meeting for a lead auto-moves them to Booked Meeting. Prepared for Phase 2 Google Calendar two-way sync.
Analytics Command Center	Full 9-stage funnel conversion & drop-off analytics, WhatsApp vs. Hostking Email response rates, TikTok vs. Facebook lead source performance, and ZAR Income Analytics (Collected, Pending, Overdue, Retainer MRR, and a R1,000,000 SA VAT Threshold Tracker).
Full Agency PM Suite	Clients, Current Projects, Old / Archived Projects, Monthly Retainers (billing cycle & 1-click invoice generation). Each project includes a Kanban Task Board, Live Time Tracker, File Attachments Hub, and a shareable Greenway-branded Client-Facing Status Portal (/portal/[projectId]).
Invoice Maker & Payments	ZAR (R) only, No Tax / Non-VAT Vendor (under R1,000,000 SA turnover threshold). Greenway-branded invoice builder with South African EFT banking details, project/retainer line-item auto-fill, print-ready A4 PDF export, and payment status tracking (Draft, Sent, Paid, Overdue) synced to Income Analytics.
User Review Required

IMPORTANT

Read-Only WhatsApp & Hostking Email Listener Behavior (Phase 1 vs. Phase 2) In Phase 1, because no live Meta Cloud API tokens or Hostking IMAP credentials are connected yet, the Unified Listener Inbox includes a dedicated Live Listener Event Simulator drawer so you can trigger realistic "Outbound Sent on Phone (WhatsApp / Email)" and "Inbound Lead Replied" events and immediately watch the 9-stage pipeline automation, unread alerts, and 3-Reply AI Copilot update in real time. In Phase 2, those exact same reducer actions are triggered by incoming webhooks at /api/webhooks/whatsapp and IMAP polling at /api/sync/email.

NOTE

Workspace Location & Scaffolding The app will be scaffolded cleanly inside /home/antigravity/greenway-bos (Next.js 15 App Router, TypeScript, Tailwind CSS v4, Lucide icons, Recharts for analytics). In Phase 1, uploaded screenshot thumbnails and project file attachments are stored safely in browser memory / IndexedDB-backed local storage (with graceful quota protection for 100-image batches so localStorage never overflows).

Architecture & Data Flow
End-to-End Founder Operating Loop
Read-Only Listener & In-App Automation Sequence
Core Entity Relationship Model
Brand & Visual Design System

To fulfill the Botanical Executive Dark (with Light Mode toggle) aesthetic for Greenway Solutions — "Bringing ideas to life":

Typography:
UI & Headings: Plus Jakarta Sans (tight tracking -0.02em on display headings, crisp hierarchy)
Financial Figures (ZAR), Timers, Pipeline Counts & Telemetry: JetBrains Mono (tabular-nums)
Color Palette (HSL Design Tokens in globals.css):
Dark Mode (Default):
Canvas: #0A0D0C (deep obsidian with subtle botanical undertone)
Elevated Surface: #111614 / #161D1A
Hairline Borders: rgba(255, 255, 255, 0.08)
Primary Brand Accent: Greenway Emerald #10B981 (hover #059669)
Secondary Botanical Highlight: Soft Sage #6EE7B7
Semantic Status: Warm Amber #F59E0B (Pending / Warm Lead), Coral Red #EF4444 (Overdue / Lost), Sky Teal #38BDF8 (Booked / Info)
Light Mode (Toggleable):
Canvas: #F6F7F5 (warm stone alabaster)
Elevated Surface: #FFFFFF
Deep Forest Ink: #0F1F18
Primary Brand Accent: Deep Greenway Emerald #059669
Brand Mark: Custom minimal geometric SVG emblem for Greenway Solutions (clean ascending botanical leaf/pathway monogram) displayed in the sidebar, Client Status Portal header, and printable ZAR PDF invoices.
Proposed Changes

All application files will be created inside /home/antigravity/greenway-bos/.

1. Project Foundation, Design System & Data Layer
[NEW] greenway-bos/package.json & Next.js Config
Initialize Next.js (App Router, TypeScript, Tailwind CSS) with lucide-react and recharts (for funnel, outreach, and ZAR revenue charts).
[NEW] greenway-bos/src/app/globals.css & src/app/layout.tsx
Define CSS variables for Dark & Light Botanical Executive themes, font loading (Plus Jakarta Sans & JetBrains Mono), subtle surface elevation utilities, and @media print rules so the Invoice Maker exports crisp A4 PDFs with zero sidebar/chrome leakage.
[NEW] greenway-bos/src/types/bos.ts

Core strongly-typed domain schemas:

ts
export type PipelineStage =
  | '1st Outreach'
  | '2nd Outreach'
  | '3rd Outreach'
  | 'Call'
  | 'Interested'
  | 'Offer'
  | 'Booked Meeting'
  | 'Won'
  | 'Lost / Ghosted';
export interface Contact {
  id: string;
  name: string;
  company: string;
  industry: string;
  phone: string;
  email: string;
  website: string;
  platform: 'TikTok' | 'Facebook' | 'Manual';
  handle?: string;
  likes: number;
  followers: number;
  extractedInfo: string;
  opportunityFlags: string[]; // e.g., ["No Website", "High Engagement"]
  heatScore: 'Hot' | 'Warm' | 'Cold';
  saveDate: string; // ISO date tracked when saved to contacts
  listeningEnabled: boolean; // Auto-enabled on Lead Sorter approval
  listeningChannels: { whatsapp: boolean; email: boolean };
  stage: PipelineStage;
  dealValueZar: number;
  outboundCount: number;
  lastContactedAt?: string;
  lastReplyAt?: string;
  unreadCount: number;
  sourceScreenshotName?: string;
  notes: string;
}
export interface MessageEvent {
  id: string;
  contactId: string;
  channel: 'whatsapp' | 'email';
  direction: 'outbound' | 'inbound';
  body: string;
  subject?: string;
  timestamp: string;
  detectedByListener: boolean;
  automationNote?: string; // e.g., "Auto-moved to 1st Outreach"
}
export interface Project {
  id: string;
  clientId: string;
  name: string;
  status: 'Current' | 'Old';
  summary: string;
  startDate: string;
  targetEndDate?: string;
  budgetZar: number;
  portalEnabled: boolean;
  portalMessage: string;
  tasks: ProjectTask[];
  timeEntries: TimeEntry[];
  attachments: FileAttachment[];
}
export interface Retainer {
  id: string;
  clientId: string;
  title: string;
  monthlyFeeZar: number;
  billingDay: number; // 1-28
  status: 'Active' | 'Paused' | 'Ended';
  startDate: string;
  lastInvoicedMonth?: string;
}
export interface Invoice {
  id: string;
  invoiceNumber: string; // e.g. GW-2026-001
  clientId: string;
  projectId?: string;
  retainerId?: string;
  issueDate: string;
  dueDate: string;
  status: 'Draft' | 'Sent' | 'Paid' | 'Overdue';
  paidDate?: string;
  items: { id: string; description: string; quantity: number; unitPriceZar: number }[];
  notes: string;
  // Strictly ZAR, No Tax (under R1,000,000 SA VAT threshold)
}
[NEW] greenway-bos/src/lib/seedData.ts & src/lib/store.tsx
Rich, cohesive South African demo dataset (Cape Town / Johannesburg / Durban businesses across e-commerce, aesthetics, fitness, hospitality, logistics, solar) populating:
14 contacts distributed realistically across all 9 pipeline stages
Active WhatsApp + Hostking Email listener threads
6 upcoming & past meetings
4 clients (with Current Projects, Old/Archived Projects, Monthly Retainers, Kanban tasks, time logs, file attachments)
7 ZAR non-VAT invoices (Paid, Sent, Overdue, Draft) summing cleanly in Income Analytics
React Context + localStorage persistence with automatic hydration, undo-safe mutations, in-app automation hooks, and a separate IndexedDB helper (src/lib/mediaStore.ts) for storing screenshot previews & project file attachments without blowing localStorage limits.
[NEW] greenway-bos/src/lib/replyGenerator.ts & src/lib/leadExtractor.ts
3-Reply AI Copilot Engine: Dynamically generates 3 context-aware copy-ready messages (1. Short & Direct, 2. Value / Insight Hook, 3. Soft Follow-Up / CTA) personalized using each contact's name, company, industry, followers, website gap, current stage, and latest inbound message.
Lead Sorter Extractor: Processes batches of 1 to 100+ uploaded screenshots (reading real filenames + image previews + platform heuristics + realistic structured extraction queue with progress bar, deduplication check against existing contacts, lead heat scoring, and opportunity detection), plus a 1-click "Load 12 Sample TikTok/FB Screenshots" demo generator so the founder can test batch sorting immediately.
2. Persistent Navigation Shell & Brand Experience
[NEW] greenway-bos/src/components/AppShell.tsx
Collapsible sleek left navigation sidebar with Greenway Solutions SVG mark, tagline ("Bringing ideas to life"), live unread listener badge, and grouped navigation:
Command: Overview (/)
Growth Engine: Lead Sorter Agent (/lead-sorter), Contacts (/contacts), Listener Inbox (/inbox), Sales Pipeline (/pipeline), Calendar (/calendar)
Delivery & Finance: Clients & Projects (/clients), Retainers & Invoices (/finance), Analytics (/analytics)
System: Integrations & Settings (/settings)
Top command header with Dark/Light mode toggle, live "Listener: Active (Read-Only)" indicator pill, and quick-add modal triggers.
3. Growth Engine Modules
[NEW] greenway-bos/src/app/page.tsx — Founder Command Overview
High-signal executive KPI row: Pipeline Value (R), Monthly Retainers MRR (R), YTD Collected Revenue (R) with R1,000,000 VAT threshold progress bar, and Active Listener Threads.
Today's Action Queue: Contacts waiting on a reply (with 1-click jump to 3-Reply Copilot), follow-ups due, and today's calendar calls.
Live Listener Activity Feed: Chronological log of auto-detected WhatsApp/Email events and automated pipeline transitions.
Mini 9-Stage Funnel Bar & Quick Launchers (Drop Screenshots, New Invoice, Book Meeting).
[NEW] greenway-bos/src/app/lead-sorter/page.tsx — Lead Sorter Agent
Tab 1 — Screenshot Batch Dropzone (Up to 100+ files): Drag-and-drop real TikTok/Facebook business profile screenshots (or click "Simulate 100-Screenshot Batch" / "Load 12 Sample Profiles"). Displays smooth batch extraction progress bar (Extracting 42 / 100...).
Tab 2 — URL / Profile Scraper Intake (Phase 2 Hook): Paste TikTok/Facebook business profile URLs to queue into the same extraction table.
Staged Review Workspace:
Summary pills: Total Extracted, Clean & Ready, Duplicates Flagged, Hot Leads.
Interactive data grid with all required fields: Name, Company, Industry, Phone, Email, Website, Likes, Followers, Platform, Important Extracted Info, Heat Score, Duplicate Badge.
Click any row to open the Side-by-Side Screenshot Inspector drawer (original uploaded image on the left, editable structured fields on the right).
Bulk actions: "Approve & Save Clean Leads to Contacts" with checkbox "Auto-enable WhatsApp/Email Listener & Place in 1st Outreach Queue", automatically stamping saveDate.
[NEW] greenway-bos/src/app/contacts/page.tsx — Contacts Master Directory
Full CRM directory with search, filter by Platform (TikTok / Facebook), Stage, Industry, Heat Score, and Save Date sorting.
Displays exact Save Date, Followers / Likes, Website, Phone, Email, Listener Watch toggle, and quick buttons (Open in Inbox, Book Meeting, Add Manual Contact, Export CSV).
[NEW] greenway-bos/src/app/inbox/page.tsx — Read-Only Listener Inbox + 3-Reply Copilot
Left Column: Watched contacts list filtered by All Watched, Unread Replies, WhatsApp, Hostking Email, with unread counts and stage pills.
Center Column: Unified read-only conversation timeline merging WhatsApp & Hostking Email messages with clear OUTBOUND (Detected) vs INBOUND badges and inline automation chips (e.g., "⚡ Listener detected Outbound #2 → Moved to 2nd Outreach").
Prominent READ-ONLY LISTENER banner explaining no messages are sent automatically from BOS.
Collapsible Phase 1 Live Listener Simulator Bar: Simulate "Phone Sent WhatsApp", "Phone Sent Hostking Email", or "Lead Replied" with custom or realistic text to test the full automation loop instantly.
Right Column — 3-Reply AI Copilot & Lead Dossier:
Displays 3 freshly tailored message cards (1. Direct, 2. Value Hook, 3. Soft Follow-Up) with Regenerate, Copy to Clipboard (with instant confirmation toast), and direct phone handoff buttons (Open WhatsApp wa.me/<number>?text=... and Open Email mailto:<email>).
Quick Stage Switcher & quick "Book Meeting" button right beside the conversation.
[NEW] greenway-bos/src/app/pipeline/page.tsx — 9-Stage Outreach & Sales Pipeline
Toggle between Kanban Board (horizontal scroll with native drag-and-drop across all 9 exact stages) and Compact Table View:
1st Outreach
2nd Outreach
3rd Outreach
Call
Interested
Offer
Booked Meeting
Won
Lost / Ghosted
Each lead card shows Company, Contact Name, Industry, Deal Value (R), Platform/Followers, Outbound count badge, Days since last touch, and Listener active indicator.
Dropping or moving a lead into Won opens the Convert to Client Modal (create Client profile, optional Current Project, optional Monthly Retainer, and initial ZAR Invoice in one seamless flow).
[NEW] greenway-bos/src/app/calendar/page.tsx — Meeting Calendar
Interactive Month, Week, and Agenda views.
Schedule Meeting Modal: Pick any Contact/Client, Date, Time, Duration, Channel (Google Meet / Zoom / WhatsApp Call / Phone), Meeting Link, and Agenda Notes. Saving a meeting for a pipeline lead automatically advances them to Booked Meeting.
Meeting Detail Drawer: Mark outcome (Completed, No-Show, Rescheduled), capture call notes, and 1-click promote to Offer or Won.
4. Delivery, Client Handling & Finance Modules
[NEW] greenway-bos/src/app/clients/page.tsx & src/app/clients/[projectId]/page.tsx — Full Agency PM Suite
Clients & Projects Hub (/clients):
Tabs for Current Projects, Old / Archived Projects, All Clients, and Monthly Retainers overview.
Project cards show completion %, total tracked hours, budget (R), active retainer badge, and quick link to Open PM Workspace or Preview Client Portal.
Archive button cleanly transitions a project from Current Projects to Old Projects (and vice versa).
Per-Project Full PM Workspace (/clients/[projectId]):
Kanban Task Board: Columns Backlog, In Progress, Review, Done with drag-and-drop, priority pills, due dates, and client-visibility toggle.
Live Time Tracker: Running stopwatch (00:00:00) tied to a selected task + manual time entry form + total hours & effective hourly rate (R/hr) readout.
File Attachments Hub: Upload deliverables/briefs (persisted locally), tag as "Shared with Client" or "Internal Only", preview/download files.
Client Portal Controls: Toggle public portal preview on/off, edit client welcome update note, and copy/open /portal/[projectId].
[NEW] greenway-bos/src/app/portal/[projectId]/page.tsx — Client-Facing Status Portal
Clean, standalone Greenway Solutions branded page (no internal BOS sidebar, zero CRM/pipeline data exposed).
Shows project progress ring/bar, live milestone & task status checklist (only client-visible tasks), downloadable shared deliverables, upcoming meetings, and linked invoice payment status in ZAR.
[NEW] greenway-bos/src/app/finance/page.tsx — Monthly Retainers, Payments & ZAR Invoice Maker
Monthly Retainers Tab: Track all recurring retainers (R/month), billing day of month, status (Active/Paused/Ended), total MRR, and a 1-click "Generate This Month's Invoice" button.
Invoices & Payments Tab: List of all invoices (Draft, Sent, Paid, Overdue) with 1-click "Mark Paid" (immediately updates Income Analytics & R1M VAT threshold meter).
Branded ZAR Invoice Maker (Split Editor + Live A4 Preview):
Strictly ZAR (R) with Zero Tax / Non-VAT Vendor layout (no VAT line clutter; optional subtle footer note "Non-VAT Registered Vendor").
Auto-populates client details, project or retainer line items, custom Greenway Solutions EFT banking block (Bank, Account Name, Account Number, Branch Code, Reference), and GW-YYYY-XXX sequential numbering.
Download / Print PDF button invoking clean @media print styling.
[NEW] greenway-bos/src/app/analytics/page.tsx — Analytics Command Center
Sales Funnel Chart: Recharts visual funnel & conversion table across all 9 stages (1st Outreach → Won + Lost / Ghosted rate).
Outreach & Channel Telemetry: Outbound vs. Inbound response rates comparing WhatsApp Business vs. Hostking Email; Lead Sorter intake & win rate comparing TikTok vs. Facebook.
Income & Retainer Analytics (ZAR):
Monthly Revenue bar/area chart (One-Off Projects vs. Monthly Retainers).
Collected vs. Outstanding vs. Overdue breakdown.
SA R1,000,000 VAT Threshold Monitor: Clean visual gauge showing trailing 12-month collected revenue against R1,000,000 so you know well ahead of time as you scale.
[NEW] greenway-bos/src/app/settings/page.tsx — Branding, Data & Phase 2 Integrations Hub
Greenway Solutions Company & SA EFT Banking Details editor (live-updates all invoices & client portals).
Appearance toggle (Botanical Executive Dark / Light).
Data Management: Export full BOS JSON backup, Import JSON backup, Reset Demo Data.
Phase 2 Integration Readiness Panel (storing config stubs & displaying exact webhook endpoints):
Meta WhatsApp Business Cloud API (Read-Only Webhook URL /api/webhooks/whatsapp, Verify Token, Phone Number ID)
Hostking Email IMAP Read-Only Listener (/api/sync/email, Hostking IMAP server, port, email)
Vision AI Lead Sorter (/api/agent/sort-leads, Gemini / OpenAI key slot)
Google Calendar Sync (/api/calendar/sync)
5. Pre-Wired Phase 2 API Route Stubs
[NEW] greenway-bos/src/app/api/webhooks/whatsapp/route.ts
Implements Meta Cloud API GET webhook verification (hub.mode, hub.verify_token, hub.challenge) and POST read-only message payload parser ready for Phase 2 deployment.
[NEW] greenway-bos/src/app/api/sync/email/route.ts
Structured route stub documenting Hostking IMAP read-only polling contract & normalized MessageEvent output.
[NEW] greenway-bos/src/app/api/agent/sort-leads/route.ts
Structured route stub accepting multipart screenshots and returning normalized ExtractedLead[] JSON (ready to drop in Gemini Vision / OpenAI Vision in Phase 2).
[NEW] greenway-bos/src/app/api/calendar/sync/route.ts
Structured route stub for Phase 2 Google Calendar two-way event sync.
Verification Plan
Automated Verification

Once built inside /home/antigravity/greenway-bos:

TypeScript Typecheck:
bash
npx tsc --noEmit
Production Build Verification (validates all App Router pages, dynamic routes /clients/[projectId] and /portal/[projectId], and /api/* stubs):
bash
npm run build
API Route Smoke Checks (against running dev server):
bash
curl -s "http://localhost:3000/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=greenway-bos-verify&hub.challenge=12345"
curl -s http://localhost:3000/api/sync/email
Manual End-to-End Verification Checklist
Lead Sorter Agent: Upload multiple image files (and run the 100-screenshot simulation), verify extraction progress, duplicate detection, side-by-side screenshot editor, and 1-click "Approve & Save to Contacts" updating Contacts with today's Save Date and Listening ON.
Read-Only Listener & Automation: Open a saved contact in Listener Inbox, copy one of the 3 AI-prepared replies, trigger "Simulate Outbound Sent on Phone (WhatsApp)", and confirm the message logs on the timeline and automatically moves the lead to 1st Outreach (and 2nd/3rd Outreach on subsequent sends, plus unread alert on inbound reply).
9-Stage Pipeline & Won Conversion: Drag a lead across stages, move to Won, complete the Convert to Client modal, and verify the new Client + Current Project + Retainer appear immediately.
Calendar Sync: Schedule a meeting for a lead in Offer stage and verify the lead automatically moves to Booked Meeting and appears on Month/Week/Agenda views.
Full PM Suite & Client Portal: Drag project Kanban tasks, start/stop the live timer, attach a file, and open /portal/[projectId] to confirm only client-facing data renders cleanly.
ZAR Non-VAT Invoice Maker & Analytics: Create an invoice from a monthly retainer, confirm zero tax/VAT lines and ZAR R formatting, preview printable PDF layout, mark as Paid, and verify Income Analytics and the R1,000,000 VAT tracker update immediately.
Theme & Persistence: Toggle Dark/Light mode and reload the browser to confirm all changes persist locally.