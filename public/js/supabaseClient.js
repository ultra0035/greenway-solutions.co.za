// Zero-Dependency Supabase REST Client (PostgREST over fetch)
// Syncs Greenway Solutions BOS to BOTH:
//   1. `bos_workspace_snapshot` (instant full-state restore)
//   2. Every normalized PostgreSQL table (`contacts`, `clients`, `projects`, `outreach_messages`,
//      `meetings`, `project_payment_stages`, `project_tasks`, `project_time_entries`,
//      `project_attachments`, `invoices`, `invoice_items`, `quotes`, `quote_items`, `company_settings`)
// Surfaces exact HTTP/Supabase error messages so saves NEVER fail silently.

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_PLATFORMS = new Set(['TikTok', 'Facebook', 'Manual']);
const VALID_HEAT = new Set(['Hot', 'Warm', 'Cold']);
const VALID_STAGES = new Set([
  '1st Outreach',
  '2nd Outreach',
  '3rd Outreach',
  'Call',
  'Interested',
  'Offer',
  'Booked Meeting',
  'Won',
  'Lost / Ghosted',
]);
const VALID_MEETING_STATUS = new Set(['Scheduled', 'Completed', 'Rescheduled', 'No-Show']);
const VALID_TASK_COLS = new Set(['Backlog', 'In Progress', 'Review', 'Done']);
const VALID_PRIORITIES = new Set(['High', 'Medium', 'Low']);
const VALID_STAGE_STATUS = new Set(['Pending', 'Invoiced', 'Paid']);
const VALID_INV_STATUS = new Set(['Draft', 'Sent', 'Paid', 'Overdue']);
const VALID_QUOTE_STATUS = new Set(['Draft', 'Sent', 'Accepted', 'Declined', 'Expired']);
const VALID_QUOTE_BILLING = new Set(['once_off', 'monthly_retainer', 'hybrid']);

function cleanUrl(url) {
  return String(url || '').trim().replace(/\/+$/, '');
}

function buildAuthHeaders(clientKey, extra = {}) {
  const key = String(clientKey || '').trim();
  const headers = { apikey: key, ...extra };
  // Legacy anon keys are JWTs (eyJ...); new sb_publishable_ keys authenticate via apikey header only
  if (key.startsWith('eyJ')) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

function buildHeaders(anonKey) {
  return buildAuthHeaders(anonKey, {
    'Content-Type': 'application/json',
    Prefer: 'resolution=merge-duplicates,return=minimal',
  });
}

function todayFallback() {
  return new Date().toISOString().slice(0, 10);
}

function cleanDate(val, fallback = null) {
  const s = String(val || '').trim();
  if (!s) return fallback;
  const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (m) return m[1];
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  return fallback;
}

function cleanTimestamp(val, fallback = null) {
  const s = String(val || '').trim();
  if (!s) return fallback;
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) return d.toISOString();
  return fallback;
}

/**
 * Deterministically converts any app string ID (e.g. `ct_1732...`, `proj_...`) into a valid
 * RFC-4122 UUID so PostgreSQL `uuid` primary/foreign keys always accept it consistently.
 */
