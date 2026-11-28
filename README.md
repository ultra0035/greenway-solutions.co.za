# Greenway Solutions BOS

**Greenway Solutions** — *"Bringing ideas to life"*

Solo-founder **Business Operating System (BOS)** featuring:
- **Lead Sorter Agent**: 100+ TikTok & Facebook business profile screenshot batch extraction, deduplication, lead heat scoring, Save Date tracking & Read-Only Listener activation.
- **Read-Only Listener Inbox & 3-Reply Copilot**: Unified WhatsApp Business API + Hostking Email timeline with 3 copy-ready manual phone templates and in-app pipeline automation.
- **9-Stage Outreach Pipeline**: `1st Outreach` → `2nd Outreach` → `3rd Outreach` → `Call` → `Interested` → `Offer` → `Booked Meeting` → `Won` → `Lost / Ghosted` + 1-click Won-to-Client conversion.
- **Meeting Calendar**: Month, Week & Agenda views synced to `Booked Meeting`.
- **Full Agency PM Suite**: Current & Old Projects, Kanban Task Boards, Live Time Tracker, File Attachments, and standalone Client-Facing Status Portals (`/portal/<projectId>`).
- **ZAR Non-VAT Invoice Maker & Analytics**: Pure ZAR (`R`), zero tax (under R1,000,000 SA VAT threshold), SA EFT banking block, print-to-PDF invoices, Monthly Retainers, and R1M VAT Threshold Monitor.

## Deploy on Vercel (Zero Config)
1. Push this repository to GitHub (`ultra0035/greenway-solutions.co.za`).
2. In [Vercel](https://vercel.com/new), click **Import Project** → select `greenway-solutions.co.za`.
3. Leave Framework Preset as **Other** (configured automatically by `vercel.json`) and click **Deploy**.
4. In **Phase 2**, add your live credentials under **Vercel → Project Settings → Environment Variables**:
   - `WHATSAPP_VERIFY_TOKEN` (for `/api/webhooks/whatsapp`)
   - `HOSTKING_IMAP_HOST`, `HOSTKING_IMAP_PORT`, `HOSTKING_IMAP_USER`, `HOSTKING_IMAP_PASS`
   - `GEMINI_API_KEY` or `OPENAI_API_KEY`
   - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`

## Run Locally
Requires Node.js 20+ (zero `npm install` needed):
```bash
node server.mjs
```
Run automated tests:
```bash
npm test
```
