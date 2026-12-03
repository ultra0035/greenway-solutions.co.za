// Analytics Command Center — Manual 11-Stage Funnel, Actionable Founder Advice, Industry/Niche Breakdown, Source Performance & ZAR Non-VAT Financials
// Zero WhatsApp/Email response-rate tracking — driven strictly by manual pipeline movement.

import { esc, formatZar, SA_VAT_THRESHOLD_ZAR } from '../data.js';
import { computeAnalytics } from '../engine.js';
import { store } from '../store.js';

export function renderAnalytics() {
  const { state } = store;
  const a = computeAnalytics(state);
  const maxStage = Math.max(1, ...a.stageCounts.map((s) => s.count));
  const maxMonth = Math.max(10000, ...a.monthlyRevenue.map((m) => m.projectZar + m.retainerZar));

  return `
    <div class="flex items-center justify-between flex-wrap gap-3 mb-4">
      <div>
        <h2 style="margin:0;font-size:21px;font-weight:750;letter-spacing:-0.025em">Analytics & Niche Insights</h2>
        <p class="text-muted text-sm" style="margin:3px 0 0">Tracks your manual pipeline movement, 4-day follow-up advice, company niche performance & ZAR cashflow.</p>
      </div>
      <span class="badge badge-brand">Manual Stage Telemetry · Live</span>
    </div>

    <!-- 4 Manual-Tracking KPIs (No WhatsApp/Email Response Rates) -->
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label"><span>Manual Reply Rate</span><span class="badge badge-brand">${a.repliedCount} Replied+</span></div>
        <div class="kpi-value">${a.manualReplyRatePct}%</div>
        <div class="kpi-meta">${a.repliedCount} replied of ${a.contactedCount} contacted (${a.uncontactedCount} uncontacted)</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Due for Follow-Up (4d+)</span><span class="badge badge-amber">Advice</span></div>
        <div class="kpi-value">${a.dueTotalCount}</div>
        <div class="kpi-meta">${a.due2ndCount} ready for 2nd · ${a.due3rdCount} ready for 3rd</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Pipeline Win Rate</span><span class="badge badge-sky">Closed Deals</span></div>
        <div class="kpi-value">${a.winRatePct}%</div>
        <div class="kpi-meta">${a.wonCount} won · Open value <span class="mono">${formatZar(a.activePipelineZar)}</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Collected Revenue (ZAR)</span><span class="badge badge-brand">No Tax</span></div>
        <div class="kpi-value">${formatZar(a.collectedZar)}</div>
        <div class="kpi-meta">Retainer MRR: <strong class="mono">${formatZar(a.mrrZar)}/mo</strong></div>
      </div>
    </div>

    <!-- Actionable Founder Advice Panel -->
    <div class="card mb-4">
      <div class="card-header">
        <div>
          <h3 class="card-title">Actionable Outreach Advice</h3>
          <p class="card-subtitle">Live recommendations from your manual stage updates and 4-day follow-up cadence</p>
        </div>
        <span class="badge badge-amber">${a.adviceItems.length} insight${a.adviceItems.length === 1 ? '' : 's'}</span>
      </div>
      <div class="grid-2" style="gap:12px">
        ${a.adviceItems.map((adv) => `
          <div class="flex items-center justify-between gap-3 flex-wrap" style="padding:12px 14px;border-radius:10px;background:var(--surface-elevated);border:1px solid var(--border)">
            <div style="min-width:0;flex:1">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="badge ${adv.priority === 'amber' ? 'badge-amber' : adv.priority === 'brand' ? 'badge-brand' : 'badge-sky'}">${adv.priority === 'amber' ? 'Follow-Up' : adv.priority === 'brand' ? 'Winner' : 'Queue'}</span>
                <span class="font-semibold text-sm">${esc(adv.title)}</span>
              </div>
              <div class="text-xs text-secondary mt-2">${esc(adv.detail)}</div>
            </div>
            <button class="btn btn-sm ${adv.priority === 'amber' ? 'btn-primary' : ''}" data-advice-route="${esc(adv.route)}" data-advice-filter="${esc(adv.filter || '')}" data-advice-niche="${esc(adv.niche || '')}">${esc(adv.actionLabel)}</button>
          </div>
        `).join('')}
      </div>
    </div>

    <!-- Industry / Niche Performance Breakdown Table -->
    <div class="card mb-4">
      <div class="card-header">
        <div>
          <h3 class="card-title">Industry / Company Niche Performance</h3>
          <p class="card-subtitle">See exact lead volume and reply conversion per niche (e.g. Laundromat, Dog Groomer, Plumber). Click any niche to filter Contacts.</p>
        </div>
        <span class="badge badge-sky">${a.nicheStats.length} niche${a.nicheStats.length === 1 ? '' : 's'}</span>
      </div>
      ${a.nicheStats.length ? `
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Company Niche / Industry</th>
                <th>Total Leads</th>
                <th>Uncontacted</th>
                <th>Contacted</th>
                <th>Replied+</th>
                <th>Reply %</th>
                <th>Won</th>
                <th>Pipeline Value (ZAR)</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              ${a.nicheStats.map((n) => `
                <tr>
                  <td class="font-semibold">${esc(n.niche)}</td>
                  <td class="mono font-bold">${n.total}</td>
                  <td class="mono text-secondary">${n.uncontacted}</td>
                  <td class="mono">${n.contacted}</td>
                  <td class="mono" style="color:var(--sage)">${n.replied}</td>
                  <td>
                    <div class="flex items-center gap-2">
                      <div class="progress-track" style="width:60px"><div class="progress-fill" style="width:${n.replyRatePct}%"></div></div>
                      <span class="mono text-xs">${n.replyRatePct}%</span>
                    </div>
                  </td>
                  <td class="mono font-semibold">${n.won}</td>
                  <td class="mono text-xs">${n.pipelineZar > 0 ? formatZar(n.pipelineZar) : '—'}</td>
                  <td><button class="btn btn-xs" data-niche-jump="${esc(n.niche)}">View Leads →</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : `
        <div class="text-muted text-sm" style="padding:14px 0">No niches tracked yet. Import a Google Maps CSV in <strong>Lead Sorter</strong> to populate your industry breakdown automatically.</div>
      `}
    </div>

    <div class="grid-2 mb-4">
      <!-- 11-Stage Manual Funnel Breakdown -->
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">11-Stage Manual Outreach Funnel</h3>
            <p class="card-subtitle">Lead count & ZAR deal value across every manual stage</p>
          </div>
        </div>
        <div class="flex-col gap-3">
          ${a.stageCounts.map((s) => {
            const width = Math.max(s.count ? 8 : 0, Math.round((s.count / maxStage) * 100));
            const fillClass = s.stage === 'Lost / Ghosted'
              ? 'red'
              : s.stage === 'Uncontacted' || s.stage === 'Booked Meeting' || s.stage === 'Offer'
                ? 'sky'
                : s.stage === '2nd Outreach' || s.stage === '3rd Outreach'
                  ? 'amber'
                  : '';
            return `
              <div>
                <div class="flex justify-between text-xs mb-3" style="margin-bottom:4px">
                  <span class="font-semibold">${esc(s.stage)}</span>
                  <span class="mono">${s.count} lead${s.count === 1 ? '' : 's'}${s.valueZar > 0 ? ` · <span class="text-muted">${formatZar(s.valueZar)}</span>` : ''}</span>
                </div>
                <div class="progress-track" style="height:9px">
                  <div class="progress-fill ${fillClass}" style="width:${width}%"></div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <!-- Monthly ZAR Revenue Chart (Projects vs Retainers) -->
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Monthly Collected Income (ZAR)</h3>
            <p class="card-subtitle">One-off project builds vs. recurring monthly retainers</p>
          </div>
          <div class="flex gap-2 text-xs">
            <span class="badge badge-brand">Projects</span>
            <span class="badge badge-sky">Retainers</span>
          </div>
        </div>

        ${a.monthlyRevenue.length ? `
          <div style="display:flex;align-items:flex-end;gap:16px;height:210px;padding:16px 8px 6px;border-bottom:1px solid var(--border)">
            ${a.monthlyRevenue.map((m) => {
              const total = m.projectZar + m.retainerZar;
              const projH = Math.round((m.projectZar / maxMonth) * 155);
              const retH = Math.round((m.retainerZar / maxMonth) * 155);
              return `
                <div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:6px">
                  <div class="mono text-xs text-muted">${formatZar(total)}</div>
                  <div style="width:100%;max-width:52px;display:flex;flex-direction:column;justify-content:flex-end;gap:2px;height:155px">
                    ${retH ? `<div style="height:${retH}px;background:var(--sky);border-radius:5px 5px 2px 2px" title="Retainers: ${formatZar(m.retainerZar)}"></div>` : ''}
                    ${projH ? `<div style="height:${projH}px;background:var(--brand);border-radius:5px 5px 2px 2px" title="Projects: ${formatZar(m.projectZar)}"></div>` : ''}
                  </div>
                  <div class="mono text-xs text-secondary">${esc(m.month)}</div>
                </div>
              `;
            }).join('')}
          </div>
        ` : `<div class="text-muted text-sm">Mark invoices as Paid to populate revenue history.</div>`}

        <div class="grid-3 mt-4" style="gap:10px">
          <div style="padding:10px;border-radius:9px;background:var(--bg-subtle);border:1px solid var(--border)">
            <div class="text-xs text-muted">Collected</div>
            <div class="mono font-bold mt-2">${formatZar(a.collectedZar)}</div>
          </div>
          <div style="padding:10px;border-radius:9px;background:var(--bg-subtle);border:1px solid var(--border)">
            <div class="text-xs text-muted">Pending</div>
            <div class="mono font-bold mt-2">${formatZar(a.pendingZar)}</div>
          </div>
          <div style="padding:10px;border-radius:9px;background:var(--bg-subtle);border:1px solid var(--border)">
            <div class="text-xs text-muted">Overdue</div>
            <div class="mono font-bold mt-2" style="color:var(--red)">${formatZar(a.overdueZar)}</div>
          </div>
        </div>
      </div>
    </div>

    <!-- SA R1,000,000 VAT Registration Threshold Monitor -->
    <div class="card mb-4">
      <div class="card-header">
        <div>
          <h3 class="card-title">South Africa R1,000,000 Compulsory VAT Threshold Monitor</h3>
          <p class="card-subtitle">No tax is charged while trailing turnover remains below R1,000,000. BOS tracks your headroom automatically.</p>
        </div>
        <span class="badge badge-brand mono">${a.vatThresholdPct}% used</span>
      </div>
      <div class="progress-track" style="height:12px">
        <div class="progress-fill ${a.vatThresholdPct > 80 ? 'amber' : ''}" style="width:${Math.max(2, a.vatThresholdPct)}%"></div>
      </div>
      <div class="flex justify-between flex-wrap gap-2 mt-3 text-xs">
        <span>Collected YTD: <strong class="mono">${formatZar(a.collectedZar)}</strong></span>
        <span class="text-secondary">Headroom before VAT registration: <strong class="mono" style="color:var(--sage)">${formatZar(a.vatRemainingZar)}</strong></span>
        <span class="text-muted">Threshold: <strong class="mono">${formatZar(SA_VAT_THRESHOLD_ZAR)}</strong></span>
      </div>
    </div>

    <!-- Lead Source Attribution (Google Maps CSV vs TikTok vs Facebook vs Manual) -->
    <div class="card">
      <div class="card-header">
        <div>
          <h3 class="card-title">Lead Sorter Source Performance</h3>
          <p class="card-subtitle">Compare Google Maps CSV imports, TikTok/Facebook screenshots & manual leads</p>
        </div>
      </div>
      <div class="grid-3">
        ${a.sourceStats.map((src) => `
          <div style="padding:14px 16px;border-radius:10px;background:var(--surface-elevated);border:1px solid var(--border)">
            <div class="flex items-center justify-between">
              <span class="font-bold" style="font-size:15px">${esc(src.platform)}</span>
              <span class="badge ${src.platform === 'Google Maps' ? 'badge-brand' : src.platform === 'TikTok' ? 'badge-sky' : ''}">${src.total} lead${src.total === 1 ? '' : 's'}</span>
            </div>
            <div class="flex justify-between text-xs text-secondary mt-3">
              <span>Replied+: <strong class="mono">${src.engaged} (${src.replyRatePct}%)</strong></span>
              <span>Won: <strong class="mono">${src.won}</strong></span>
              <span>Value: <strong class="mono">${formatZar(src.pipelineZar)}</strong></span>
            </div>
            <div class="progress-track mt-2"><div class="progress-fill ${src.platform === 'TikTok' ? 'sky' : ''}" style="width:${src.replyRatePct}%"></div></div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

export function bindAnalytics(root) {
  root.querySelectorAll('[data-niche-jump]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.navigate('contacts', { contactsNicheFilter: btn.getAttribute('data-niche-jump') });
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
}