export function toStableUuid(rawId, namespace = 'bos') {
  const s = String(rawId || '').trim();
  if (UUID_RE.test(s)) return s.toLowerCase();
  const input = `${namespace}:${s || 'empty'}`;
  // 4 independent 32-bit FNV-1a-style hashes -> 128 bits (32 hex chars)
  const seeds = [0x811c9dc5, 0x9e3779b9, 0x243f6a88, 0xb7e15162];
  const hexParts = seeds.map((seed, idx) => {
    let h = seed >>> 0;
    for (let i = 0; i < input.length; i++) {
      h ^= input.charCodeAt(i) + idx * 31;
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    h ^= h >>> 16;
    h = Math.imul(h, 0x85ebca6b) >>> 0;
    h ^= h >>> 13;
    return (h >>> 0).toString(16).padStart(8, '0');
  });
  const raw = hexParts.join('');
  // Format as RFC-4122 version 5 / variant 8 UUID
  const p1 = raw.slice(0, 8);
  const p2 = raw.slice(8, 12);
  const p3 = '5' + raw.slice(13, 16);
  const vByte = ((parseInt(raw.slice(16, 18), 16) & 0x3f) | 0x80).toString(16).padStart(2, '0');
  const p4 = vByte + raw.slice(18, 20);
  const p5 = raw.slice(20, 32);
  return `${p1}-${p2}-${p3}-${p4}-${p5}`;
}

async function parseSupabaseError(res) {
  let detail = '';
  try {
    const txt = await res.text();
    try {
      const json = JSON.parse(txt);
      detail = json.message || json.hint || json.error || json.details || txt;
    } catch {
      detail = txt;
    }
  } catch {
    detail = res.statusText || 'Unknown error';
  }
  const clean = String(detail || '').trim().slice(0, 220);

  if (res.status === 401) {
    return `HTTP 401 Unauthorized — Check your Supabase Client Key (use the anon/publishable key from Project Settings → API). ${clean}`;
  }
  if (res.status === 402) {
    return `HTTP 402 Quota / Billing Limit — Your Supabase project is over quota or paused. Check Supabase Billing. ${clean}`;
  }
  if (res.status === 403) {
    return `HTTP 403 Forbidden (RLS) — Re-run the RLS policy section at the bottom of supabase/schema.sql. ${clean}`;
  }
  if (res.status === 404) {
    return `HTTP 404 Table Not Found — Run supabase/schema.sql in Supabase SQL Editor. ${clean}`;
  }
  return `HTTP ${res.status}: ${clean || res.statusText}`;
}

async function upsertTable(base, anonKey, table, rows, onConflict = 'id') {
  if (!rows || rows.length === 0) return { ok: true, count: 0 };
  const res = await fetch(`${base}/rest/v1/${table}?on_conflict=${encodeURIComponent(onConflict)}`, {
    method: 'POST',
    headers: buildHeaders(anonKey),
    body: JSON.stringify(rows),
  });
  if (!res.ok) {
    const err = await parseSupabaseError(res);
    const missingTable = res.status === 404 || /PGRST205|does not exist|Could not find the table/i.test(err);
    return { ok: false, count: 0, error: err, missingTable };
  }
  return { ok: true, count: rows.length };
}

export async function testSupabaseConnection(url, anonKey) {
  const base = cleanUrl(url);
  if (!base || !anonKey) {
    return { ok: false, message: 'Enter both your Supabase Project URL and Client Key.' };
  }
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(base) && !base.startsWith('http')) {
    return { ok: false, message: 'Project URL should look like https://your-project-id.supabase.co' };
  }
  try {
    const [snapRes, contactsRes] = await Promise.all([
      fetch(`${base}/rest/v1/bos_workspace_snapshot?select=id,updated_at&limit=1`, {
        method: 'GET',
        headers: buildAuthHeaders(anonKey),
      }),
      fetch(`${base}/rest/v1/contacts?select=id&limit=1`, {
        method: 'GET',
        headers: buildAuthHeaders(anonKey),
      }),
    ]);

    if (!snapRes.ok) {
      const msg = await parseSupabaseError(snapRes);
      return { ok: false, message: msg };
    }
    if (!contactsRes.ok) {
      const msg = await parseSupabaseError(contactsRes);
      return { ok: false, message: `Snapshot reachable, but contacts table failed: ${msg}` };
    }
    return { ok: true, message: 'Connected to Supabase production database (all tables reachable)!' };
  } catch (err) {
    return { ok: false, message: `Network error: ${err.message}` };
  }
}

export async function loadWorkspaceFromSupabase(url, anonKey) {
  const base = cleanUrl(url);
  if (!base || !anonKey) return { ok: false, state: null, error: 'Missing Supabase URL or Client Key.' };
  try {
    const res = await fetch(`${base}/rest/v1/bos_workspace_snapshot?id=eq.founder-main&select=state,updated_at`, {
      method: 'GET',
      headers: buildAuthHeaders(anonKey),
    });
    if (!res.ok) {
      return { ok: false, state: null, error: await parseSupabaseError(res) };
    }
    const rows = await res.json();
    if (Array.isArray(rows) && rows[0]?.state && Array.isArray(rows[0].state.contacts)) {
      return { ok: true, state: rows[0].state, updatedAt: rows[0].updated_at || null, error: '' };
    }
    return { ok: true, state: null, updatedAt: null, error: '' };
  } catch (err) {
    return { ok: false, state: null, error: `Network error: ${err.message}` };
  }
}

/**
 * Builds normalized PostgreSQL row payloads from the BOS state for direct Table Editor visibility.
 */
