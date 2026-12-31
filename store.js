// Greenway Solutions BOS Production Store
// Zero demo data + LocalStorage instant cache + Live Supabase PostgreSQL Sync (Snapshot + Normalized Tables) + 4-Day Follow-Up Engine

import { createEmptyState, todayIso } from './data.js';
import { runFourDayFollowUpCheck } from './engine.js';
import { loadWorkspaceFromSupabase, saveWorkspaceToSupabase } from './supabaseClient.js';

const STORAGE_KEY = 'greenway_bos_prod_v3';

function countWorkspaceRecords(s) {
  if (!s) return 0;
  return (
    (s.contacts?.length || 0) +
    (s.clients?.length || 0) +
    (s.projects?.length || 0) +
    (s.invoices?.length || 0) +
    (s.quotes?.length || 0) +
    (s.meetings?.length || 0)
  );
}

class BosStore {
  constructor() {
    this.state = this.loadLocal();
    this.listeners = new Set();
    this.lastToastedSyncError = '';
    this.ui = {
      route: 'overview',
      selectedProjectId: null,
      portalProjectId: null,
      inboxContactId: this.state.contacts[0]?.id || null,
      inboxChannel: 'whatsapp',
      inboxFilter: 'all',
      outreachStageTab: '1st',
      replyVariation: 0,
      contactsNicheFilter: 'All',
      pipelineView: 'kanban',
      pipelineSort: 'newest',
      calendarMode: 'month',
      calendarCursor: todayIso(),
      calendarSelectedDate: todayIso(),
      clientsTab: 'current',
      financeTab: 'invoices',
      selectedInvoiceId: this.state.invoices[this.state.invoices.length - 1]?.id || null,
      selectedQuoteId: (this.state.quotes || [])[(this.state.quotes || []).length - 1]?.id || null,
      leadSorterTab: 'csv',
      mobileMenuOpen: false,
      activeTimer: null,
      syncState: this.state.supabase?.lastError ? 'error' : this.state.supabase?.connected ? 'synced' : 'idle',
      syncError: this.state.supabase?.lastError || '',
      syncWarning: '',
      syncSummary: this.state.supabase?.lastSyncSummary || '',
    };
    this.saveTimer = null;
  }

