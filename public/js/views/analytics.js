// Analytics Command Center — 9-Stage Funnel, Channel Response Rates, Lead Source ROI, ZAR Revenue & R1M VAT Monitor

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
        <h2 style="margin:0;font-size:21px;font-weight:750;letter-spacing:-0.025em">Analytics Command Center</h2>
        <p class="text-muted text-sm" style="margin:3px 0 0">Track outreach funnel conversion, WhatsApp vs. Hostking Email response rates, TikTok/Facebook ROI & ZAR cashflow.</p>
      </div>
      <span class="badge badge-brand">Live Telemetry · Auto-Calculated</span>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label"><span>Collected Revenue (ZAR)</span><span class="badge badge-brand">No Tax</span></div>
        <div class="kpi-value">${formatZar(a.collectedZar)}</div>
        <div class="kpi-meta">Retainer MRR: <strong class="mono">${formatZar(a.mrrZar)}/mo</strong></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Pipeline Win Rate</span><span class="badge badge-sky">Closed Deals</span></div>
        <div class="kpi-value">${a.winRatePct}%</div>
        <div class="kpi-meta">${a.wonCount} won · Open value <span class="mono">${formatZar(a.activePipelineZar)}</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>WhatsApp Response Rate</span><span class="badge badge-brand">Manual Log</span></div>
        <div class="kpi-value">${a.channelStats[0]?.responseRatePct || 0}%</div>
        <div class="kpi-meta">${a.channelStats[0]?.outboundMessages || 0} sent · ${a.channelStats[0]?.inboundMessages || 0} replies</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Email Response Rate</span><span class="badge">Manual Log</span></div>
        <div class="kpi-value">${a.channelStats[1]?.responseRatePct || 0}%</div>
        <div class="kpi-meta">${a.channelStats[1]?.outboundMessages || 0} sent · ${a.channelStats[1]?.inboundMessages || 0} replies</div>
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

    <div class="grid-2 mb-4">
      <!-- 9-Stage Funnel Breakdown -->
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">9-Stage Outreach Funnel</h3>
            <p class="card-subtitle">Lead count & ZAR deal value across every pipeline stage</p>
          </div>
        </div>
        <div class="flex-col gap-3">
          ${a.stageCounts.map((s) => {
            const width = Math.max(s.count ? 10 : 0, Math.round((s.count / maxStage) * 100));
            return `
              <div>
                <div class="flex justify-between text-xs mb-3" style="margin-bottom:4px">
                  <span class="font-semibold">${esc(s.stage)}</span>
                  <span class="mono">${s.count} leads · <span class="text-muted">${s.valueZar > 0 ? formatZar(s.valueZar) : 'Value set at Offer'}</span></span>
                </div>
                <div class="progress-track" style="height:9px">
                  <div class="progress-fill ${s.stage === 'Lost / Ghosted' ? 'red' : s.stage === 'Booked Meeting' || s.stage === 'Offer' ? 'sky' : ''}" style="width:${width}%"></div>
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

    <!-- Source Attribution: TikTok vs Facebook -->
    <div class="card">
      <div class="card-header">
        <div>
          <h3 class="card-title">Lead Sorter Source Performance — TikTok vs. Facebook</h3>
          <p class="card-subtitle">Compare screenshot lead intake, engagement progression, and closed revenue by platform</p>
        </div>
      </div>
      <div class="grid-2">
        ${a.sourceStats.map((src) => {
          const engPct = src.total ? Math.round((src.engaged / src.total) * 100) : 0;
          return `
            <div style="padding:14px 16px;border-radius:10px;background:var(--surface-elevated);border:1px solid var(--border)">
              <div class="flex items-center justify-between">
                <span class="font-bold" style="font-size:15px">${esc(src.platform)} Business Profiles</span>
                <span class="badge ${src.platform === 'TikTok' ? 'badge-sky' : 'badge-brand'}">${src.total} leads</span>
              </div>
              <div class="flex justify-between text-xs text-secondary mt-3">
                <span>Engaged (Call → Won): <strong class="mono">${src.engaged} (${engPct}%)</strong></span>
                <span>Won: <strong class="mono">${src.won}</strong></span>
                <span>Value: <strong class="mono">${formatZar(src.pipelineZar)}</strong></span>
              </div>
              <div class="progress-track mt-2"><div class="progress-fill ${src.platform === 'TikTok' ? 'sky' : ''}" style="width:${engPct}%"></div></div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

export function bindAnalytics() {}