export function buildNormalizedSupabasePayloads(state) {
  const today = todayFallback();
  const contacts = Array.isArray(state.contacts) ? state.contacts : [];
  const messages = Array.isArray(state.messages) ? state.messages : [];
  const meetings = Array.isArray(state.meetings) ? state.meetings : [];
  const clients = Array.isArray(state.clients) ? state.clients : [];
  const projects = Array.isArray(state.projects) ? state.projects : [];
  const invoices = Array.isArray(state.invoices) ? state.invoices : [];
  const quotes = Array.isArray(state.quotes) ? state.quotes : [];
  const logs = Array.isArray(state.automationLog) ? state.automationLog : [];

  const contactIdMap = new Map();
  const contactRows = contacts.map((c) => {
    const uuid = toStableUuid(c.id, 'contact');
    contactIdMap.set(c.id, uuid);
    return {
      id: uuid,
      name: String(c.name || c.company || 'Lead'),
      company: String(c.company || c.name || 'Company'),
      industry: String(c.industry || 'General'),
      phone: String(c.phone || ''),
      email: String(c.email || ''),
      website: String(c.website || ''),
      platform: VALID_PLATFORMS.has(c.platform) ? c.platform : 'Manual',
      handle: String(c.handle || ''),
      likes: Math.max(0, Math.round(Number(c.likes) || 0)),
      followers: Math.max(0, Math.round(Number(c.followers) || 0)),
      extracted_info: String(c.extractedInfo || ''),
      opportunity_flags: Array.isArray(c.opportunityFlags) ? c.opportunityFlags.map(String) : [],
      heat_score: VALID_HEAT.has(c.heatScore) ? c.heatScore : 'Warm',
      save_date: cleanDate(c.saveDate, today),
      stage: VALID_STAGES.has(c.stage) ? c.stage : '1st Outreach',
      deal_value_zar: Number(c.dealValueZar) || 0,
      outbound_count: Math.max(0, Math.round(Number(c.outboundCount) || 0)),
      last_outbound_at: cleanTimestamp(c.lastOutboundAt, null),
      last_inbound_at: cleanTimestamp(c.lastInboundAt, null),
      notes: String(c.notes || ''),
    };
  });

  const messageRows = messages
    .filter((m) => contactIdMap.has(m.contactId))
    .map((m) => ({
      id: toStableUuid(m.id, 'message'),
      contact_id: contactIdMap.get(m.contactId),
      channel: m.channel === 'email' ? 'email' : 'whatsapp',
      direction: m.direction === 'inbound' ? 'inbound' : 'outbound',
      status: m.status === 'unsent' ? 'unsent' : 'sent',
      subject: m.subject ? String(m.subject) : null,
      body: String(m.body || ''),
      automation_note: m.automationNote ? String(m.automationNote) : null,
      sent_at: cleanTimestamp(m.sentAt || m.timestamp, new Date().toISOString()),
    }));

  const meetingRows = meetings.map((mt) => ({
    id: toStableUuid(mt.id, 'meeting'),
    contact_id: mt.contactId && contactIdMap.has(mt.contactId) ? contactIdMap.get(mt.contactId) : null,
    title: String(mt.title || 'Discovery Call'),
    meeting_date: cleanDate(mt.date, today),
    meeting_time: String(mt.time || '10:00'),
    duration_min: Math.max(5, Math.round(Number(mt.durationMin) || 30)),
    channel: String(mt.channel || 'Google Meet'),
    link: String(mt.link || ''),
    notes: String(mt.notes || ''),
    status: VALID_MEETING_STATUS.has(mt.status) ? mt.status : 'Scheduled',
  }));

  const clientIdMap = new Map();
  const clientRows = clients.map((cl) => {
    const uuid = toStableUuid(cl.id, 'client');
    clientIdMap.set(cl.id, uuid);
    return {
      id: uuid,
      contact_id: cl.contactId && contactIdMap.has(cl.contactId) ? contactIdMap.get(cl.contactId) : null,
      name: String(cl.name || cl.company || 'Client'),
      company: String(cl.company || cl.name || 'Company'),
      email: String(cl.email || ''),
      phone: String(cl.phone || ''),
      industry: String(cl.industry || 'General'),
      since: cleanDate(cl.since, today),
      notes: String(cl.notes || ''),
    };
  });

  const projectIdMap = new Map();
  const stageIdMap = new Map();
  const projectRows = [];
  const stageRows = [];
  const taskRows = [];
  const timeRows = [];
  const attachmentRows = [];

  for (const p of projects) {
    if (!clientIdMap.has(p.clientId)) continue;
    const pUuid = toStableUuid(p.id, 'project');
    projectIdMap.set(p.id, pUuid);
    const bDay = Number(p.billingDay);
    projectRows.push({
      id: pUuid,
      client_id: clientIdMap.get(p.clientId),
      name: String(p.name || 'Client Project'),
      status: p.status === 'Old' ? 'Old' : 'Current',
      billing_type: p.billingType === 'monthly_retainer' ? 'monthly_retainer' : 'once_off',
      summary: String(p.summary || ''),
      start_date: cleanDate(p.startDate, today),
      target_end_date: cleanDate(p.targetEndDate, null),
      admin_onboard_fee_zar: Number(p.adminOnboardFeeZar) || 0,
      software_setup_fee_zar: Number(p.softwareSetupFeeZar) || 0,
      project_fee_zar: Number(p.projectFeeZar) || 0,
      monthly_fee_zar: Number(p.monthlyFeeZar) || 0,
      billing_day: bDay >= 1 && bDay <= 28 ? Math.round(bDay) : null,
      retainer_status: ['Active', 'Paused', 'Ended'].includes(p.retainerStatus) ? p.retainerStatus : 'Active',
      last_invoiced_month: p.lastInvoicedMonth ? String(p.lastInvoicedMonth) : null,
      portal_enabled: p.portalEnabled !== false,
      portal_message: String(p.portalMessage || ''),
    });

    (p.paymentStages || []).forEach((st, idx) => {
      const sUuid = toStableUuid(st.id || `${p.id}_st_${idx}`, 'stage');
      stageIdMap.set(st.id, sUuid);
      stageRows.push({
        id: sUuid,
        project_id: pUuid,
        stage_order: idx + 1,
        label: String(st.label || `Stage ${idx + 1}`),
        amount_zar: Number(st.amountZar) || 0,
        due_date: cleanDate(st.dueDate, null),
        status: VALID_STAGE_STATUS.has(st.status) ? st.status : 'Pending',
      });
    });

    (p.tasks || []).forEach((tk, idx) => {
      taskRows.push({
        id: toStableUuid(tk.id || `${p.id}_tk_${idx}`, 'task'),
        project_id: pUuid,
        title: String(tk.title || 'Task'),
        column_name: VALID_TASK_COLS.has(tk.column) ? tk.column : 'Backlog',
        priority: VALID_PRIORITIES.has(tk.priority) ? tk.priority : 'Medium',
        due_date: cleanDate(tk.dueDate, null),
        client_visible: tk.clientVisible !== false,
      });
    });

    (p.timeEntries || []).forEach((te, idx) => {
      timeRows.push({
        id: toStableUuid(te.id || `${p.id}_te_${idx}`, 'time'),
        project_id: pUuid,
        task_title: String(te.taskTitle || 'Work Session'),
        entry_date: cleanDate(te.date, today),
        duration_sec: Math.max(0, Math.round(Number(te.durationSec) || 0)),
        note: String(te.note || ''),
      });
    });

    (p.attachments || []).forEach((att, idx) => {
      attachmentRows.push({
        id: toStableUuid(att.id || `${p.id}_att_${idx}`, 'attachment'),
        project_id: pUuid,
        name: String(att.name || 'File'),
        storage_path: att.storagePath ? String(att.storagePath) : null,
        size_label: String(att.sizeLabel || ''),
        mime_type: String(att.mimeType || 'application/octet-stream'),
        uploaded_at: cleanDate(att.uploadedAt, today),
        client_visible: att.clientVisible !== false,
      });
    });
  }

  const invoiceIdMap = new Map();
  const invoiceRows = [];
  const invoiceItemRows = [];
  const seenInvNums = new Set();

  for (const inv of invoices) {
    if (!clientIdMap.has(inv.clientId)) continue;
    const invUuid = toStableUuid(inv.id, 'invoice');
    invoiceIdMap.set(inv.id, invUuid);
    let num = String(inv.invoiceNumber || `GW-${invUuid.slice(0, 6)}`);
    if (seenInvNums.has(num)) num = `${num}-${invUuid.slice(0, 4)}`;
    seenInvNums.add(num);

    invoiceRows.push({
      id: invUuid,
      invoice_number: num,
      client_id: clientIdMap.get(inv.clientId),
      project_id: inv.projectId && projectIdMap.has(inv.projectId) ? projectIdMap.get(inv.projectId) : null,
      payment_stage_id: inv.paymentStageId && stageIdMap.has(inv.paymentStageId) ? stageIdMap.get(inv.paymentStageId) : null,
      is_retainer_invoice: Boolean(inv.isRetainerInvoice),
      issue_date: cleanDate(inv.issueDate, today),
      due_date: cleanDate(inv.dueDate, today),
      status: VALID_INV_STATUS.has(inv.status) ? inv.status : 'Draft',
      paid_date: cleanDate(inv.paidDate, null),
      notes: String(inv.notes || ''),
    });

    (inv.items || []).forEach((it, idx) => {
      invoiceItemRows.push({
        id: toStableUuid(it.id || `${inv.id}_it_${idx}`, 'inv_item'),
        invoice_id: invUuid,
        description: String(it.description || 'Service'),
        quantity: Number(it.quantity) || 1,
        unit_price_zar: Number(it.unitPriceZar) || 0,
      });
    });
  }

  const quoteRows = [];
  const quoteItemRows = [];
  const seenQuoteNums = new Set();

  for (const qt of quotes) {
    const qUuid = toStableUuid(qt.id, 'quote');
    let num = String(qt.quoteNumber || `QT-${qUuid.slice(0, 6)}`);
    if (seenQuoteNums.has(num)) num = `${num}-${qUuid.slice(0, 4)}`;
    seenQuoteNums.add(num);

    quoteRows.push({
      id: qUuid,
      quote_number: num,
      contact_id: qt.contactId && contactIdMap.has(qt.contactId) ? contactIdMap.get(qt.contactId) : null,
      client_id: qt.clientId && clientIdMap.has(qt.clientId) ? clientIdMap.get(qt.clientId) : null,
      recipient_company: String(qt.recipientCompany || ''),
      recipient_name: String(qt.recipientName || ''),
      recipient_email: String(qt.recipientEmail || ''),
      recipient_phone: String(qt.recipientPhone || ''),
      title: String(qt.title || 'Project Pricing Quotation'),
      billing_model: VALID_QUOTE_BILLING.has(qt.billingModel) ? qt.billingModel : 'once_off',
      issue_date: cleanDate(qt.issueDate, today),
      valid_until: cleanDate(qt.validUntil, today),
      status: VALID_QUOTE_STATUS.has(qt.status) ? qt.status : 'Draft',
      terms: String(qt.terms || ''),
      notes: String(qt.notes || ''),
      converted_invoice_id: qt.convertedInvoiceId && invoiceIdMap.has(qt.convertedInvoiceId) ? invoiceIdMap.get(qt.convertedInvoiceId) : null,
    });

    (qt.items || []).forEach((it, idx) => {
      quoteItemRows.push({
        id: toStableUuid(it.id || `${qt.id}_qit_${idx}`, 'quote_item'),
        quote_id: qUuid,
        description: String(it.description || 'Quoted Service'),
        billing_cycle: it.billingCycle === 'monthly' ? 'monthly' : 'once_off',
        quantity: Number(it.quantity) || 1,
        unit_price_zar: Number(it.unitPriceZar) || 0,
      });
    });
  }

  const company = state.company || {};
  const companyRow = {
    id: 'default',
    name: String(company.name || 'Greenway Solutions'),
    tagline: String(company.tagline || 'Bringing ideas to life'),
    founder_name: String(company.founderName || 'Founder'),
    email: String(company.email || ''),
    phone: String(company.phone || ''),
    website: String(company.website || ''),
    address: String(company.address || ''),
    bank_name: String(company.bankName || ''),
    account_holder: String(company.accountHolder || 'Greenway Solutions'),
    account_number: String(company.accountNumber || ''),
    branch_code: String(company.branchCode || ''),
    account_type: String(company.accountType || 'Business Cheque'),
    invoice_prefix: String(company.invoicePrefix || 'GW-2026-'),
    tax_notice: String(company.taxNotice || ''),
    theme: state.theme === 'light' ? 'light' : 'dark',
  };

  const logRows = logs.slice(0, 60).map((lg, idx) => ({
    id: toStableUuid(lg.id || `log_${idx}_${lg.timestamp || ''}`, 'log'),
    text: String(lg.text || ''),
    created_at: cleanTimestamp(lg.timestamp, new Date().toISOString()),
  }));

  return {
    company_settings: [companyRow],
    contacts: contactRows,
    outreach_messages: messageRows,
    meetings: meetingRows,
    clients: clientRows,
    projects: projectRows,
    project_payment_stages: stageRows,
    project_tasks: taskRows,
    project_time_entries: timeRows,
    project_attachments: attachmentRows,
    invoices: invoiceRows,
    invoice_items: invoiceItemRows,
    quotes: quoteRows,
    quote_items: quoteItemRows,
    activity_logs: logRows,
  };
}