  loadLocal() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.contacts)) {
          const base = createEmptyState();
          return {
            ...base,
            ...parsed,
            company: { ...base.company, ...(parsed.company || {}) },
            supabase: { ...base.supabase, ...(parsed.supabase || {}) },
            quotes: Array.isArray(parsed.quotes) ? parsed.quotes : [],
          };
        }
      }
    } catch {
      // Fall through to clean empty production workspace
    }
    return createEmptyState();
  }

  async hydrateRemote({ silent = false } = {}) {
    let sb = this.state.supabase;

    // Auto-connect on Mobile, Tablet, or any new device using Vercel /api/config (SUPABASE_URL + SUPABASE_ANON_KEY)
    if (!sb?.url || !sb?.anonKey) {
      try {
        const cfgRes = await fetch('/api/config');
        if (cfgRes.ok) {
          const cfg = await cfgRes.json();
          if (cfg?.supabaseUrl && cfg?.supabaseAnonKey) {
            sb = {
              ...(sb || {}),
              url: cfg.supabaseUrl,
              anonKey: cfg.supabaseAnonKey,
            };
            this.state = {
              ...this.state,
              supabase: sb,
            };
            this.persistLocalOnly();
          }
        }
      } catch {
        // Offline or local-only mode; ignore
      }
    }

    if (!sb?.url || !sb?.anonKey) {
      // Local mode fallback: merge any newly submitted website inquiries persisted in /api/state
      try {
        const localRes = await fetch('/api/state');
        if (localRes.ok) {
          const payload = await localRes.json();
          const diskContacts = Array.isArray(payload?.state?.contacts) ? payload.state.contacts : [];
          const diskMeetings = Array.isArray(payload?.state?.meetings) ? payload.state.meetings : [];
          const diskLogs = Array.isArray(payload?.state?.automationLog) ? payload.state.automationLog : [];
          if (diskContacts.length || diskMeetings.length) {
            const existingIds = new Set((this.state.contacts || []).map((c) => c.id));
            const freshContacts = diskContacts.filter((c) => c?.id && !existingIds.has(c.id));
            const existingMeetingIds = new Set((this.state.meetings || []).map((m) => m.id));
            const freshMeetings = diskMeetings.filter((m) => m?.id && !existingMeetingIds.has(m.id));
            if (freshContacts.length || freshMeetings.length) {
              const existingLogIds = new Set((this.state.automationLog || []).map((l) => l.id));
              const freshLogs = diskLogs.filter((l) => l?.id && !existingLogIds.has(l.id));
              this.state = {
                ...this.state,
                contacts: [...freshContacts, ...(this.state.contacts || [])],
                meetings: [...freshMeetings, ...(this.state.meetings || [])],
                automationLog: [...freshLogs, ...(this.state.automationLog || [])].slice(0, 40),
              };
              this.persistLocalOnly();
              this.emit();
            }
          }
        }
      } catch {
        // Ignore offline
      }
      return;
    }

    const localCount = countWorkspaceRecords(this.state);
    const res = await loadWorkspaceFromSupabase(sb.url, sb.anonKey);

    if (!res.ok) {
      this.ui.syncState = 'error';
      this.ui.syncError = res.error;
      this.state = {
        ...this.state,
        supabase: { ...this.state.supabase, connected: false, lastError: res.error },
      };
      this.persistLocalOnly();
      this.emit();
      return;
    }

    const remoteCount = countWorkspaceRecords(res.state);
    const alreadySyncedBefore = Boolean(sb.connected && sb.lastSyncedAt);

    // Only push local records up automatically on a FIRST-TIME connect to an empty DB.
    // Once connected, Supabase is the source of truth (so deleting rows in Supabase or on another device stays deleted!).
    if ((!res.state || remoteCount === 0) && localCount > 0 && !alreadySyncedBefore) {
      await this.syncNow({ quiet: true });
      return;
    }

    if (res.state) {
      const base = createEmptyState();
      const summaryParts = [];
      if (res.state.contacts?.length) summaryParts.push(`${res.state.contacts.length} contacts`);
      if (res.state.clients?.length) summaryParts.push(`${res.state.clients.length} clients`);
      if (res.state.projects?.length) summaryParts.push(`${res.state.projects.length} projects`);
      if (res.state.quotes?.length) summaryParts.push(`${res.state.quotes.length} quotes`);
      if (res.state.invoices?.length) summaryParts.push(`${res.state.invoices.length} invoices`);
      const summary = summaryParts.length
        ? `Loaded from Supabase (${res.source === 'tables' ? 'SQL tables' : 'live sync'}): ${summaryParts.join(', ')}`
        : 'Synced with Supabase (0 records)';

      const merged = {
        ...base,
        ...res.state,
        company: { ...base.company, ...(res.state.company || {}) },
        quotes: Array.isArray(res.state.quotes) ? res.state.quotes : [],
        supabase: {
          ...base.supabase,
          ...sb,
          connected: true,
          lastError: '',
          lastSyncSummary: summary,
          lastSyncedAt: new Date().toISOString(),
        },
      };
      const check = runFourDayFollowUpCheck(merged);
      this.state = check.state;
      if (!this.ui.inboxContactId && this.state.contacts[0]) {
        this.ui.inboxContactId = this.state.contacts[0].id;
      }
      this.ui.syncState = 'synced';
      this.ui.syncError = '';
      this.ui.syncSummary = summary;
      this.persistLocalOnly();
      this.emit();

      if (!silent && localCount === 0 && remoteCount > 0) {
        showToast(summary);
      }
    }
  }

  /**
   * Smart connect: NEVER pushes an empty mobile/new-device state over an existing Supabase database.
   * Pulls from Supabase first if remote has records and this device is empty.
   */
  async connectAndSync(url, anonKey) {
    const localCount = countWorkspaceRecords(this.state);
    this.state = {
      ...this.state,
      supabase: {
        ...this.state.supabase,
        url,
        anonKey,
        connected: true,
        lastError: '',
      },
    };
    this.persistLocalOnly();

    const remoteRes = await loadWorkspaceFromSupabase(url, anonKey);
    if (!remoteRes.ok) {
      this.ui.syncState = 'error';
      this.ui.syncError = remoteRes.error;
      this.state = {
        ...this.state,
        supabase: { ...this.state.supabase, connected: false, lastError: remoteRes.error },
      };
      this.persistLocalOnly();
      this.emit();
      return { ok: false, error: remoteRes.error };
    }

    const remoteCount = countWorkspaceRecords(remoteRes.state);

    // If Supabase already has records and this device is empty (or has fewer records), PULL instead of overwriting!
    if (remoteRes.state && remoteCount > 0 && (localCount === 0 || remoteCount >= localCount)) {
      const base = createEmptyState();
      const summaryParts = [];
      if (remoteRes.state.contacts?.length) summaryParts.push(`${remoteRes.state.contacts.length} contacts`);
      if (remoteRes.state.clients?.length) summaryParts.push(`${remoteRes.state.clients.length} clients`);
      if (remoteRes.state.projects?.length) summaryParts.push(`${remoteRes.state.projects.length} projects`);
      if (remoteRes.state.quotes?.length) summaryParts.push(`${remoteRes.state.quotes.length} quotes`);
      if (remoteRes.state.invoices?.length) summaryParts.push(`${remoteRes.state.invoices.length} invoices`);
      const summary = `Loaded from Supabase: ${summaryParts.join(', ')}`;

      const merged = {
        ...base,
        ...remoteRes.state,
        company: { ...base.company, ...(remoteRes.state.company || {}) },
        quotes: Array.isArray(remoteRes.state.quotes) ? remoteRes.state.quotes : [],
        supabase: {
          ...base.supabase,
          url,
          anonKey,
          connected: true,
          lastError: '',
          lastSyncSummary: summary,
          lastSyncedAt: new Date().toISOString(),
        },
      };
      const check = runFourDayFollowUpCheck(merged);
      this.state = check.state;
      if (!this.ui.inboxContactId && this.state.contacts[0]) {
        this.ui.inboxContactId = this.state.contacts[0].id;
      }
      this.ui.syncState = 'synced';
      this.ui.syncError = '';
      this.ui.syncSummary = summary;
      this.persistLocalOnly();
      this.emit();

      if (remoteRes.source === 'tables') {
        await this.syncNow({ quiet: true });
      }
      return { ok: true, action: 'pulled', summary };
    }

    // Otherwise this device has newer/more data (or remote is empty) -> push local up to Supabase!
    const pushRes = await this.syncNow({ quiet: true });
    return { ...pushRes, action: 'pushed' };
  }

  async syncNow({ quiet = false } = {}) {
    const sb = this.state.supabase;
    if (!sb?.url || !sb?.anonKey) {
      return { ok: false, error: 'Enter and save your Supabase URL & Client Key first.' };
    }
    this.ui.syncState = 'syncing';
    const res = await saveWorkspaceToSupabase(sb.url, sb.anonKey, this.state);

    if (res.ok) {
      this.lastToastedSyncError = '';
      this.ui.syncState = 'synced';
      this.ui.syncError = '';
      this.ui.syncWarning = res.warning || '';
      this.ui.syncSummary = res.summary || 'Synced to Supabase';
      this.state = {
        ...this.state,
        supabase: {
          ...this.state.supabase,
          connected: true,
          lastError: '',
          lastSyncSummary: res.summary || 'Synced to Supabase',
          lastSyncedAt: res.syncedAt || new Date().toISOString(),
        },
      };
      this.persistLocalOnly();
      this.emit();
      return res;
    }

    this.ui.syncState = 'error';
    this.ui.syncError = res.error || 'Supabase sync failed.';
    this.state = {
      ...this.state,
      supabase: {
        ...this.state.supabase,
        connected: Boolean(res.snapshotOk),
        lastError: this.ui.syncError,
      },
    };
    this.persistLocalOnly();
    this.emit();

    if (!quiet && this.ui.syncError !== this.lastToastedSyncError) {
      this.lastToastedSyncError = this.ui.syncError;
      showToast(`Supabase save failed: ${this.ui.syncError}`, true);
    }
    return res;
  }

  persistLocalOnly() {
    try {
      const safeState = {
        ...this.state,
        leadSorterQueue: (this.state.leadSorterQueue || []).map((item) => ({
          ...item,
          previewDataUrl: null,
        })),
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(safeState));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }

  persist({ immediate = false } = {}) {
    this.persistLocalOnly();
    clearTimeout(this.saveTimer);
    const runSync = () => {
      const sb = this.state.supabase;
      if (sb?.url && sb?.anonKey) {
        this.syncNow({ quiet: false });
      }
    };
    if (immediate) {
      runSync();
    } else {
      this.saveTimer = setTimeout(runSync, 650);
    }
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    document.documentElement.setAttribute('data-theme', this.state.theme || 'dark');
    for (const fn of this.listeners) fn();
  }

  update(updater, options = {}) {
    const next = typeof updater === 'function' ? updater(this.state) : updater;
    this.state = next;
    this.persist(options);
    this.emit();
  }

  setUi(patch) {
    this.ui = { ...this.ui, ...patch };
    this.emit();
  }

  navigate(route, extraUi = {}) {
    this.ui = { ...this.ui, route, mobileMenuOpen: false, ...extraUi };
    if (route === 'portal' && extraUi.portalProjectId) {
      window.history.replaceState({}, '', `#portal/${extraUi.portalProjectId}`);
    } else {
      window.history.replaceState({}, '', `#${route}`);
    }
    this.emit();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  clearWorkspace() {
    const keepSb = this.state.supabase;
    const keepCompany = this.state.company;
    this.state = {
      ...createEmptyState(),
      company: keepCompany,
      supabase: keepSb,
    };
    this.ui.inboxContactId = null;
    this.ui.selectedProjectId = null;
    this.ui.selectedInvoiceId = null;
    this.ui.selectedQuoteId = null;
    this.persist({ immediate: true });
    this.emit();
  }
}

export const store = new BosStore();

export function showToast(message, isError = false) {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = 'toast';
  if (isError) {
    el.style.borderColor = 'var(--red)';
  }
  el.innerHTML = `<span style="color:${isError ? 'var(--red)' : 'var(--brand)'};font-weight:700">${isError ? '!' : '✓'}</span><span>${message}</span>`;
  root.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.2s ease';
    setTimeout(() => el.remove(), 220);
  }, isError ? 5200 : 2600);
}

