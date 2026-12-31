// Greenway Solutions BOS — Production Constants, Commercial Fee Calculators & Clean Empty State (Zero Demo Data)

export const PIPELINE_STAGES = [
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
];

export const TASK_COLUMNS = ['Backlog', 'In Progress', 'Review', 'Done'];

export const PRICED_STAGES = new Set(['Offer', 'Booked Meeting', 'Won']);

export function isStagePriced(stage) {
  return PRICED_STAGES.has(stage);
}

export const SA_VAT_THRESHOLD_ZAR = 1_000_000;
export const FOLLOWUP_DAYS = 4;
export const STUCK_DAYS_THRESHOLD = 7;

export const GROWTH_TARGETS = {
  totalMonthlyZar: 60_000,
  onceOffMonthlyZar: 30_000,
  mrrMonthlyZar: 30_000,
  minSampleSize: 30,
};

export const EXECUTION_TARGETS = {
  wipCap: 3,
  dailyColdMin: 15,
  dailyColdMax: 20,
  waveLaunchDate: '2027-01-04',
  dealerGateConvos: 10,
  dealerGatePaid: 3,
  coldMix: { tombstones: 40, dms: 35, fms: 25 },
  proposalSlaHours: 24,
  coldReplyTargetPct: 10,
  coldReplyTripwirePct: 5,
  coldReplyTripwireSample: 100,
  replyToMeetingTargetPct: 45,
  replyToMeetingTripwirePct: 25,
  replyToMeetingTripwireSample: 20,
  proposalToCloseTargetPct: 22,
  proposalToCloseTripwirePct: 10,
  proposalToCloseTripwireSample: 15,
  warmMeetingsPerWeekTarget: 1.5,
  warmMeetingsTripwire: 0.5,
  seoPitchTargetPct: 100,
  seoAcceptTargetPct: 40,
};

export const CORE_NICHE_BUCKETS = [
  { id: 'fms', label: 'FMS', fullLabel: '1. FMS (Fleet Control)', badgeClass: 'badge-sky' },
  { id: 'dms', label: 'DMS', fullLabel: '2. DMS (Dealerships & Trucks)', badgeClass: 'badge-brand' },
  { id: 'tombstones', label: 'Tombstones', fullLabel: '3. Tombstones Websites', badgeClass: 'badge-amber' },
  { id: 'legacy', label: 'Legacy', fullLabel: 'Legacy / Non-Core', badgeClass: '' },
];

export const LTCV_BENCHMARKS = {
  fms: {
    id: 'fms',
    label: 'FMS — Fleet Control',
    buildMidZar: 30_000,
    pilotZar: 5_000,
    monthlyRetainerZar: 3_000,
    realAnchorLabel: 'Dynamic Rental R6,000/mo',
    realAnchorMonthlyZar: 6_000,
    annualPrintQrZar: 2_000,
    phase2ExpansionZar: 15_000,
    ltcv12BaseZar: 68_000,
    ltcv12AnchorZar: 104_000,
    ltcv24Zar: 121_000,
    proposed: true,
  },
  dms: {
    id: 'dms',
    label: 'DMS — Dealerships & Truck Exporters',
    buildMidZar: 22_000,
    pilotZar: 3_500,
    monthlyRetainerZar: 4_500,
    realAnchorLabel: 'KOTTO R10,000 build (from R17k quote)',
    realAnchorMonthlyZar: 0,
    annualPrintQrZar: 4_500,
    phase2ExpansionZar: 15_000,
    ltcv12BaseZar: 80_500,
    ltcv12AnchorZar: 26_500,
    ltcv24Zar: 149_000,
    proposed: true,
  },
  tombstones: {
    id: 'tombstones',
    label: 'Tombstones Websites',
    buildMidZar: 10_000,
    pilotZar: 0,
    monthlyRetainerZar: 2_200,
    realAnchorLabel: 'PROPOSED benchmark (Essential R7.5k · Growth R12.5k)',
    realAnchorMonthlyZar: 0,
    annualPrintQrZar: 3_500,
    phase2ExpansionZar: 8_000,
    ltcv12BaseZar: 39_900,
    ltcv12AnchorZar: 12_000,
    ltcv24Zar: 69_800,
    proposed: true,
  },
};

