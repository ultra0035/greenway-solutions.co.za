// Zero-Dependency Supabase REST Client (PostgREST over fetch)
// Syncs Greenway Solutions BOS to BOTH:
//   1. `bos_workspace_snapshot` (instant full-state restore)
//   2. Every normalized PostgreSQL table (`contacts`, `clients`, `projects`, `outreach_messages`,
//      `meetings`, `project_payment_stages`, `project_tasks`, `project_time_entries`,
//      `project_attachments`, `invoices`, `invoice_items`, `quotes`, `quote_items`, `company_settings`)
// Surfaces exact HTTP/Supabase error messages so saves NEVER fail silently.

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_PLATFORMS = new Set(['Website', 'Google Maps', 'TikTok', 'Facebook', 'Manual']);
const VALID_LEAD_ORIGINS = new Set(['cold_outreach', 'inbound_website', 'referral', 'existing_client']);
const VALID_TIERS = new Set(['', 'A', 'B', 'C', 'X']);
const VALID_HEAT = new Set(['Hot', 'Warm', 'Cold']);

export const V6_MIGRATION_SQL = `-- Greenway V6 Execution Plan Upgrade (Safe Idempotent Migration)
alter table public.contacts add column if not exists tier text not null default '';
alter table public.contacts add column if not exists digital_gap_score integer not null default 0;
alter table public.contacts add column if not exists dealer_buy_score integer;
alter table public.contacts add column if not exists niche_group text not null default '';
alter table public.contacts add column if not exists door text not null default '';
alter table public.contacts add column if not exists hook text not null default '';
alter table public.contacts add column if not exists stock_count integer;
alter table public.contacts add column if not exists proposal_requested_at timestamptz;
alter table public.contacts add column if not exists opted_out boolean not null default false;
alter table public.contacts drop constraint if exists contacts_tier_check;
alter table public.contacts add constraint contacts_tier_check check (tier in ('', 'A', 'B', 'C', 'X'));
alter table public.projects add column if not exists seo_pitched_at timestamptz;
alter table public.projects add column if not exists seo_accepted boolean not null default false;`;
const VALID_STAGES = new Set([
  'Uncontacted',
  '1st Outreach',
  '2nd Outreach',
  '3rd Outreach',
  'Replied',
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
const VALID_QUOTE_STATUS = new Set(['Draft', 'Pending', 'Sent', 'Accepted', 'Rejected', 'Declined', 'Expired']);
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

function countStateRecords(st) {
  if (!st) return 0;
  return (
    (st.contacts?.length || 0) +
    (st.clients?.length || 0) +
    (st.projects?.length || 0) +
    (st.invoices?.length || 0) +
    (st.quotes?.length || 0) +
    (st.meetings?.length || 0)
  );
}

async function fetchTableRows(base, anonKey, table, orderParam = '') {
  const qs = orderParam ? `select=*&order=${encodeURIComponent(orderParam)}` : 'select=*';
  try {
    const res = await fetch(`${base}/rest/v1/${table}?${qs}`, {
      method: 'GET',
      headers: buildAuthHeaders(anonKey),
    });
    if (!res.ok) return { ok: false, rows: [], status: res.status };
    const rows = await res.json();
    return { ok: true, rows: Array.isArray(rows) ? rows : [], status: res.status };
  } catch {
    return { ok: false, rows: [], status: 0 };
  }
}

/**
 * Reconstructs a complete BOS workspace state directly from the normalized PostgreSQL tables.
 * Guarantees mobile/tablet/new devices always render what's inside Supabase even if bos_workspace_snapshot is empty/stale.
 */
export function reconstructStateFromTables(tables = {}, fallbackSnapshot = null) {
  const baseCompany = fallbackSnapshot?.company || {};
  const cs = (tables.company_settings || [])[0];
  const company = {
    name: cs?.name || baseCompany.name || 'Greenway Solutions',
    tagline: cs?.tagline || baseCompany.tagline || 'Bringing ideas to life',
    founderName: cs?.founder_name || baseCompany.founderName || 'Founder',
    email: cs?.email ?? baseCompany.email ?? '',
    phone: cs?.phone ?? baseCompany.phone ?? '',
    website: cs?.website ?? baseCompany.website ?? 'https://greenway-solutions.co.za',
    address: cs?.address ?? baseCompany.address ?? 'South Africa',
    bankName: cs?.bank_name ?? baseCompany.bankName ?? '',
    accountHolder: cs?.account_holder || baseCompany.accountHolder || 'Greenway Solutions',
    accountNumber: cs?.account_number ?? baseCompany.accountNumber ?? '',
    branchCode: cs?.branch_code ?? baseCompany.branchCode ?? '',
    accountType: cs?.account_type || baseCompany.accountType || 'Business Cheque',
    invoicePrefix: cs?.invoice_prefix || baseCompany.invoicePrefix || 'GW-2026-',
    quotePrefix: cs?.quote_prefix || baseCompany.quotePrefix || 'QT-2026-',
    taxNotice:
      cs?.tax_notice ||
      baseCompany.taxNotice ||
      'Non-VAT Registered Vendor (Turnover under R1,000,000 threshold — No VAT charged)',
  };

  const snapContactsByUuid = new Map();
  for (const sc of fallbackSnapshot?.contacts || []) {
    snapContactsByUuid.set(toStableUuid(sc.id, 'contact'), sc);
  }

  const contacts = (tables.contacts || []).map((c) => {
    const sc = snapContactsByUuid.get(c.id) || {};
    return {
      id: c.id,
      name: c.name || c.company || 'Lead',
      company: c.company || c.name || 'Company',
      industry: c.industry || 'General',
      phone: c.phone || '',
      secondaryPhone: c.secondary_phone || sc.secondaryPhone || '',
      email: c.email || '',
      website: c.website || '',
      platform: c.platform || sc.platform || 'Manual',
      handle: c.handle || '',
      tiktokHandle: c.tiktok_handle || sc.tiktokHandle || (c.platform === 'TikTok' ? c.handle || '' : ''),
      facebookHandle: c.facebook_handle || sc.facebookHandle || (c.platform === 'Facebook' ? c.handle || '' : ''),
      location: c.location || sc.location || '',
      rating: Number(c.rating ?? sc.rating) || 0,
      reviewCount: Number(c.review_count ?? sc.reviewCount) || 0,
      businessHours: c.business_hours || sc.businessHours || '',
      googleMapsUrl: c.google_maps_url || sc.googleMapsUrl || '',
      reviewSnippet: c.review_snippet || sc.reviewSnippet || '',
      likes: Number(c.likes) || 0,
      followers: Number(c.followers) || 0,
      extractedInfo: c.extracted_info || '',
      opportunityFlags: Array.isArray(c.opportunity_flags) ? c.opportunity_flags : [],
      heatScore: c.heat_score || 'Warm',
      saveDate: c.save_date || todayFallback(),
      stage: c.stage || sc.stage || 'Uncontacted',
      stageChangedAt: c.stage_changed_at || sc.stageChangedAt || c.last_outbound_at || null,
      dealValueZar: Number(c.deal_value_zar) || 0,
      outboundCount: Number(c.outbound_count) || 0,
      lastOutboundAt: c.last_outbound_at || null,
      lastInboundAt: c.last_inbound_at || null,
      leadOrigin: c.lead_origin || sc.leadOrigin || (c.platform === 'Website' ? 'inbound_website' : 'cold_outreach'),
      batchId: c.batch_id || sc.batchId || '',
      batchDate: c.batch_date || sc.batchDate || null,
      offerVariant: c.offer_variant || sc.offerVariant || '',
      firstContactedAt: c.first_contacted_at || sc.firstContactedAt || c.last_outbound_at || null,
      firstReplyAt: c.first_reply_at || sc.firstReplyAt || (['Replied', 'Call', 'Interested', 'Offer', 'Booked Meeting', 'Won'].includes(c.stage) ? (c.last_inbound_at || null) : null),
      meetingAt: c.meeting_at || sc.meetingAt || null,
      offerAt: c.offer_at || sc.offerAt || null,
      wonAt: c.won_at || sc.wonAt || null,
      lostAt: c.lost_at || sc.lostAt || null,
      lostReason: c.lost_reason || sc.lostReason || '',
      tier: c.tier || sc.tier || '',
      digitalGapScore: Number(c.digital_gap_score ?? sc.digitalGapScore) || 0,
      dealerBuyScore: c.dealer_buy_score !== null && c.dealer_buy_score !== undefined ? Number(c.dealer_buy_score) : (sc.dealerBuyScore ?? null),
      nicheGroup: c.niche_group || sc.nicheGroup || '',
      door: c.door || sc.door || '',
      hook: c.hook || sc.hook || '',
      stockCount: c.stock_count !== null && c.stock_count !== undefined ? Number(c.stock_count) : (sc.stockCount ?? null),
      proposalRequestedAt: c.proposal_requested_at || sc.proposalRequestedAt || null,
      optedOut: Boolean(c.opted_out ?? sc.optedOut),
      notes: c.notes || '',
    };
  });

  const messages = (tables.outreach_messages || []).map((m) => ({
    id: m.id,
    contactId: m.contact_id,
    channel: m.channel || 'whatsapp',
    direction: m.direction || 'outbound',
    status: m.status || 'sent',
    subject: m.subject || undefined,
    body: m.body || '',
    automationNote: m.automation_note || undefined,
    sentAt: m.sent_at || m.created_at || new Date().toISOString(),
  }));

  const meetings = (tables.meetings || []).map((mt) => ({
    id: mt.id,
    contactId: mt.contact_id || undefined,
    title: mt.title || 'Discovery Call',
    date: mt.meeting_date || todayFallback(),
    time: mt.meeting_time || '10:00',
    durationMin: Number(mt.duration_min) || 30,
    channel: mt.channel || 'Google Meet',
    link: mt.link || '',
    notes: mt.notes || '',
    status: mt.status || 'Scheduled',
  }));

  const clients = (tables.clients || []).map((cl) => ({
    id: cl.id,
    contactId: cl.contact_id || undefined,
    name: cl.name || cl.company || 'Client',
    company: cl.company || cl.name || 'Company',
    email: cl.email || '',
    phone: cl.phone || '',
    industry: cl.industry || 'General',
    since: cl.since || todayFallback(),
    notes: cl.notes || '',
  }));

  const stagesByProj = new Map();
  for (const st of tables.project_payment_stages || []) {
    const arr = stagesByProj.get(st.project_id) || [];
    arr.push({
      id: st.id,
      stageOrder: Number(st.stage_order) || arr.length + 1,
      label: st.label || `Stage ${arr.length + 1}`,
      amountZar: Number(st.amount_zar) || 0,
      dueDate: st.due_date || '',
      status: st.status || 'Pending',
    });
    stagesByProj.set(st.project_id, arr);
  }
  for (const arr of stagesByProj.values()) arr.sort((a, b) => a.stageOrder - b.stageOrder);

  const tasksByProj = new Map();
  for (const tk of tables.project_tasks || []) {
    const arr = tasksByProj.get(tk.project_id) || [];
    arr.push({
      id: tk.id,
      title: tk.title || 'Task',
      column: tk.column_name || 'Backlog',
      priority: tk.priority || 'Medium',
      dueDate: tk.due_date || '',
      clientVisible: tk.client_visible !== false,
    });
    tasksByProj.set(tk.project_id, arr);
  }

  const timeByProj = new Map();
  for (const te of tables.project_time_entries || []) {
    const arr = timeByProj.get(te.project_id) || [];
    arr.push({
      id: te.id,
      taskTitle: te.task_title || 'Work Session',
      date: te.entry_date || todayFallback(),
      durationSec: Number(te.duration_sec) || 0,
      note: te.note || '',
    });
    timeByProj.set(te.project_id, arr);
  }

  const attByProj = new Map();
  for (const att of tables.project_attachments || []) {
    const arr = attByProj.get(att.project_id) || [];
    arr.push({
      id: att.id,
      name: att.name || 'File',
      storagePath: att.storage_path || undefined,
      sizeLabel: att.size_label || '',
      mimeType: att.mime_type || 'application/octet-stream',
      uploadedAt: att.uploaded_at || todayFallback(),
      clientVisible: att.client_visible !== false,
    });
    attByProj.set(att.project_id, arr);
  }

  const projects = (tables.projects || []).map((p) => ({
    id: p.id,
    clientId: p.client_id,
    name: p.name || 'Client Project',
    status: p.status || 'Current',
    billingType: p.billing_type || 'once_off',
    summary: p.summary || '',
    startDate: p.start_date || todayFallback(),
    targetEndDate: p.target_end_date || '',
    adminOnboardFeeZar: Number(p.admin_onboard_fee_zar) || 0,
    softwareSetupFeeZar: Number(p.software_setup_fee_zar) || 0,
    projectFeeZar: Number(p.project_fee_zar) || 0,
    monthlyFeeZar: Number(p.monthly_fee_zar) || 0,
    billingDay: p.billing_day ? Number(p.billing_day) : 1,
    retainerStatus: p.retainer_status || 'Active',
    lastInvoicedMonth: p.last_invoiced_month || undefined,
    portalEnabled: p.portal_enabled !== false,
    portalMessage: p.portal_message || '',
    seoPitchedAt: p.seo_pitched_at || (fallbackSnapshot?.projects || []).find((sp) => toStableUuid(sp.id, 'project') === p.id)?.seoPitchedAt || null,
    seoAccepted: Boolean(p.seo_accepted ?? (fallbackSnapshot?.projects || []).find((sp) => toStableUuid(sp.id, 'project') === p.id)?.seoAccepted),
    paymentStages: stagesByProj.get(p.id) || [],
    tasks: tasksByProj.get(p.id) || [],
    timeEntries: timeByProj.get(p.id) || [],
    attachments: attByProj.get(p.id) || [],
  }));

  const invItemsByInv = new Map();
  for (const it of tables.invoice_items || []) {
    const arr = invItemsByInv.get(it.invoice_id) || [];
    arr.push({
      id: it.id,
      description: it.description || 'Service',
      quantity: Number(it.quantity) || 1,
      unitPriceZar: Number(it.unit_price_zar) || 0,
    });
    invItemsByInv.set(it.invoice_id, arr);
  }

  const invoices = (tables.invoices || []).map((inv) => ({
    id: inv.id,
    invoiceNumber: inv.invoice_number,
    clientId: inv.client_id,
    projectId: inv.project_id || undefined,
    paymentStageId: inv.payment_stage_id || undefined,
    isRetainerInvoice: Boolean(inv.is_retainer_invoice),
    issueDate: inv.issue_date || todayFallback(),
    dueDate: inv.due_date || todayFallback(),
    status: inv.status || 'Draft',
    paidDate: inv.paid_date || undefined,
    notes: inv.notes || '',
    items: invItemsByInv.get(inv.id) || [],
  }));

  const qItemsByQuote = new Map();
  for (const it of tables.quote_items || []) {
    const arr = qItemsByQuote.get(it.quote_id) || [];
    arr.push({
      id: it.id,
      description: it.description || 'Quoted Service',
      billingCycle: it.billing_cycle || 'once_off',
      quantity: Number(it.quantity) || 1,
      unitPriceZar: Number(it.unit_price_zar) || 0,
    });
    qItemsByQuote.set(it.quote_id, arr);
  }

  const quotes = (tables.quotes || []).map((qt) => ({
    id: qt.id,
    quoteNumber: qt.quote_number,
    contactId: qt.contact_id || null,
    clientId: qt.client_id || null,
    recipientCompany: qt.recipient_company || '',
    recipientName: qt.recipient_name || '',
    recipientEmail: qt.recipient_email || '',
    recipientPhone: qt.recipient_phone || '',
    title: qt.title || 'Project Pricing Quotation',
    billingModel: qt.billing_model || 'once_off',
    issueDate: qt.issue_date || todayFallback(),
    validUntil: qt.valid_until || todayFallback(),
    status: qt.status || 'Draft',
    terms: qt.terms || '',
    notes: qt.notes || '',
    convertedInvoiceId: qt.converted_invoice_id || null,
    items: qItemsByQuote.get(qt.id) || [],
  }));

  const automationLog = (tables.activity_logs || []).map((lg) => ({
    id: lg.id,
    text: lg.text || '',
    timestamp: lg.created_at || new Date().toISOString(),
  }));

  return {
    version: 3,
    theme: cs?.theme || fallbackSnapshot?.theme || 'dark',
    company,
    contacts,
    messages,
    meetings,
    clients,
    projects,
    invoices,
    quotes: quotes.length ? quotes : (fallbackSnapshot?.quotes || []),
    leadSorterQueue: fallbackSnapshot?.leadSorterQueue || [],
    companyDocs: Array.isArray(fallbackSnapshot?.companyDocs) ? fallbackSnapshot.companyDocs : undefined,
    companyDocsInitialized: Boolean(fallbackSnapshot?.companyDocsInitialized),
    automationLog,
  };
}

export async function loadWorkspaceFromSupabase(url, anonKey) {
  const base = cleanUrl(url);
  if (!base || !anonKey) return { ok: false, state: null, source: 'none', error: 'Missing Supabase URL or Client Key.' };
  try {
    // Load BOTH the snapshot AND all normalized PostgreSQL tables in parallel
    const [
      snapRes,
      companyRes,
      contactsRes,
      messagesRes,
      meetingsRes,
      clientsRes,
      projectsRes,
      stagesRes,
      tasksRes,
      timeRes,
      attRes,
      invRes,
      invItemsRes,
      quotesRes,
      quoteItemsRes,
      logsRes,
    ] = await Promise.all([
      fetch(`${base}/rest/v1/bos_workspace_snapshot?id=eq.founder-main&select=state,updated_at`, {
        method: 'GET',
        headers: buildAuthHeaders(anonKey),
      }),
      fetchTableRows(base, anonKey, 'company_settings'),
      fetchTableRows(base, anonKey, 'contacts', 'created_at.asc'),
      fetchTableRows(base, anonKey, 'outreach_messages', 'sent_at.asc'),
      fetchTableRows(base, anonKey, 'meetings', 'meeting_date.asc'),
      fetchTableRows(base, anonKey, 'clients', 'created_at.asc'),
      fetchTableRows(base, anonKey, 'projects', 'created_at.asc'),
      fetchTableRows(base, anonKey, 'project_payment_stages', 'stage_order.asc'),
      fetchTableRows(base, anonKey, 'project_tasks', 'created_at.asc'),
      fetchTableRows(base, anonKey, 'project_time_entries', 'created_at.asc'),
      fetchTableRows(base, anonKey, 'project_attachments', 'created_at.asc'),
      fetchTableRows(base, anonKey, 'invoices', 'created_at.asc'),
      fetchTableRows(base, anonKey, 'invoice_items'),
      fetchTableRows(base, anonKey, 'quotes', 'created_at.asc'),
      fetchTableRows(base, anonKey, 'quote_items'),
      fetchTableRows(base, anonKey, 'activity_logs', 'created_at.desc'),
    ]);

    if (!snapRes.ok && !contactsRes.ok) {
      return { ok: false, state: null, source: 'none', error: await parseSupabaseError(snapRes) };
    }

    let snapshotState = null;
    let updatedAt = null;
    if (snapRes.ok) {
      const snapRows = await snapRes.json();
      if (Array.isArray(snapRows) && snapRows[0]?.state && Array.isArray(snapRows[0].state.contacts)) {
        snapshotState = snapRows[0].state;
        updatedAt = snapRows[0].updated_at || null;
      }
    }

    const tablesReachable = Boolean(contactsRes.ok && clientsRes.ok);
    const tableState = reconstructStateFromTables(
      {
        company_settings: companyRes.rows,
        contacts: contactsRes.rows,
        outreach_messages: messagesRes.rows,
        meetings: meetingsRes.rows,
        clients: clientsRes.rows,
        projects: projectsRes.rows,
        project_payment_stages: stagesRes.rows,
        project_tasks: tasksRes.rows,
        project_time_entries: timeRes.rows,
        project_attachments: attRes.rows,
        invoices: invRes.rows,
        invoice_items: invItemsRes.rows,
        quotes: quotesRes.ok ? quotesRes.rows : [],
        quote_items: quoteItemsRes.ok ? quoteItemsRes.rows : [],
        activity_logs: logsRes.rows,
      },
      // Only fall back to snapshot quotes if the quotes SQL table doesn't exist yet
      quotesRes.ok ? { ...snapshotState, quotes: [] } : snapshotState
    );

    // Live SQL tables are the single source of truth whenever reachable —
    // guarantees rows deleted in BOS OR directly in Supabase Table Editor never come back from a stale snapshot!
    if (tablesReachable) {
      return { ok: true, state: tableState, source: 'tables', updatedAt, error: '' };
    }
    if (snapshotState) {
      return { ok: true, state: snapshotState, source: 'snapshot', updatedAt, error: '' };
    }
    return { ok: true, state: null, source: 'empty', updatedAt, error: '' };
  } catch (err) {
    return { ok: false, state: null, source: 'none', error: `Network error: ${err.message}` };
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
      secondary_phone: String(c.secondaryPhone || ''),
      email: String(c.email || ''),
      website: String(c.website || ''),
      platform: VALID_PLATFORMS.has(c.platform) ? c.platform : 'Manual',
      handle: String(c.handle || c.tiktokHandle || c.facebookHandle || ''),
      tiktok_handle: String(c.tiktokHandle || ''),
      facebook_handle: String(c.facebookHandle || ''),
      location: String(c.location || ''),
      rating: Math.min(5, Math.max(0, Number(c.rating) || 0)),
      review_count: Math.max(0, Math.round(Number(c.reviewCount) || 0)),
      business_hours: String(c.businessHours || ''),
      google_maps_url: String(c.googleMapsUrl || ''),
      review_snippet: String(c.reviewSnippet || ''),
      likes: Math.max(0, Math.round(Number(c.likes) || 0)),
      followers: Math.max(0, Math.round(Number(c.followers) || 0)),
      extracted_info: String(c.extractedInfo || ''),
      opportunity_flags: Array.isArray(c.opportunityFlags) ? c.opportunityFlags.map(String) : [],
      heat_score: VALID_HEAT.has(c.heatScore) ? c.heatScore : 'Warm',
      save_date: cleanDate(c.saveDate, today),
      stage: VALID_STAGES.has(c.stage) ? c.stage : 'Uncontacted',
      stage_changed_at: cleanTimestamp(c.stageChangedAt, null),
      deal_value_zar: Number(c.dealValueZar) || 0,
      outbound_count: Math.max(0, Math.round(Number(c.outboundCount) || 0)),
      last_outbound_at: cleanTimestamp(c.lastOutboundAt, null),
      last_inbound_at: cleanTimestamp(c.lastInboundAt, null),
      lead_origin: VALID_LEAD_ORIGINS.has(c.leadOrigin)
        ? c.leadOrigin
        : c.platform === 'Website'
          ? 'inbound_website'
          : 'cold_outreach',
      batch_id: String(c.batchId || ''),
      batch_date: cleanDate(c.batchDate, null),
      offer_variant: String(c.offerVariant || ''),
      first_contacted_at: cleanTimestamp(c.firstContactedAt, null),
      first_reply_at: cleanTimestamp(c.firstReplyAt, null),
      meeting_at: cleanTimestamp(c.meetingAt, null),
      offer_at: cleanTimestamp(c.offerAt, null),
      won_at: cleanTimestamp(c.wonAt, null),
      lost_at: cleanTimestamp(c.lostAt, null),
      lost_reason: String(c.lostReason || ''),
      tier: VALID_TIERS.has(String(c.tier || '').toUpperCase()) ? String(c.tier || '').toUpperCase() : '',
      digital_gap_score: Math.max(0, Math.min(10, Math.round(Number(c.digitalGapScore) || 0))),
      dealer_buy_score: c.dealerBuyScore !== null && c.dealerBuyScore !== undefined && c.dealerBuyScore !== ''
        ? Math.max(0, Math.min(10, Math.round(Number(c.dealerBuyScore))))
        : null,
      niche_group: String(c.nicheGroup || ''),
      door: String(c.door || ''),
      hook: String(c.hook || ''),
      stock_count: c.stockCount !== null && c.stockCount !== undefined && c.stockCount !== ''
        ? Math.max(0, Math.round(Number(c.stockCount)))
        : null,
      proposal_requested_at: cleanTimestamp(c.proposalRequestedAt, null),
      opted_out: Boolean(c.optedOut),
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
      seo_pitched_at: cleanTimestamp(p.seoPitchedAt, null),
      seo_accepted: Boolean(p.seoAccepted),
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

async function deleteRemovedRows(base, anonKey, table, keepIds) {
  try {
    const filter = keepIds.length > 0
      ? `id=not.in.(${keepIds.join(',')})`
      : 'id=neq.00000000-0000-0000-0000-000000000000';
    const res = await fetch(`${base}/rest/v1/${table}?${filter}`, {
      method: 'DELETE',
      headers: buildAuthHeaders(anonKey, { Prefer: 'return=minimal' }),
    });
    if (!res.ok) {
      const err = await parseSupabaseError(res);
      const missingTable = res.status === 404 || /PGRST205|does not exist|Could not find the table/i.test(err);
      return { ok: false, error: err, missingTable };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: `Network error: ${err.message}` };
  }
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

    // 2. Mirror every record into the normalized PostgreSQL tables in parent -> child FK order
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
      let r = await upsertTable(base, anonKey, table, rows);
      // Graceful fallback for projects V6 columns
      if (!r.ok && table === 'projects' && /PGRST204|column/i.test(r.error || '')) {
        const legacyProjRows = rows.map(({ seo_pitched_at, seo_accepted, ...rest }) => rest);
        r = await upsertTable(base, anonKey, table, legacyProjRows);
        if (r.ok) {
          warnings.push('Projects synced — run the short V6 Execution SQL update in Supabase & Settings to store SEO handover toggles in Table Editor.');
        }
      }
      // Graceful fallback chain for contacts: V6 -> V5 -> V4 -> V3
      if (!r.ok && table === 'contacts' && /PGRST204|column|contacts_tier_check|contacts_lead_origin_check|violates check constraint/i.test(r.error || '')) {
        const v5Rows = rows.map(
          ({
            tier,
            digital_gap_score,
            dealer_buy_score,
            niche_group,
            door,
            hook,
            stock_count,
            proposal_requested_at,
            opted_out,
            ...rest
          }) => rest
        );
        r = await upsertTable(base, anonKey, table, v5Rows);
        if (r.ok) {
          warnings.push('Contacts synced — run the short V6 Execution SQL update in Supabase & Settings to also view Tier, Scores, Stock Count, Proposal SLA & Opt-Out in Table Editor.');
        } else if (/PGRST204|column|contacts_lead_origin_check|violates check constraint/i.test(r.error || '')) {
          const v4Rows = v5Rows.map(
            ({
              lead_origin,
              batch_id,
              batch_date,
              offer_variant,
              first_contacted_at,
              first_reply_at,
              meeting_at,
              offer_at,
              won_at,
              lost_at,
              lost_reason,
              ...rest
            }) => rest
          );
          r = await upsertTable(base, anonKey, table, v4Rows);
          if (r.ok) {
            warnings.push('Contacts synced — run the short V6/V5 SQL update in Supabase & Settings to unlock all funnel & execution columns inside Table Editor.');
          } else if (/PGRST204|column|contacts_stage_check|contacts_platform_check|violates check constraint/i.test(r.error || '')) {
            // Legacy V3 schema
            const legacyRows = v4Rows.map(
              ({
                secondary_phone,
                tiktok_handle,
                facebook_handle,
                location,
                rating,
                review_count,
                business_hours,
                google_maps_url,
                review_snippet,
                stage_changed_at,
                ...rest
              }) => ({
                ...rest,
                platform: rest.platform === 'Google Maps' || rest.platform === 'Website' ? 'Manual' : rest.platform,
                stage: rest.stage === 'Uncontacted' ? '1st Outreach' : rest.stage === 'Replied' ? 'Interested' : rest.stage,
              })
            );
            r = await upsertTable(base, anonKey, table, legacyRows);
            if (r.ok) {
              warnings.push('Contacts synced — run the SQL update in Supabase & Settings to enable all V4/V5/V6 columns in Table Editor.');
            }
          }
        }
      }
      if (r.ok) {
        syncedCounts[table] = r.count;
      } else {
        tableErrors.push(`${table}: ${r.error}`);
      }
    }

    // 3. Mirror quotes + quote_items (with backward-compatible status retry)
    let quotesTableAvailable = true;
    for (const table of ['quotes', 'quote_items']) {
      const rows = payloads[table];
      if (!rows.length) {
        syncedCounts[table] = 0;
        continue;
      }
      let r = await upsertTable(base, anonKey, table, rows);
      if (!r.ok && table === 'quotes' && /quotes_status_check|violates check constraint/i.test(r.error || '')) {
        const compatRows = rows.map((row) => ({
          ...row,
          status: row.status === 'Pending' ? 'Draft' : row.status === 'Rejected' ? 'Declined' : row.status,
        }));
        r = await upsertTable(base, anonKey, table, compatRows);
      }
      if (r.ok) {
        syncedCounts[table] = r.count;
      } else if (r.missingTable) {
        quotesTableAvailable = false;
        warnings.push('Quotes saved in snapshot — run the Quotes SQL snippet in Supabase SQL Editor to also view them in the quotes table.');
        break;
      } else {
        tableErrors.push(`${table}: ${r.error}`);
      }
    }

    // 4. TRUE DELETE RECONCILIATION — remove deleted rows in strict reverse FK order (child -> parent)
    // so deleted items NEVER resurrect on refresh or mobile!
    const deleteOrder = [
      ...(quotesTableAvailable ? ['quote_items', 'quotes'] : []),
      'invoice_items',
      'invoices',
      'project_attachments',
      'project_time_entries',
      'project_tasks',
      'project_payment_stages',
      'projects',
      'clients',
      'meetings',
      'outreach_messages',
      'contacts',
      'activity_logs',
    ];

    for (const table of deleteOrder) {
      const keepIds = (payloads[table] || []).map((row) => row.id).filter(Boolean);
      const delRes = await deleteRemovedRows(base, anonKey, table, keepIds);
      if (!delRes.ok && !delRes.missingTable) {
        tableErrors.push(`delete ${table}: ${delRes.error}`);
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
      : 'Synced clean workspace to Supabase';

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