export function copyText(text, label = 'Copied to clipboard') {
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).then(() => showToast(label)).catch(() => fallbackCopy(text, label));
  } else {
    fallbackCopy(text, label);
  }
}

function fallbackCopy(text, label) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    showToast(label);
  } catch {
    showToast('Unable to copy automatically — select & copy manually');
  }
  ta.remove();
}

export function openModal({ title, bodyHtml, footerHtml = '', wide = false, onMount }) {
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.innerHTML = `
    <div class="modal-backdrop" id="bos-modal-backdrop">
      <div class="modal-box ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">
        <div class="modal-head">
          <h3 class="card-title" style="font-size:15.5px">${title}</h3>
          <button class="btn btn-ghost btn-sm" id="bos-modal-close" aria-label="Close modal">✕</button>
        </div>
        <div class="modal-body">${bodyHtml}</div>
        ${footerHtml ? `<div class="modal-foot">${footerHtml}</div>` : ''}
      </div>
    </div>
  `;
  const close = () => {
    root.innerHTML = '';
  };
  root.querySelector('#bos-modal-close')?.addEventListener('click', close);
  root.querySelector('#bos-modal-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'bos-modal-backdrop') close();
  });
  if (typeof onMount === 'function') onMount(root, close);
}

export function closeModal() {
  const root = document.getElementById('modal-root');
  if (root) root.innerHTML = '';
}