export function getCoreNicheBucket(contact) {
  const ng = String(contact?.nicheGroup || '').toLowerCase();
  const ind = `${contact?.industry || ''} ${contact?.company || ''}`.toLowerCase();
  if (
    ng === 'tombstones' ||
    /(tombstone|headstone|monumental|memorial stone|granite memorial|memorials)/.test(ind)
  ) {
    return 'tombstones';
  }
  if (
    ng.startsWith('dealers_') ||
    ng === 'dms' ||
    /(used car|car dealer|auto dealer|dealership|motorcycle dealer|bike dealer|scooter dealer|truck dealer|truck sales|truck export|commercial vehicle|trailer dealer|heavy.?duty truck|scania|wilom|kotto)/.test(ind)
  ) {
    return 'dms';
  }
  if (
    ng === 'fms' ||
    ['courier_delivery', 'bike_scooter_rental', 'car_hire_independent', 'taxi_shuttle', 'equipment_towing'].includes(ng) ||
    /(fleet|courier|delivery|same-day|motorbike rent|bike rent|scooter hire|scooter rent|car hire|car rental|rent to own|taxi|shuttle|airport transfer|e-hailing|equipment hire|plant hire|towing|dynamic rental|songapay)/.test(ind)
  ) {
    return 'fms';
  }
  return 'legacy';
}

export function getCoreNicheMeta(bucketId) {
  return CORE_NICHE_BUCKETS.find((b) => b.id === bucketId) || CORE_NICHE_BUCKETS[3];
}

export const LEAD_TIERS = ['A', 'B', 'C', 'X'];

export function tierBadgeClass(tier) {
  switch (String(tier || '').toUpperCase()) {
    case 'A':
      return 'badge-brand';
    case 'B':
      return 'badge-sky';
    case 'C':
      return 'badge-amber';
    case 'X':
      return 'badge-red';
    default:
      return '';
  }
}

export function tierSortRank(tier) {
  switch (String(tier || '').toUpperCase()) {
    case 'A':
      return 0;
    case 'B':
      return 1;
    case 'C':
      return 2;
    case 'X':
      return 3;
    default:
      return 4;
  }
}

export const LEAD_ORIGINS = [
  { id: 'cold_outreach', label: 'Cold Outreach' },
  { id: 'inbound_website', label: 'Inbound Website' },
  { id: 'referral', label: 'Referral' },
  { id: 'existing_client', label: 'Existing Client' },
];

export const OFFER_VARIANTS = [
  { id: 'fleet_pilot', label: '1. FMS — Paid 30-Day Pilot (5–10 Vehicles)', short: 'FMS Pilot' },
  { id: 'dms_audit', label: '2. DMS — Free Stock & Enquiry Flow Audit', short: 'DMS Audit' },
  { id: 'discovery_sprint', label: '2. DMS — 1-Week Paid Discovery Sprint (R3.5k)', short: 'DMS Sprint' },
  { id: 'tombstone_mockup', label: '3. Tombstones — Free 48h Catalogue & QR Mockup', short: 'Tombstone Mockup' },
  { id: 'growth_upsell_pack', label: '4. Upsell Pack — SEO, Analytics, QR, Flyers & Social', short: 'Upsell Pack' },
  { id: 'retainer_pitch', label: '4. SEO & Tracking Retainer Pitch', short: 'SEO Retainer' },
  { id: 'mockup_free', label: 'Legacy — Free 48h Homepage Mockup', short: 'Free Mockup' },
  { id: 'audit_free', label: 'Legacy — Free 1-Page Site Audit', short: '1-Page Audit' },
  { id: 'ads_audit', label: 'Legacy — Free Google Ads Page Audit', short: 'Ads Audit' },
  { id: 'reputation_mockup', label: 'Legacy — Reputation-Led Mockup (50+ Reviews)', short: 'Reputation Mockup' },
  { id: 'emergency_page', label: 'Legacy — Emergency Tap-to-WhatsApp Page', short: 'Emergency Page' },
];

export const LOST_REASONS = [
  'No response / Ghosted',
  'No budget / Too expensive',
  'Already has website / agency',
  'Not interested right now',
  'Wrong fit / Bad number',
  'Other',
];

export function getLeadOriginLabel(originId) {
  return LEAD_ORIGINS.find((o) => o.id === originId)?.label || 'Cold Outreach';
}

export function getOfferVariantLabel(variantId) {
  if (!variantId) return 'Unassigned';
  return OFFER_VARIANTS.find((v) => v.id === variantId)?.label || variantId;
}

