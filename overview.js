// Founder Command Overview — Manual Stage Tracking, Actionable Advice (4d+ Follow-Ups), Industry Niche Pills & 11-Stage Pipeline Pulse

import { esc, formatZar, formatDate, formatTimeShort, stageBadgeClass } from '../data.js';
import { computeAnalytics } from '../engine.js';
import { icon } from '../icons.js';
import { store, copyText, showToast } from '../store.js';

export function renderOverview() {
  const { state } = store;
  const stats = computeAnalytics(state);
  const upcomingMeetings = [...(state.meetings || [])]
    .filter((m) => m.status === 'Scheduled')
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
    .slice(0, 4);
  const currentProjects = (state.projects || []).filter((p) => p.status === 'Current');
  const wip = stats.wipStatus || { activeBuilds: 0, cap: 3, atCap: false, overCap: false };
  const dg = stats.dealerGate || { conversations: 0, paidOrSprint: 0, targetConvos: 10, targetPaid: 3, unlocked: false };
  const tripwires = stats.activeTripwires || [];

  return `
    <div class="flex items-center justify-between flex-wrap gap-3 mb-4">
      <div>
        <h2 style="margin:0;font-size:21px;font-weight:750;letter-spacing:-0.025em">Founder Command Center</h2>
        <p class="text-muted text-sm" style="margin:3px 0 0">Greenway Solutions — Execution Plan v2 (<strong>40% Tombstones · 35% DMS · 25% FMS</strong> · 15–20/day Mon–Fri).</p>
      </div>
      <div class="flex flex-wrap gap-2">
        <button class="btn" id="ov-copy-daily-dump">${icon('copy', 13)} Copy Daily Dump</button>
        <button class="btn btn-primary" data-go="lead-sorter">${icon('sparkles')} Import Maps CSV</button>
        <button class="btn" data-go="inbox">${icon('inbox')} Outreach Desk ${stats.dueTotalCount ? `<span class="badge badge-amber">${stats.dueTotalCount} due 4d+</span>` : ''}</button>
        <button class="btn" data-go="pipeline">${icon('kanban')} 11-Stage Pipeline</button>
      </div>
    </div>

    <!-- Compact Execution Plan Pulse Strip -->
    <div class="card card-tight mb-4" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
      <div class="flex items-center gap-2 flex-wrap">
        <span class="badge ${wip.overCap ? 'badge-red' : wip.atCap ? 'badge-amber' : 'badge-brand'} mono">WIP ${wip.activeBuilds}/${wip.cap} Builds</span>
        <span class="badge ${dg.unlocked ? 'badge-brand' : 'badge-sky'} mono">Dealer Gate: ${dg.conversations}/${dg.targetConvos} convos · ${dg.paidOrSprint}/${dg.targetPaid} paid</span>
        ${stats.ltcvSummary ? `<span class="badge badge-brand mono">12m LTCV: ${formatZar(stats.ltcvSummary.blended12mLtcvZar)}</span>` : ''}
        ${stats.ltcvSummary ? `<span class="badge badge-amber mono">#4 Upsell: ${stats.ltcvSummary.upsellAcceptedCount}/${stats.ltcvSummary.upsellPitchedCount}</span>` : ''}
        <span class="badge ${tripwires.length ? 'badge-red' : 'badge-brand'}">${tripwires.length ? `⚠ ${tripwires.length} Tripwire${tripwires.length === 1 ? '' : 's'} Active` : '✓ 0 Tripwires Active'}</span>
        ${stats.optedOutCount ? `<span class="badge badge-amber mono">${stats.optedOutCount} DNC Opt-Out</span>` : ''}
      </div>
      <button class="btn btn-xs" data-go="analytics">Open 6-Dials &amp; LTCV →</button>
    </div>

    <!-- Manual Outreach & Revenue KPIs (No WhatsApp/Email API Response-Rate Clutter) -->
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label"><span>Uncontacted Ready</span><span class="badge badge-sky">${state.contacts.length} total</span></div>
        <div class="kpi-value">${stats.uncontactedCount}</div>
        <div class="kpi-meta">${stats.contactedCount} contacted · ${stats.inOutreachCount} in outreach</div>
      </div>

      <div class="kpi-card">
        <div class="kpi-label"><span>Due for Follow-Up (4d+)</span><span class="badge badge-amber">Advice</span></div>
        <div class="kpi-value">${stats.dueTotalCount}</div>
        <div class="kpi-meta">${stats.due2ndCount} for 2nd Outreach · ${stats.due3rdCount} for 3rd</div>
      </div>

      <div class="kpi-card">
        <div class="kpi-label"><span>Manual Reply Rate</span><span class="badge badge-brand">${stats.repliedCount} Replied+</span></div>
        <div class="kpi-value">${stats.manualReplyRatePct}%</div>
        <div class="kpi-meta">Win rate <span class="mono font-semibold">${stats.winRatePct}%</span> · ${stats.wonCount} won</div>
      </div>

      <div class="kpi-card">
        <div class="kpi-label"><span>Collected Income (ZAR)</span><span class="badge">MRR ${formatZar(stats.mrrZar)}</span></div>
        <div class="kpi-value">${formatZar(stats.collectedZar)}</div>
        <div class="progress-track mt-2"><div class="progress-fill" style="width:${stats.vatThresholdPct}%"></div></div>
        <div class="kpi-meta text-xs">${stats.vatThresholdPct}% of R1M VAT threshold · ${currentProjects.length} active project(s)</div>
      </div>
    </div>

    <!-- Industry / Niche Summary Pills (Clickable to Filter Contacts CRM) -->
    <div class="card mb-4">
      <div class="card-header" style="margin-bottom:10px">
        <div>
          <h3 class="card-title">Company Niches & Industries</h3>
          <p class="card-subtitle">Click any niche badge to view those leads in Contacts CRM</p>
        </div>
        <button class="btn btn-xs" data-go="analytics">Full Niche Breakdown →</button>
      </div>
      ${stats.nicheStats.length ? `
        <div class="flex flex-wrap gap-2">
          ${stats.nicheStats.map((n) => `
            <button class="niche-pill" data-niche-jump="${esc(n.niche)}" title="${n.uncontacted} uncontacted · ${n.replied} replied · ${n.won} won">
              <span>${esc(n.niche)}</span>
              <span class="niche-pill-count">${n.total}</span>
            </button>
          `).join('')}
        </div>
      ` : `
        <div class="text-muted text-sm">Import a Google Maps CSV in <strong>Lead Sorter</strong> to see your niche breakdown automatically (e.g. Laundromat · 6, Dog Groomer · 10, Plumber · 38).</div>
      `}
    </div>

    <div class="grid-main-side mb-4">
      <!-- Actionable Founder Advice & 4-Day Follow-Up Queue -->
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Founder Advice & 4-Day Follow-Up Queue</h3>
            <p class="card-subtitle">Smart nudges based on your manual pipeline moves — stages never auto-change.</p>
          </div>
          <button class="btn btn-sm" data-go="inbox">Open Outreach Desk</button>
        </div>

        <div class="flex-col gap-2 mb-3">
          ${stats.adviceItems.slice(0, 3).map((adv) => `
            <div class="flex items-center justify-between gap-3 flex-wrap" style="padding:11px 13px;border-radius:10px;background:var(--surface-elevated);border:1px solid var(--border)">
              <div style="min-width:0;flex:1">
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="badge ${adv.priority === 'amber' ? 'badge-amber' : adv.priority === 'brand' ? 'badge-brand' : 'badge-sky'}">${adv.priority === 'amber' ? 'Action' : adv.priority === 'brand' ? 'Insight' : 'Next'}</span>
                  <span class="font-semibold text-sm">${esc(adv.title)}</span>
                </div>
                <div class="text-secondary text-xs mt-2">${esc(adv.detail)}</div>
              </div>
              <button class="btn btn-sm ${adv.priority === 'amber' ? 'btn-primary' : ''}" data-advice-route="${esc(adv.route)}" data-advice-filter="${esc(adv.filter || '')}" data-advice-niche="${esc(adv.niche || '')}">${esc(adv.actionLabel)}</button>
            </div>
          `).join('')}
        </div>

        ${stats.dueLeads.length ? `
          <div style="border-top:1px solid var(--border);padding-top:12px">
            <div class="text-xs font-semibold text-muted mb-2" style="text-transform:uppercase;letter-spacing:0.06em">Leads Ready for Next Follow-Up (4+ Days)</div>
            <div class="flex-col gap-2">
              ${stats.dueLeads.slice(0, 5).map(({ contact: c, daysInStage, nextStage }) => `
                <div class="flex items-center justify-between gap-3 flex-wrap" style="padding:10px 12px;border-radius:9px;background:var(--bg-subtle);border:1px solid var(--border)">
                  <div style="min-width:0;flex:1">
                    <div class="flex items-center gap-2 flex-wrap">
                      <span class="font-semibold text-sm">${esc(c.company)}</span>
                      <span class="badge ${stageBadgeClass(c.stage)}">${esc(c.stage)}</span>
                      <span class="badge badge-amber">⏰ ${daysInStage}d → ${esc(nextStage)}</span>
                    </div>
                    <div class="text-xs text-muted mt-2">${esc(c.industry || 'General')}${c.location ? ` · ${esc(c.location)}` : ''}${c.phone ? ` · ${esc(c.phone)}` : ''}</div>
                  </div>
                  <button class="btn btn-primary btn-xs" data-open-inbox="${esc(c.id)}" data-open-tab="${nextStage === '2nd Outreach' ? '2nd' : '3rd'}">Prep ${esc(nextStage)} →</button>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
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
                    <div class="text-xs text-muted">${formatDate(m.date)} · <span class="mono">${esc(m.time)}</span> · ${esc(m.channel)}${contact ? ` · ${esc(contact.company || contact.name)}` : ''}</div>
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
            <h3 class="card-title">11-Stage Manual Pipeline Snapshot</h3>
            <p class="card-subtitle">Uncontacted → Outreach → Replied → Close (you control every stage move)</p>
          </div>
          <button class="btn btn-sm" data-go="pipeline">Open Kanban</button>
        </div>
        <div class="flex-col gap-2">
          ${stats.stageCounts.map((s) => {
            const pct = state.contacts.length ? Math.round((s.count / state.contacts.length) * 100) : 0;
            const fillClass = s.stage === 'Lost / Ghosted'
              ? 'red'
              : s.stage === 'Uncontacted' || s.stage === 'Booked Meeting' || s.stage === 'Offer'
                ? 'sky'
                : s.stage === '2nd Outreach' || s.stage === '3rd Outreach'
                  ? 'amber'
                  : '';
            return `
              <div class="flex items-center gap-3">
                <div style="width:128px;font-size:12.5px" class="truncate">${esc(s.stage)}</div>
                <div class="progress-track" style="flex:1"><div class="progress-fill ${fillClass}" style="width:${Math.max(pct, s.count ? 6 : 0)}%"></div></div>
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
            <h3 class="card-title">Recent Activity Log</h3>
            <p class="card-subtitle">CSV imports, manual stage moves, quotes & invoices</p>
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
          `).join('') || `<div class="text-muted text-sm" style="padding:16px 0">Activity will appear here as you import leads, move stages, and send quotes.</div>`}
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
  root.querySelector('#ov-copy-daily-dump')?.addEventListener('click', () => {
    const { dailyDumpText } = computeAnalytics(store.state);
    copyText(dailyDumpText, 'Copied Daily Dump summary to clipboard!');
  });

  root.querySelectorAll('[data-go]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-go');
      const tab = btn.getAttribute('data-tab');
      if (target === 'finance' && tab) store.navigate('finance', { financeTab: tab });
      else store.navigate(target);
    });
  });

  root.querySelectorAll('[data-niche-jump]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const niche = btn.getAttribute('data-niche-jump');
      store.navigate('contacts', { contactsNicheFilter: niche });
    });
  });

  root.querySelectorAll('[data-advice-route]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const route = btn.getAttribute('data-advice-route');
      const filter = btn.getAttribute('data-advice-filter');
      const niche = btn.getAttribute('data-advice-niche');
      const uiPatch = {};
      if (filter) uiPatch.inboxFilter = filter;
      if (niche) uiPatch.contactsNicheFilter = niche;
      store.navigate(route, uiPatch);
    });
  });

  root.querySelectorAll('[data-open-inbox]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.navigate('inbox', {
        inboxContactId: btn.getAttribute('data-open-inbox'),
        outreachStageTab: btn.getAttribute('data-open-tab') || '2nd',
      });
    });
  });

  root.querySelector('#ov-clear-logs')?.addEventListener('click', () => {
    store.update((s) => ({ ...s, automationLog: [] }), { immediate: true });
    showToast('All activity logs deleted (syncing to Supabase)');
  });

  root.querySelectorAll('[data-del-log]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.getAttribute('data-del-log');
      store.update(
        (s) => ({
          ...s,
          automationLog: (s.automationLog || []).filter((lg, idx) => String(lg.id || idx) !== key),
        }),
        { immediate: true }
      );
      showToast('Activity log removed (syncing to Supabase)');
    });
  });
}
