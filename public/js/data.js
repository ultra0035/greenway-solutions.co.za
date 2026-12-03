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