export function inferLeadOrigin(contact, clients = []) {
  const valid = new Set(LEAD_ORIGINS.map((o) => o.id));
  if (contact?.leadOrigin && valid.has(contact.leadOrigin)) return contact.leadOrigin;
  if (contact?.platform === 'Website') return 'inbound_website';
  // If linked to an existing client AND never had cold outbound logged, treat as existing_client
  if (Array.isArray(clients) && clients.length) {
    const linked = clients.some(
      (cl) => (cl.contactId && cl.contactId === contact?.id) || (cl.company && contact?.company && cl.company.toLowerCase() === contact.company.toLowerCase())
    );
    if (linked && !(Number(contact?.outboundCount) > 0) && contact?.stage === 'Won') {
      return 'existing_client';
    }
  }
  return 'cold_outreach';
}

export function recommendOfferVariant(contact) {
  if (!contact) return 'tombstone_mockup';
  if (contact.offerVariant) return contact.offerVariant;
  if (contact.leadOrigin === 'existing_client') return 'growth_upsell_pack';
  const flags = Array.isArray(contact.opportunityFlags) ? contact.opportunityFlags : [];
  const niche = String(contact.industry || '').toLowerCase();
  const bucket = getCoreNicheBucket(contact);
  if (bucket === 'tombstones') return 'tombstone_mockup';
  if (bucket === 'dms') return 'dms_audit';
  if (bucket === 'fms') return 'fleet_pilot';
  if (flags.includes('Running Google Ads')) return 'ads_audit';
  if (flags.includes('DIY / Free Site')) return 'audit_free';
  if (/plumb/i.test(niche) && flags.includes('No Website')) return 'emergency_page';
  if (flags.includes('No Website')) return 'mockup_free';
  if (flags.includes('High Reviews (50+)') || Number(contact.reviewCount) >= 50) return 'reputation_mockup';
  if (flags.includes('audit') || flags.includes('Free 1-Page Audit')) return 'audit_free';
  return 'mockup_free';
}

export function applyStageTimestamps(contact, nextStage, nowIso = new Date().toISOString(), extra = {}) {
  const updated = { ...contact, ...extra, stage: nextStage };
  if (nextStage !== contact.stage) {
    updated.stageChangedAt = nowIso;
  } else if (!updated.stageChangedAt) {
    updated.stageChangedAt = nowIso;
  }

  const contactedStages = new Set(['1st Outreach', '2nd Outreach', '3rd Outreach', 'Replied', 'Call', 'Interested', 'Offer', 'Booked Meeting', 'Won']);
  const repliedStages = new Set(['Replied', 'Call', 'Interested', 'Offer', 'Booked Meeting', 'Won']);

  if (contactedStages.has(nextStage) && !updated.firstContactedAt) {
    updated.firstContactedAt = updated.lastOutboundAt || nowIso;
  }
  if (repliedStages.has(nextStage) && !updated.firstReplyAt) {
    updated.firstReplyAt = updated.lastInboundAt || nowIso;
  }
  if (nextStage === 'Booked Meeting' && !updated.meetingAt) {
    updated.meetingAt = nowIso;
  }
  if (nextStage === 'Offer' && !updated.offerAt) {
    updated.offerAt = nowIso;
  }
  if (nextStage === 'Won' && !updated.wonAt) {
    updated.wonAt = nowIso;
  }
  if (nextStage === 'Lost / Ghosted' && !updated.lostAt) {
    updated.lostAt = nowIso;
  }
  return updated;
}

export function esc(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function normalizeSaPhone(phone) {
  const raw = String(phone || '').trim();
  if (!raw) return '';
  const digits = raw.replace(/[^\d+]/g, '');
  // Convert South African local 10-digit numbers like 067 778 1805 -> +27 67 778 1805
  const clean = digits.startsWith('00') ? `+${digits.slice(2)}` : digits;
  if (/^0\d{9}$/.test(clean)) {
    const body = clean.slice(1);
    return `+27 ${body.slice(0, 2)} ${body.slice(2, 5)} ${body.slice(5)}`;
  }
  if (/^\+27\d{9}$/.test(clean)) {
    const body = clean.slice(3);
    return `+27 ${body.slice(0, 2)} ${body.slice(2, 5)} ${body.slice(5)}`;
  }
  if (/^27\d{9}$/.test(clean)) {
    const body = clean.slice(2);
    return `+27 ${body.slice(0, 2)} ${body.slice(2, 5)} ${body.slice(5)}`;
  }
  return raw;
}

export function formatZar(amount) {
  const num = Number(amount) || 0;
  return 'R ' + Math.round(num).toLocaleString('en-ZA');
}

export function formatCompact(num) {
  const n = Number(num) || 0;
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(1).replace(/\.0$/, '') + 'K';
  return String(n);
}

export function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-ZA', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatTimeShort(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-ZA', { hour: '2-digit', minute: '2-digit' });
}