export async function saveWorkspaceToSupabase(url, anonKey, state) {
  const base = cleanUrl(url);
  if (!base || !anonKey) {
    return { ok: false, error: 'Missing Supabase Project URL or Client Key.' };
  }

  const nowIso = new Date().toISOString();
  // Strip local-only previewDataUrls & keep credentials out of remote JSON payload
  const sanitized = {
    ...state,
    supabase: {
      url: '',
      anonKey: '',
      connected: true,
      lastSyncedAt: nowIso,
      lastError: '',
      lastSyncSummary: '',
    },
    leadSorterQueue: (state.leadSorterQueue || []).map((q) => ({ ...q, previewDataUrl: null })),
  };

  try {
    // 1. Save full workspace snapshot first
    const snapRes = await fetch(`${base}/rest/v1/bos_workspace_snapshot?on_conflict=id`, {
      method: 'POST',
      headers: buildHeaders(anonKey),
      body: JSON.stringify({
        id: 'founder-main',
        state: sanitized,
        updated_at: nowIso,
      }),
    });

    if (!snapRes.ok) {
      const err = await parseSupabaseError(snapRes);
      return { ok: false, snapshotOk: false, error: err };
    }

    // 2. Mirror every record into the normalized PostgreSQL tables in FK order
    const payloads = buildNormalizedSupabasePayloads(state);
    const coreOrder = [
      'company_settings',
      'contacts',
      'outreach_messages',
      'meetings',
      'clients',
      'projects',
      'project_payment_stages',
      'project_tasks',
      'project_time_entries',
      'project_attachments',
      'invoices',
      'invoice_items',
      'activity_logs',
    ];

    const syncedCounts = {};
    const tableErrors = [];
    const warnings = [];

    for (const table of coreOrder) {
      const rows = payloads[table];
      if (!rows.length) {
        syncedCounts[table] = 0;
        continue;
      }
      const r = await upsertTable(base, anonKey, table, rows);
      if (r.ok) {
        syncedCounts[table] = r.count;
      } else {
        tableErrors.push(`${table}: ${r.error}`);
      }
    }

    // 3. Mirror quotes + quote_items (if user has run the quotes SQL migration)
    for (const table of ['quotes', 'quote_items']) {
      const rows = payloads[table];
      if (!rows.length) {
        syncedCounts[table] = 0;
        continue;
      }
      const r = await upsertTable(base, anonKey, table, rows);
      if (r.ok) {
        syncedCounts[table] = r.count;
      } else if (r.missingTable) {
        warnings.push('Quotes saved in snapshot — run the Quotes SQL snippet in Supabase SQL Editor to also view them in the quotes table.');
        break;
      } else {
        tableErrors.push(`${table}: ${r.error}`);
      }
    }

    const summaryParts = [];
    if (syncedCounts.contacts) summaryParts.push(`${syncedCounts.contacts} contacts`);
    if (syncedCounts.clients) summaryParts.push(`${syncedCounts.clients} clients`);
    if (syncedCounts.projects) summaryParts.push(`${syncedCounts.projects} projects`);
    if (syncedCounts.quotes) summaryParts.push(`${syncedCounts.quotes} quotes`);
    if (syncedCounts.invoices) summaryParts.push(`${syncedCounts.invoices} invoices`);
    const summary = summaryParts.length
      ? `Synced to Supabase tables: ${summaryParts.join(', ')}`
      : 'Synced workspace snapshot to Supabase';

    if (tableErrors.length) {
      return {
        ok: false,
        snapshotOk: true,
        syncedCounts,
        summary,
        error: `Snapshot saved, but table sync failed: ${tableErrors[0]}`,
      };
    }

    return {
      ok: true,
      snapshotOk: true,
      syncedCounts,
      syncedAt: nowIso,
      summary,
      warning: warnings[0] || '',
      error: '',
    };
  } catch (err) {
    return { ok: false, snapshotOk: false, error: `Network error: ${err.message}` };
  }
}

export async function triggerSupabaseFourDayRpc(url, anonKey) {
  const base = cleanUrl(url);
  if (!base || !anonKey) return { ok: false };
  try {
    const res = await fetch(`${base}/rest/v1/rpc/run_four_day_followup_check`, {
      method: 'POST',
      headers: buildHeaders(anonKey),
      body: '{}',
    });
    if (!res.ok) return { ok: false, error: await parseSupabaseError(res) };
    const count = await res.json();
    return { ok: true, count: Number(count) || 0 };
  } catch (err) {
    return { ok: false, error: `Network error: ${err.message}` };
  }
}
