// Founder Command Overview — KPIs, Action Queue, Listener Activity, Mini 9-Stage Funnel

import { esc, formatZar, formatDate, formatTimeShort, stageBadgeClass, SA_VAT_THRESHOLD_ZAR } from '../data.js';
import { computeAnalytics } from '../engine.js';
import { icon } from '../icons.js';
import { store } from '../store.js';

export function renderOverview() {
  const { state } = store;
  const stats = computeAnalytics(state);
  const unreadContacts = state.contacts.filter((c) => (c.unreadCount || 0) > 0);
  const upcomingMeetings = [...state.meetings]
    .filter((m) => m.status === 'Scheduled')
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
    .slice(0, 4);

  const currentProjects = state.projects.filter((p) => p.status === 'Current');

  return `
    <div class="flex items-center justify-between flex-wrap gap-3 mb-4">
      <div>
        <h2 style="margin:0;font-size:21px;font-weight:750;letter-spacing:-0.025em">Founder Command Center</h2>
        <p class="text-muted text-sm" style="margin:3px 0 0">Greenway Solutions — Bringing ideas to life. Everything listening, sorted, and ready.</p>
      </div>
      <div class="flex flex-wrap gap-2">
        <button class="btn btn-primary" data-go="lead-sorter">${icon('sparkles')} Drop Screenshots to Lead Sorter</button>
        <button class="btn" data-go="inbox">${icon('inbox')} Open Listener Inbox ${stats.unreadTotal ? `<span class="badge badge-brand">${stats.unreadTotal}</span>` : ''}</button>
        <button class="btn" data-go="finance" data-tab="maker">${icon('receipt')} New ZAR Invoice</button>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label"><span>Active Pipeline</span><span class="badge badge-sky">${state.contacts.filter((c) => c.stage !== 'Won' && c.stage !== 'Lost / Ghosted').length} open</span></div>
        <div class="kpi-value">${formatZar(stats.activePipelineZar)}</div>
        <div class="kpi-meta">Win rate <span class="mono font-semibold">${stats.winRatePct}%</span> · ${stats.wonCount} won deals</div>
      </div>

      <div class="kpi-card">
        <div class="kpi-label"><span>Monthly Retainers (MRR)</span><span class="badge badge-brand">${state.retainers.filter((r) => r.status === 'Active').length} active</span></div>
        <div class="kpi-value">${formatZar(stats.mrrZar)}<span class="text-muted text-xs" style="font-weight:500">/mo</span></div>
        <div class="kpi-meta">${currentProjects.length} active client projects in flight</div>
      </div>

      <div class="kpi-card">
        <div class="kpi-label"><span>Collected Income (ZAR)</span><span class="badge">No VAT</span></div>
        <div class="kpi-value">${formatZar(stats.collectedZar)}</div>
        <div class="progress-track mt-2"><div class="progress-fill" style="width:${stats.vatThresholdPct}%"></div></div>
        <div class="kpi-meta text-xs">${stats.vatThresholdPct}% of R1,000,000 SA VAT threshold</div>
      </div>

      <div class="kpi-card">
        <div class="kpi-label"><span>Read-Only Listener</span><span class="badge badge-brand">${stats.listeningCount} watched</span></div>
        <div class="kpi-value">${stats.unreadTotal} <span class="text-muted" style="font-size:14px;font-weight:500">replies waiting</span></div>
        <div class="kpi-meta">WhatsApp API + Hostking Email · Zero auto-send</div>
      </div>
    </div>

    <div class="grid-main-side mb-4">
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Action Queue — Replies Ready to Copy & Send</h3>
            <p class="card-subtitle">Listener detected inbound replies. Open any lead to copy one of 3 prepared replies to your phone.</p>
          </div>
          <button class="btn btn-sm" data-go="inbox">View All</button>
        </div>
        ${unreadContacts.length ? `
          <div class="flex-col gap-2">
            ${unreadContacts.map((c) => {
              const lastMsg = [...state.messages].reverse().find((m) => m.contactId === c.id);
              return `
                <div class="flex items-center justify-between gap-3" style="padding:11px 12px;border-radius:10px;background:var(--surface-elevated);border:1px solid var(--border)">
                  <div style="min-width:0;flex:1">
                    <div class="flex items-center gap-2 flex-wrap">
                      <span class="font-semibold">${esc(c.company)}</span>
                      <span class="text-muted text-xs">${esc(c.name)}</span>
                      <span class="badge ${stageBadgeClass(c.stage)}">${esc(c.stage)}</span>
                      <span class="badge badge-brand">${c.unreadCount} new</span>
                    </div>
                    <div class="text-secondary text-sm truncate mt-2">${lastMsg ? esc(lastMsg.body) : 'Ready for 3 prepared replies'}</div>
                  </div>
                  <button class="btn btn-primary btn-sm" data-open-inbox="${esc(c.id)}">3 Replies →</button>
                </div>
              `;
            }).join('')}
          </div>
        ` : `<div class="text-muted text-sm" style="padding:18px 0">Inbox zero — all detected replies have been reviewed.</div>`}
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Upcoming Meetings</h3>
            <p class="card-subtitle">Booked discovery calls & client check-ins</p>
          </div>
          <button class="btn btn-sm" data-go="calendar">Calendar</button>
        </div>
        ${upcomingMeetings.length ? `
          <div class="flex-col gap-2">
            ${upcomingMeetings.map((m) => {
              const contact = state.contacts.find((c) => c.id === m.contactId);
              return `
                <div class="flex items-center justify-between gap-2" style="padding:10px 12px;border-radius:9px;background:var(--surface-elevated);border:1px solid var(--border)">
                  <div style="min-width:0">
                    <div class="font-semibold text-sm truncate">${esc(m.title)}</div>
                    <div class="text-xs text-muted">${formatDate(m.date)} · <span class="mono">${esc(m.time)}</span> · ${esc(m.channel)}${contact ? ` · ${esc(contact.name)}` : ''}</div>
                  </div>
                  <span class="badge badge-sky">${m.durationMin}m</span>
                </div>
              `;
            }).join('')}
          </div>
        ` : `<div class="text-muted text-sm">No meetings scheduled yet.</div>`}
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">9-Stage Sales Pipeline Snapshot</h3>
            <p class="card-subtitle">Full outreach funnel from 1st Outreach to Won</p>
          </div>
          <button class="btn btn-sm" data-go="pipeline">Open Kanban</button>
        </div>
        <div class="flex-col gap-2">
          ${stats.stageCounts.map((s) => {
            const pct = state.contacts.length ? Math.round((s.count / state.contacts.length) * 100) : 0;
            return `
              <div class="flex items-center gap-3">
                <div style="width:128px;font-size:12.5px" class="truncate">${esc(s.stage)}</div>
                <div class="progress-track" style="flex:1"><div class="progress-fill ${s.stage === 'Lost / Ghosted' ? 'red' : s.stage === 'Booked Meeting' || s.stage === 'Offer' ? 'sky' : ''}" style="width:${Math.max(pct, s.count ? 8 : 0)}%"></div></div>
                <div class="mono text-xs" style="width:28px;text-align:right">${s.count}</div>
                <div class="mono text-xs text-muted" style="width:86px;text-align:right">${s.valueZar > 0 ? formatZar(s.valueZar) : '—'}</div>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Live Listener & In-App Automation Feed</h3>
            <p class="card-subtitle">Every auto-detected WhatsApp & Hostking Email transition</p>
          </div>
          <span class="badge badge-brand">${icon('radio', 12)} Read-Only</span>
        </div>
        <div class="flex-col gap-2">
          ${(state.automationLog || []).slice(0, 6).map((log) => `
            <div class="flex items-center justify-between gap-3" style="padding:9px 11px;border-radius:8px;background:var(--bg-subtle);border:1px solid var(--border)">
              <div class="text-sm">${esc(log.text)}</div>
              <div class="mono text-xs text-muted" style="flex-shrink:0">${formatTimeShort(log.timestamp)}</div>
            </div>
          `).join('')}
        </div>
        <div class="flex items-center justify-between mt-3 pt-2" style="border-top:1px solid var(--border);padding-top:10px">
          <span class="text-xs text-muted">Outstanding: <strong class="mono">${formatZar(stats.pendingZar)}</strong> · Overdue: <strong class="mono" style="color:var(--red)">${formatZar(stats.overdueZar)}</strong></span>
          <button class="btn btn-xs" data-go="analytics">Full Analytics →</button>
        </div>
      </div>
    </div>
  `;
}

export function bindOverview(root) {
  root.querySelectorAll('[data-go]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-go');
      const tab = btn.getAttribute('data-tab');
      if (target === 'finance' && tab) {
        store.navigate('finance', { financeTab: tab });
      } else {
        store.navigate(target);
      }
    });
  });

  root.querySelectorAll('[data-open-inbox]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const contactId = btn.getAttribute('data-open-inbox');
      const c = store.state.contacts.find((x) => x.id === contactId);
      const targetChannel = c && (c.unreadEmail || 0) > 0 && !(c.unreadWhatsapp > 0) ? 'email' : 'whatsapp';
      store.navigate('inbox', { inboxContactId: contactId, inboxChannel: targetChannel });
    });
  });
}