export function formatDuration(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return [h, m, sec].map((v) => String(v).padStart(2, '0')).join(':');
}

export function daysSince(iso, nowDate = new Date()) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return Math.max(0, Math.floor((nowDate.getTime() - d.getTime()) / (1000 * 60 * 60 * 24)));
}

export function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export function addDaysIso(days = 14) {
  const d = new Date();
  d.setDate(d.getDate() + Number(days || 0));
  return d.toISOString().slice(0, 10);
}

export function calculateQuoteTotals(quote) {
  const items = Array.isArray(quote?.items) ? quote.items : [];
  let onceOffZar = 0;
  let monthlyZar = 0;
  for (const item of items) {
    const lineTotal = (Number(item.quantity) || 0) * (Number(item.unitPriceZar) || 0);
    if (item.billingCycle === 'monthly') monthlyZar += lineTotal;
    else onceOffZar += lineTotal;
  }
  return {
    onceOffZar,
    monthlyZar,
    grandTotalZar: onceOffZar + monthlyZar,
  };
}

export function stageBadgeClass(stage) {
  switch (stage) {
    case 'Won':
    case 'Replied':
      return 'badge-brand';
    case 'Booked Meeting':
    case 'Offer':
    case 'Interested':
      return 'badge-sky';
    case 'Call':
    case '2nd Outreach':
    case '3rd Outreach':
      return 'badge-amber';
    case 'Lost / Ghosted':
      return 'badge-red';
    default:
      return '';
  }
}

/**
 * Computes structured commercial totals for a project:
 * - once_off: Admin/Onboarding Fee + Software Setup Fee + Project Fee (paid in stages)
 * - monthly_retainer: Upfront (Admin/Onboarding Fee + Software Setup Fee) + Recurring Monthly Fee
 */
export function calculateProjectCommercials(project) {
  const adminFee = Number(project?.adminOnboardFeeZar) || 0;
  const setupFee = Number(project?.softwareSetupFeeZar) || 0;
  const projectFee = Number(project?.projectFeeZar) || 0;
  const monthlyFee = Number(project?.monthlyFeeZar) || 0;
  const upfrontTotal = adminFee + setupFee;
  const stages = Array.isArray(project?.paymentStages) ? project.paymentStages : [];
  const stagesTotal = stages.reduce((s, st) => s + (Number(st.amountZar) || 0), 0);
  const stagesPaid = stages
    .filter((st) => st.status === 'Paid')
    .reduce((s, st) => s + (Number(st.amountZar) || 0), 0);

  const isRetainer = project?.billingType === 'monthly_retainer';
  const totalContractZar = isRetainer
    ? upfrontTotal + monthlyFee
    : upfrontTotal + (projectFee || stagesTotal || Number(project?.budgetZar) || 0);

  return {
    isRetainer,
    adminFee,
    setupFee,
    projectFee,
    monthlyFee,
    upfrontTotal,
    stagesTotal,
    stagesPaid,
    totalContractZar,
  };
}

/**
 * Clean production workspace state — ZERO demo data.
 */
export function createEmptyState() {
  return {
    version: 3,
    theme: 'dark',
    company: {
      name: 'Greenway Solutions',
      tagline: 'Bringing ideas to life',
      founderName: 'Founder',
      email: '',
      phone: '',
      website: 'https://greenway-solutions.co.za',
      address: 'South Africa',
      bankName: '',
      accountHolder: 'Greenway Solutions',
      accountNumber: '',
      branchCode: '',
      accountType: 'Business Cheque',
      invoicePrefix: 'GW-2026-',
      quotePrefix: 'QT-2026-',
      taxNotice: 'Non-VAT Registered Vendor (Turnover under R1,000,000 threshold — No VAT charged)',
    },
    supabase: {
      url: '',
      anonKey: '',
      lastSyncedAt: null,
      connected: false,
      lastError: '',
      lastSyncSummary: '',
    },
    contacts: [],
    messages: [],
    meetings: [],
    clients: [],
    projects: [],
    invoices: [],
    quotes: [],
    leadSorterQueue: [],
    automationLog: [],
  };
}
