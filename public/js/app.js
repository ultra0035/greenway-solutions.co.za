// Greenway Solutions BOS — Main Application Router, Shell, Live Stopwatch Ticker & Theme Sync

import { esc, formatDuration } from './data.js';
import { computeAnalytics } from './engine.js';
import { GREENWAY_LOGO_SVG, icon } from './icons.js';
import { store } from './store.js';

import { renderOverview, bindOverview } from './views/overview.js';
import { renderLeadSorter, bindLeadSorter } from './views/leadSorter.js';
import { renderContacts, bindContacts } from './views/contacts.js';
import { renderInbox, bindInbox } from './views/inbox.js';
import { renderPipeline, bindPipeline } from './views/pipeline.js';
import { renderCalendar, bindCalendar } from './views/calendar.js';
import { renderClients, bindClients, renderClientPortal, bindClientPortal } from './views/clients.js';
import { renderFinance, bindFinance } from './views/finance.js';
import { renderAnalytics, bindAnalytics } from './views/analytics.js';
import { renderSettings, bindSettings } from './views/settings.js';

const ROUTE_META = {
  overview: { title: 'Command Overview', sub: 'Executive founder pulse', render: renderOverview, bind: bindOverview },
  'lead-sorter': { title: 'Lead Sorter Agent', sub: '100+ TikTok & Facebook screenshot batch sorter', render: renderLeadSorter, bind: bindLeadSorter },
  contacts: { title: 'Contacts CRM', sub: 'Saved leads, Save Date & listener watch', render: renderContacts, bind: bindContacts },
  inbox: { title: 'Listener Inbox', sub: 'Read-only WhatsApp + Hostking Email & 3-Reply Copilot', render: renderInbox, bind: bindInbox },
  pipeline: { title: 'Outreach Pipeline', sub: '9-stage Kanban & Won conversion', render: renderPipeline, bind: bindPipeline },
  calendar: { title: 'Meeting Calendar', sub: 'Month, Week & Agenda synced to Booked Meeting', render: renderCalendar, bind: bindCalendar },
  clients: { title: 'Clients & PM Suite', sub: 'Current/Old projects, Kanban, Time Tracker & Portals', render: renderClients, bind: bindClients },
  finance: { title: 'Retainers & Invoices', sub: 'ZAR Non-VAT Invoice Maker & Payments', render: renderFinance, bind: bindFinance },
  analytics: { title: 'Analytics', sub: 'Funnel conversion, channel rates & R1M VAT tracker', render: renderAnalytics, bind: bindAnalytics },
  settings: { title: 'Settings & Phase 2', sub: 'Brand, SA EFT banking & live API webhooks', render: renderSettings, bind: bindSettings },
};

