// Greenway Solutions BOS Store — durable localStorage + optional server persistence + live timer + UI state

import { createSeedState } from './data.js';

const STORAGE_KEY = 'greenway_bos_state_v1';

class BosStore {
  constructor() {
    this.state = this.loadLocal();
    this.listeners = new Set();
    this.ui = {
      route: 'overview',
      selectedProjectId: null,
      portalProjectId: null,
      inboxContactId: this.state.contacts[0]?.id || null,
      inboxChannel: 'whatsapp',
      inboxFilter: 'all',
      replyVariation: 0,
      pipelineView: 'kanban',
      pipelineSort: 'newest',
      calendarMode: 'month',
      calendarCursor: '2026-11-28',
      calendarSelectedDate: '2026-11-28',
      clientsTab: 'current',
      financeTab: 'invoices',
      selectedInvoiceId: this.state.invoices[this.state.invoices.length - 1]?.id || null,
      leadSorterTab: 'screenshots',
      leadSorterInspectId: null,
      mobileMenuOpen: false,
      activeTimer: null, // { projectId, taskTitle, startedAt }
    };
    this.saveTimer = null;
  }

  loadLocal() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.contacts)) {
          return parsed;
        }
      }
    } catch {
      // Fallback to seed state
    }
    return createSeedState();
  }

  async hydrateFromServer() {
    try {
      const res = await fetch('/api/state');
      if (!res.ok) return;
      const data = await res.json();
      if (data?.exists && data.state && Array.isArray(data.state.contacts)) {
        // Only adopt server state if localStorage was empty
        if (!window.localStorage.getItem(STORAGE_KEY)) {
          this.state = data.state;
          this.persistLocalOnly();
          this.emit();
        }
      }
    } catch {
      // Standalone HTML preview mode has no backend; localStorage handles everything seamlessly
    }
  }

  persistLocalOnly() {
    try {
      // Strip large previewDataUrl strings from leadSorterQueue before persisting to localStorage
      const safeState = {
        ...this.state,
        leadSorterQueue: (this.state.leadSorterQueue || []).map((item) => ({
          ...item,
          previewDataUrl: null,
        })),
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(safeState));
    } catch {
      // Ignore quota errors gracefully
    }
  }

  persist() {
    this.persistLocalOnly();
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      fetch('/api/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...this.state,
          leadSorterQueue: (this.state.leadSorterQueue || []).map((i) => ({ ...i, previewDataUrl: null })),
        }),
      }).catch(() => {});
    }, 600);
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    document.documentElement.setAttribute('data-theme', this.state.theme || 'dark');
    for (const fn of this.listeners) fn();
  }

  update(updater) {
    const next = typeof updater === 'function' ? updater(this.state) : updater;
    this.state = next;
    this.persist();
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

  resetDemo() {
    this.state = createSeedState();
    this.ui.inboxContactId = this.state.contacts[0]?.id || null;
    this.ui.selectedInvoiceId = this.state.invoices[this.state.invoices.length - 1]?.id || null;
    this.persist();
    this.emit();
  }
}

export const store = new BosStore();

export function showToast(message) {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<span style="color:var(--brand);font-weight:700">✓</span><span>${message}</span>`;
  root.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.2s ease';
    setTimeout(() => el.remove(), 220);
  }, 2600);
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
