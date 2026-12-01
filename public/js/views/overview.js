// Founder Command Overview — Clean Production Pulse (Zero Demo Data, Zero External Messaging APIs)

import { esc, formatZar, formatDate, formatTimeShort, stageBadgeClass } from '../data.js';
import { computeAnalytics } from '../engine.js';
import { icon } from '../icons.js';
import { store, showToast } from '../store.js';

export function renderOverview() {
  const { state } = store;
  const stats = computeAnalytics(state);
  const unsentMsgs = state.messages.filter((m) => m.status === 'unsent');
  const upcomingMeetings = [...state.meetings]
    .filter((m) => m.status === 'Scheduled')
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
    .slice(0, 4);
  const currentProjects = state.projects.filter((p) => p.status === 'Current');

  return `
    <div class="flex items-center justify-between flex-wrap gap-3 mb-4">
      <div>
        <h2 style="margin:0;font-size:21px;font-weight:750;letter-spacing:-0.025em">Founder Command Center</h2>
        <p class="text-muted text-sm" style="margin:3px 0 0">Greenway Solutions — Bringing ideas to life. Manual outreach, 4-day follow-ups, structured ZAR projects & Supabase sync.</p>
      </div>
      <div class="flex flex-wrap gap-2">
        <button class="btn btn-primary" data-go="lead-sorter">${icon('sparkles')} Lead Sorter</button>
        <button class="btn" data-go="inbox">${icon('inbox')} Outreach Desk ${stats.unsentCount ? `<span class="badge badge-amber">${stats.unsentCount} unsent</span>` : ''}</button>
        <button class="btn" data-go="clients">${icon('briefcase')} New Project</button>
        <button class="btn" data-go="finance" data-tab="maker">${icon('receipt')} New ZAR Invoice</button>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label"><span>Priced Offers & Meetings</span><span class="badge badge-sky">${state.contacts.filter((c) => c.stage !== 'Won' && c.stage !== 'Lost / Ghosted').length} open</span></div>
        <div class="kpi-value">${formatZar(stats.offerStageZar)}</div>
        <div class="kpi-meta">Win rate <span class="mono font-semibold">${stats.winRatePct}%</span> · ${stats.wonCount} won</div>
      </div>

      <div class="kpi-card">
        <div class="kpi-label"><span>Monthly Retainers (MRR)</span><span class="badge badge-brand">${stats.activeRetainerCount} active</span></div>
        <div class="kpi-value">${formatZar(stats.mrrZar)}<span class="text-muted text-xs" style="font-weight:500">/mo</span></div>
        <div class="kpi-meta">${currentProjects.length} active client project(s)</div>
      </div>

      <div class="kpi-card">
        <div class="kpi-label"><span>Collected Income (ZAR)</span><span class="badge">No VAT</span></div>
        <div class="kpi-value">${formatZar(stats.collectedZar)}</div>
        <div class="progress-track mt-2"><div class="progress-fill" style="width:${stats.vatThresholdPct}%"></div></div>
        <div class="kpi-meta text-xs">${stats.vatThresholdPct}% of R1,000,000 SA VAT threshold</div>
      </div>

      <div class="kpi-card">
        <div class="kpi-label"><span>4-Day Unsent Follow-Ups</span><span class="badge badge-amber">Queue</span></div>
        <div class="kpi-value">${stats.unsentCount}</div>
        <div class="kpi-meta">Prepared after 4 days of no reply</div>
      </div>
    </div>

    <div class="grid-main-side mb-4">
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Action Queue — Unsent 4-Day Follow-Ups</h3>
            <p class="card-subtitle">Leads auto-moved after 4 days of silence. Copy, send manually, and click Mark as Sent.</p>
          </div>
          <button class="btn btn-sm" data-go="inbox">Open Outreach Desk</button>
        </div>
        ${unsentMsgs.length ? `
          <div class="flex-col gap-2">
            ${unsentMsgs.map((m) => {
              const c = state.contacts.find((x) => x.id === m.contactId);
              if (!c) return '';
              return `
                <div class="flex items-center justify-between gap-3" style="padding:11px 12px;border-radius:10px;background:var(--surface-elevated);border:1px solid var(--border)">
                  <div style="min-width:0;flex:1">
                    <div class="flex items-center gap-2 flex-wrap">
                      <span class="font-semibold">${esc(c.company)}</span>
                      <span class="text-muted text-xs">${esc(c.name)}</span>
                      <span class="badge ${stageBadgeClass(c.stage)}">${esc(c.stage)}</span>
                      <span class="badge badge-amber">UNSENT</span>
                    </div>
                    <div class="text-secondary text-sm truncate mt-2">${esc(m.body)}</div>
                  </div>
                  <button class="btn btn-primary btn-sm" data-open-inbox="${esc(c.id)}" data-open-ch="${esc(m.channel)}">Send & Mark Sent →</button>
                </div>
              `;
            }).join('')}
          </div>
        ` : `
          <div class="text-muted text-sm" style="padding:18px 0">
            ${state.contacts.length
              ? 'All caught up — no unsent 4-day follow-ups pending right now.'
              : 'Welcome to your clean production BOS! Start by adding leads in <strong>Contacts</strong> or <strong>Lead Sorter</strong>, or connect your <strong>Supabase</strong> database in Settings.'}
          </div>
        `}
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
        ` : `<div class="text-muted text-sm" style="padding:16px 0">No meetings scheduled yet.</div>`}
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">9-Stage Sales Pipeline Snapshot</h3>
            <p class="card-subtitle">Manual outreach progression (ZAR values entered at Offer stage)</p>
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
            <h3 class="card-title">Recent Activity & Follow-Up Log</h3>
            <p class="card-subtitle">Manual sends, customer replies & 4-day follow-up transitions</p>
          </div>
          <div class="flex items-center gap-2">
            ${(state.automationLog || []).length ? `<button class="btn btn-xs btn-danger" id="ov-clear-logs">Clear Logs</button>` : ''}
            <span class="badge ${state.supabase?.connected ? 'badge-brand' : ''}">${state.supabase?.connected ? 'Supabase Live' : 'Local Ready'}</span>
          </div>
        </div>
        <div class="flex-col gap-2">
          ${(state.automationLog || []).slice(0, 8).map((log, idx) => `
            <div class="flex items-center justify-between gap-2" style="padding:9px 11px;border-radius:8px;background:var(--bg-subtle);border:1px solid var(--border)">
              <div class="text-sm" style="flex:1;min-width:0">${esc(log.text)}</div>
              <div class="flex items-center gap-2" style="flex-shrink:0">
                <div class="mono text-xs text-muted">${formatTimeShort(log.timestamp)}</div>
                <button class="btn btn-xs btn-ghost" data-del-log="${esc(log.id || String(idx))}" title="Delete activity log" style="padding:1px 5px;min-height:auto;color:var(--red)">✕</button>
              </div>
            </div>
          `).join('') || `<div class="text-muted text-sm" style="padding:16px 0">Activity will appear here as you log outreach, replies, and invoices.</div>`}
        </div>
        <div class="flex items-center justify-between mt-3" style="border-top:1px solid var(--border);padding-top:10px">
          <span class="text-xs text-muted">Pending: <strong class="mono">${formatZar(stats.pendingZar)}</strong> · Overdue: <strong class="mono" style="color:var(--red)">${formatZar(stats.overdueZar)}</strong></span>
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
      if (target === 'finance' && tab) store.navigate('finance', { financeTab: tab });
      else store.navigate(target);
    });
  });

  root.querySelectorAll('[data-open-inbox]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.navigate('inbox', {
        inboxContactId: btn.getAttribute('data-open-inbox'),
        inboxChannel: btn.getAttribute('data-open-ch') || 'whatsapp',
      });
    });
  });

  root.querySelector('#ov-clear-logs')?.addEventListener('click', () => {
    store.update((s) => ({ ...s, automationLog: [] }));
    showToast('All activity logs deleted (syncing to Supabase)');
  });

  root.querySelectorAll('[data-del-log]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.getAttribute('data-del-log');
      store.update((s) => ({
        ...s,
        automationLog: (s.automationLog || []).filter((lg, idx) => String(lg.id || idx) !== key),
      }));
      showToast('Activity log removed (syncing to Supabase)');
    });
  });
}