function parseInitialRoute() {
  const hash = (window.location.hash || '').replace(/^#/, '');
  if (hash.startsWith('portal/')) {
    const pid = hash.slice('portal/'.length);
    if (pid) {
      store.ui.route = 'portal';
      store.ui.portalProjectId = pid;
      return;
    }
  }
  if (window.location.pathname.startsWith('/portal/')) {
    const pid = window.location.pathname.slice('/portal/'.length);
    if (pid) {
      store.ui.route = 'portal';
      store.ui.portalProjectId = pid;
      return;
    }
  }
  if (hash && ROUTE_META[hash]) {
    store.ui.route = hash;
  }
}

function renderApp() {
  const appEl = document.getElementById('app');
  if (!appEl) return;

  const { state, ui } = store;
  document.documentElement.setAttribute('data-theme', state.theme || 'dark');

  // Standalone Client-Facing Status Portal (Zero internal BOS chrome)
  if (ui.route === 'portal' && ui.portalProjectId) {
    appEl.innerHTML = renderClientPortal(ui.portalProjectId);
    bindClientPortal(appEl);
    return;
  }

  const routeKey = ROUTE_META[ui.route] ? ui.route : 'overview';
  const meta = ROUTE_META[routeKey];
  const stats = computeAnalytics(state);
  const queuedLeads = (state.leadSorterQueue || []).length;
  const activeProjects = state.projects.filter((p) => p.status === 'Current').length;

  const navGroups = [
    {
      label: 'Command',
      items: [{ id: 'overview', label: 'Overview', icon: 'home' }],
    },
    {
      label: 'Growth Engine',
      items: [
        { id: 'lead-sorter', label: 'Lead Sorter Agent', icon: 'sparkles', badge: queuedLeads || null, subtle: true },
        { id: 'contacts', label: 'Contacts', icon: 'users', badge: state.contacts.length, subtle: true },
        { id: 'inbox', label: 'Listener Inbox', icon: 'inbox', badge: stats.unreadTotal || null, subtle: false },
        { id: 'pipeline', label: 'Outreach Pipeline', icon: 'kanban' },
        { id: 'calendar', label: 'Calendar', icon: 'calendar' },
      ],
    },
    {
      label: 'Delivery & Finance',
      items: [
        { id: 'clients', label: 'Clients & Projects', icon: 'briefcase', badge: activeProjects, subtle: true },
        { id: 'finance', label: 'Retainers & Invoices', icon: 'receipt' },
        { id: 'analytics', label: 'Analytics', icon: 'chart' },
      ],
    },
    {
      label: 'System',
      items: [{ id: 'settings', label: 'Brand & Phase 2 APIs', icon: 'settings' }],
    },
  ];

  appEl.innerHTML = `
    <div class="bos-shell">
      <aside class="bos-sidebar ${ui.mobileMenuOpen ? 'open' : ''}">
        <div class="brand-header">
          <div class="brand-mark">${GREENWAY_LOGO_SVG}</div>
          <div style="min-width:0">
            <div class="brand-name truncate">${esc(state.company.name)}</div>
            <div class="brand-tag truncate">${esc(state.company.tagline)}</div>
          </div>
        </div>

        <nav class="nav-scroll" aria-label="BOS Navigation">
          ${navGroups.map((g) => `
            <div class="nav-group">
              <div class="nav-group-label">${esc(g.label)}</div>
              ${g.items.map((item) => `
                <button class="nav-item ${routeKey === item.id ? 'active' : ''}" data-nav="${item.id}">
                  ${icon(item.icon, 16)}
                  <span>${esc(item.label)}</span>
                  ${item.badge ? `<span class="nav-badge ${item.subtle ? 'subtle' : ''}">${item.badge}</span>` : ''}
                </button>
              `).join('')}
            </div>
          `).join('')}
        </nav>

        <div class="sidebar-footer">
          <div class="listener-pill" style="width:100%;justify-content:center">
            <span class="listener-dot"></span>
            <span>Listener: ${stats.listeningCount} Active</span>
          </div>
          <div class="text-xs text-muted mt-2" style="text-align:center">BOS v1 · Solo Founder · ZAR Non-VAT</div>
        </div>
      </aside>

      <div class="bos-main">
        <header class="bos-topbar">
          <div class="topbar-left">
            <button class="mobile-menu-btn" id="bos-menu-toggle" aria-label="Toggle navigation">${icon('menu', 18)}</button>
            <div style="min-width:0">
              <h1 class="topbar-title">${esc(meta.title)}</h1>
              <div class="topbar-sub">${esc(meta.sub)}</div>
            </div>
          </div>
          <div class="topbar-actions">
            ${ui.activeTimer ? `
              <button class="btn btn-sm btn-danger mono" id="topbar-timer-pill" title="Jump to active timer">
                ● ${formatDuration(Math.floor((Date.now() - ui.activeTimer.startedAt) / 1000))}
              </button>
            ` : ''}
            <button class="btn btn-sm" id="bos-theme-btn" title="Toggle Dark / Light Theme">
              ${state.theme === 'dark' ? icon('sun', 14) : icon('moon', 14)}
              <span>${state.theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>
          </div>
        </header>

        <main class="bos-content" id="bos-view-root">
          ${meta.render()}
        </main>
      </div>
    </div>
  `;

  // Global Shell Bindings
  appEl.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-nav');
      store.navigate(target, target === 'clients' ? { selectedProjectId: null } : {});
    });
  });

  appEl.querySelector('#bos-menu-toggle')?.addEventListener('click', () => {
    store.setUi({ mobileMenuOpen: !store.ui.mobileMenuOpen });
  });

  appEl.querySelector('#bos-theme-btn')?.addEventListener('click', () => {
    store.update((s) => ({ ...s, theme: s.theme === 'dark' ? 'light' : 'dark' }));
  });

  appEl.querySelector('#topbar-timer-pill')?.addEventListener('click', () => {
    if (store.ui.activeTimer) {
      store.navigate('clients', { selectedProjectId: store.ui.activeTimer.projectId });
    }
  });

  // Bind Current View
  const viewRoot = appEl.querySelector('#bos-view-root');
  if (viewRoot && typeof meta.bind === 'function') {
    meta.bind(viewRoot);
  }
}

// Live 1-second stopwatch update without full re-render
setInterval(() => {
  const timer = store.ui.activeTimer;
  if (!timer) return;
  const elapsed = Math.floor((Date.now() - timer.startedAt) / 1000);
  const pill = document.getElementById('topbar-timer-pill');
  if (pill) pill.textContent = `● ${formatDuration(elapsed)}`;
  const pmClock = document.getElementById('pm-live-clock');
  if (pmClock && store.ui.selectedProjectId === timer.projectId) {
    const project = store.state.projects.find((p) => p.id === timer.projectId);
    const logged = (project?.timeEntries || []).reduce((s, e) => s + (Number(e.durationSec) || 0), 0);
    pmClock.textContent = formatDuration(logged + elapsed);
  }
}, 1000);

parseInitialRoute();
store.subscribe(renderApp);
renderApp();
store.hydrateFromServer();
