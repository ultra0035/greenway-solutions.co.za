// Greenway Solutions BOS — Production Application Router, Shell, Stopwatch Ticker & Supabase Hydration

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
  overview: { title: 'Command Overview', sub: 'Founder pulse, 4-day follow-up advice & niche summary', render: renderOverview, bind: bindOverview },
  'lead-sorter': { title: 'Lead Sorter Agent', sub: 'Google Maps CSV importer & TikTok/Facebook screenshot sorter', render: renderLeadSorter, bind: bindLeadSorter },
  contacts: { title: 'Contacts CRM', sub: 'Scraped leads, locations, reviews & niche filters', render: renderContacts, bind: bindContacts },
  inbox: { title: 'Outreach Prep Desk', sub: 'Personalized 1st, 2nd & 3rd outreach messages & reply helper', render: renderInbox, bind: bindInbox },
  pipeline: { title: 'Outreach Pipeline', sub: 'Manual 11-stage Kanban & Offer-stage ZAR pricing', render: renderPipeline, bind: bindPipeline },
  calendar: { title: 'Meeting Calendar', sub: 'Month Grid, Week & Agenda synced to Booked Meeting', render: renderCalendar, bind: bindCalendar },
  clients: { title: 'Clients & PM Suite', sub: 'Once-Off Staged Projects, Monthly Retainers, Kanban & Portals', render: renderClients, bind: bindClients },
  finance: { title: 'Quotes, Retainers & Invoices', sub: 'Client Pricing Quotes, ZAR Non-VAT Invoices & Monthly Retainers', render: renderFinance, bind: bindFinance },
  analytics: { title: 'Analytics', sub: 'Manual stage funnel, 4-day advice, niche stats & R1M VAT tracker', render: renderAnalytics, bind: bindAnalytics },
  settings: { title: 'Supabase & Brand', sub: 'Database connection, SA EFT banking & backups', render: renderSettings, bind: bindSettings },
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
  const sbError = Boolean(ui.syncError || state.supabase?.lastError);
  const sbLive = Boolean(state.supabase?.connected && state.supabase?.url && !sbError);

  const navGroups = [
    {
      label: 'Command',
      items: [{ id: 'overview', label: 'Overview', icon: 'home' }],
    },
    {
      label: 'Growth Engine',
      items: [
        { id: 'lead-sorter', label: 'Lead Sorter Agent', icon: 'sparkles', badge: queuedLeads || null, subtle: true },
        { id: 'contacts', label: 'Contacts', icon: 'users', badge: state.contacts.length || null, subtle: true },
        { id: 'inbox', label: 'Outreach & Replies', icon: 'inbox', badge: stats.unsentCount || null, subtle: false },
        { id: 'pipeline', label: 'Outreach Pipeline', icon: 'kanban' },
        { id: 'calendar', label: 'Calendar', icon: 'calendar' },
      ],
    },
    {
      label: 'Delivery & Finance',
      items: [
        { id: 'clients', label: 'Clients & Projects', icon: 'briefcase', badge: activeProjects || null, subtle: true },
        { id: 'finance', label: 'Quotes & Invoices', icon: 'receipt' },
        { id: 'analytics', label: 'Analytics', icon: 'chart' },
      ],
    },
    {
      label: 'System',
      items: [{ id: 'settings', label: 'Supabase & Settings', icon: 'settings' }],
    },
  ];

  appEl.innerHTML = `
    <div class="bos-shell">
      <div class="sidebar-backdrop ${ui.mobileMenuOpen ? 'open' : ''}" id="bos-sidebar-backdrop" aria-hidden="true"></div>

      <aside class="bos-sidebar ${ui.mobileMenuOpen ? 'open' : ''}">
        <div class="brand-header">
          <div class="brand-mark">${GREENWAY_LOGO_SVG}</div>
          <div style="min-width:0;flex:1">
            <div class="brand-name truncate">${esc(state.company.name)}</div>
            <div class="brand-tag truncate">${esc(state.company.tagline)}</div>
          </div>
          <button class="sidebar-close-btn" id="bos-sidebar-close" aria-label="Close navigation">✕</button>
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
          <button class="listener-pill" data-nav="settings" style="width:100%;justify-content:center;cursor:pointer;${sbError ? 'border-color:var(--red);color:var(--red);background:var(--red-soft)' : ''}">
            <span class="listener-dot" style="${sbError ? 'background:var(--red);box-shadow:none' : ''}"></span>
            <span>${sbError ? 'Sync Error · View' : sbLive ? 'Supabase Connected' : 'Local Mode · Connect DB'}</span>
          </button>
          <div class="text-xs text-muted mt-2" style="text-align:center">BOS v4 Production · ZAR Non-VAT</div>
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
              <button class="btn btn-sm btn-danger mono" id="topbar-timer-pill">
                ● ${formatDuration(Math.floor((Date.now() - ui.activeTimer.startedAt) / 1000))}
              </button>
            ` : ''}
            <button class="btn btn-sm" id="bos-theme-btn">
              ${state.theme === 'dark' ? icon('sun', 14) : icon('moon', 14)}
              <span>${state.theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>
          </div>
        </header>

        <main class="bos-content" id="bos-view-root">
          ${meta.render()}
        </main>
      </div>

      <!-- Mobile-Only Bottom Quick Navigation Bar (hidden on desktop/tablet > 640px) -->
      <nav class="mobile-bottom-nav" aria-label="Mobile Quick Navigation">
        <button class="mobile-tab ${routeKey === 'overview' ? 'active' : ''}" data-nav="overview">
          ${icon('home', 18)}
          <span>Home</span>
        </button>
        <button class="mobile-tab ${routeKey === 'inbox' ? 'active' : ''}" data-nav="inbox">
          ${icon('inbox', 18)}
          <span>Outreach</span>
          ${stats.unsentCount ? `<span class="mobile-tab-dot">${stats.unsentCount}</span>` : ''}
        </button>
        <button class="mobile-tab ${routeKey === 'pipeline' ? 'active' : ''}" data-nav="pipeline">
          ${icon('kanban', 18)}
          <span>Pipeline</span>
        </button>
        <button class="mobile-tab ${routeKey === 'calendar' ? 'active' : ''}" data-nav="calendar">
          ${icon('calendar', 18)}
          <span>Calendar</span>
        </button>
        <button class="mobile-tab ${routeKey === 'clients' ? 'active' : ''}" data-nav="clients">
          ${icon('briefcase', 18)}
          <span>Projects</span>
        </button>
      </nav>
    </div>
  `;

  appEl.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-nav');
      store.navigate(target, target === 'clients' ? { selectedProjectId: null } : {});
    });
  });

  appEl.querySelector('#bos-menu-toggle')?.addEventListener('click', () => {
    store.setUi({ mobileMenuOpen: !store.ui.mobileMenuOpen });
  });

  appEl.querySelector('#bos-sidebar-backdrop')?.addEventListener('click', () => {
    store.setUi({ mobileMenuOpen: false });
  });

  appEl.querySelector('#bos-sidebar-close')?.addEventListener('click', () => {
    store.setUi({ mobileMenuOpen: false });
  });

  appEl.querySelector('#bos-theme-btn')?.addEventListener('click', () => {
    store.update((s) => ({ ...s, theme: s.theme === 'dark' ? 'light' : 'dark' }));
  });

  appEl.querySelector('#topbar-timer-pill')?.addEventListener('click', () => {
    if (store.ui.activeTimer) {
      store.navigate('clients', { selectedProjectId: store.ui.activeTimer.projectId });
    }
  });

  const viewRoot = appEl.querySelector('#bos-view-root');
  if (viewRoot && typeof meta.bind === 'function') {
    meta.bind(viewRoot);
  }
}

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
store.hydrateRemote();

// Keep mobile & desktop automatically up to date when returning to the app tab
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (store.state.supabase?.url && store.state.supabase?.anonKey) {
    store.hydrateRemote({ silent: true });
  }
});
