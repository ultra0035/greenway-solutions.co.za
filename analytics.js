// Statistics-Team Funnel & Growth Analytics Dashboard
// 1. Weekly Scoreboard (Messages, Replies, Meetings, Offers, Wins, Revenue vs R60k/mo: R30k Once-Off + R30k MRR)
// 2. Cold-Outreach-Only Funnel (Sent -> Replied -> Meeting Booked -> Offer Sent -> Won, strictly excludes existing_client!)
// 3. 4-Tab Segment Matrix (By Niche | By Batch | By Offer Variant | By Signal) with explicit denominators & n<30 honesty flags
// 4. Speed Metrics (Median days to reply, meeting, close + Inbound speed-to-lead) & Offer+-Only Weighted Forecast
// 5. Stuck Leads (Sorted worst first, >7d flagged) & Revenue per Source (by lead_origin & channel)
// 6. Actionable Advice, 11-Stage Overview, Monthly Revenue Chart & SA R1M VAT Threshold Monitor

import { esc, formatZar, SA_VAT_THRESHOLD_ZAR, stageBadgeClass } from '../data.js';
import { computeAnalytics } from '../engine.js';
import { icon } from '../icons.js';
import { store, copyText } from '../store.js';

let activeSegTab = 'niche'; // 'niche' | 'batch' | 'offer' | 'signal'

function formatMedian(metric, unit = 'd') {
  if (!metric || metric.value === null || metric.n === 0) return { display: '—', sub: 'No data yet (n = 0)' };
  return {
    display: `${metric.value}${unit}`,
    sub: `Median across n = ${metric.n} lead${metric.n === 1 ? '' : 's'}`,
  };
}

function renderSegmentTable(rows, tabKey, canCompareVariants, minSample) {
  if (!rows.length) {
    return `<div class="text-muted text-sm" style="padding:14px 0">No cold-outreach records in this breakdown yet.</div>`;
  }

  const offerLockBanner = tabKey === 'offer'
    ? canCompareVariants
      ? `<div class="text-xs mb-3" style="padding:10px 12px;border-radius:9px;background:var(--brand-soft);border:1px solid rgba(16,185,129,0.28);color:var(--sage)">✓ At least two offer variants reached ${minSample}+ sends — safe to compare reply &amp; meeting rates.</div>`
      : `<div class="text-xs mb-3" style="padding:10px 12px;border-radius:9px;background:var(--amber-soft);border:1px solid rgba(245,158,11,0.34);color:var(--amber)"><strong>Honesty Rule Active:</strong> Do not compare offer variants until each variant has at least <strong>${minSample} sends</strong>. Tag offer variants in Outreach Desk as you send.</div>`
    : '';

  return `
    ${offerLockBanner}
    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>${tabKey === 'niche' ? 'Niche / Industry' : tabKey === 'batch' ? 'CSV Import Batch' : tabKey === 'offer' ? 'Offer Variant' : 'Lead Signal'}</th>
            <th>Total</th>
            <th>Contacted</th>
            <th>Reply % (n)</th>
            <th>Meeting % (n)</th>
            <th>Win % (n)</th>
            <th>Sample Status</th>
            ${tabKey === 'niche' ? '<th>Action</th>' : ''}
          </tr>
        </thead>
        <tbody>
          ${rows.map((r) => `
            <tr>
              <td class="font-semibold">${esc(r.label)}</td>
              <td class="mono">${r.total}</td>
              <td class="mono font-bold">${r.contacted}</td>
              <td>
                <div class="flex items-center gap-2">
                  <span class="mono font-semibold" style="color:${r.replied > 0 ? 'var(--sage)' : 'var(--text-muted)'}">${r.replyPct}%</span>
                  <span class="mono text-xs text-muted">(${esc(r.replyDenom)})</span>
                </div>
              </td>
              <td>
                <div class="flex items-center gap-2">
                  <span class="mono font-semibold">${r.meetingPct}%</span>
                  <span class="mono text-xs text-muted">(${esc(r.meetingDenom)})</span>
                </div>
              </td>
              <td>
                <div class="flex items-center gap-2">
                  <span class="mono font-semibold">${r.winPct}%</span>
                  <span class="mono text-xs text-muted">(${esc(r.winDenom)})</span>
                </div>
              </td>
              <td>
                ${r.tooEarly
                  ? `<span class="badge badge-amber" title="Under ${minSample} contacted leads — too early for statistical conclusions">Too early (&lt;${minSample})</span>`
                  : `<span class="badge badge-brand">Readable (${r.contacted}+)</span>`}
              </td>
              ${tabKey === 'niche' ? `<td><button class="btn btn-xs" data-niche-jump="${esc(r.label)}">View →</button></td>` : ''}
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

export function renderAnalytics() {
  const { state } = store;
  const a = computeAnalytics(state);
  const ws = a.weeklyScoreboard;
  const cf = a.coldFunnel;
  const sb = a.segmentBreakdowns;
  const sm = a.speedMetrics;
  const fc = a.forecast;
  const maxStage = Math.max(1, ...a.stageCounts.map((s) => s.count));
  const maxMonth = Math.max(10000, ...a.monthlyRevenue.map((m) => m.projectZar + m.retainerZar));

  const medReply = formatMedian(sm.medianDaysToReply, 'd');
  const medMeeting = formatMedian(sm.medianDaysToMeeting, 'd');
  const medClose = formatMedian(sm.medianDaysToClose, 'd');
  const medInbound = formatMedian(sm.medianInboundHours, 'h');

  const activeSegRows = activeSegTab === 'batch'
    ? sb.byBatch
    : activeSegTab === 'offer'
      ? sb.byOfferVariant
      : activeSegTab === 'signal'
        ? sb.bySignal
        : sb.byNiche;

  const over7Count = a.stuckLeads.filter((l) => l.isOver7Days).length;
  const dials = a.sixDials || [];
  const tripwires = a.activeTripwires || [];
  const dg = a.dealerGate || { conversations: 0, paidOrSprint: 0, targetConvos: 10, targetPaid: 3, unlocked: false };
  const wip = a.wipStatus || { activeBuilds: 0, cap: 3, atCap: false, overCap: false };

  return `
    <div class="flex items-center justify-between flex-wrap gap-3 mb-4">
      <div>
        <h2 style="margin:0;font-size:21px;font-weight:750;letter-spacing:-0.025em">Funnel &amp; Growth Statistics</h2>
        <p class="text-muted text-sm" style="margin:3px 0 0">Execution Plan v2 (30 Dec 2026) — FMS, DMS, Tombstones &amp; #4 Upsell Pack · 6 Dials, LTCV, Dealership Gate &amp; R60k/mo tracking.</p>
      </div>
      <div class="flex items-center gap-2 flex-wrap">
        <button class="btn btn-primary btn-sm" id="an-copy-daily-dump">${icon('copy', 13)} Copy Daily Dump</button>
        <span class="badge ${wip.overCap ? 'badge-red' : wip.atCap ? 'badge-amber' : 'badge-brand'} mono">WIP ${wip.activeBuilds}/${wip.cap}</span>
        <span class="badge badge-sky">Friday Review · 15 min</span>
      </div>
    </div>

    <!-- 0. 6-DIALS WEEKLY SCORECARD, TRIPWIRES & DEALERSHIP VALIDATION GATE -->
    <div class="card mb-4">
      <div class="card-header flex-wrap">
        <div>
          <h3 class="card-title">0. Six Dials Weekly Scorecard &amp; Tripwires</h3>
          <p class="card-subtitle">Fix conversion dials before cranking volume · Cold mix: <strong>40% Tombstones · 35% DMS · 25% FMS</strong> · Pace: <strong>15–20/day Mon–Fri</strong></p>
        </div>
        <div class="flex items-center gap-2 flex-wrap">
          <span class="badge ${tripwires.length ? 'badge-red' : 'badge-brand'}">${tripwires.length ? `⚠ ${tripwires.length} Tripwire${tripwires.length === 1 ? '' : 's'} Triggered` : '✓ 0 Tripwires Triggered'}</span>
          <span class="badge ${dg.unlocked ? 'badge-brand' : 'badge-sky'} mono">Dealer Gate: ${dg.conversations}/${dg.targetConvos} convos · ${dg.paidOrSprint}/${dg.targetPaid} paid</span>
        </div>
      </div>

      <div class="grid-3" style="gap:10px">
        ${dials.map((d) => `
          <div style="padding:12px 13px;border-radius:10px;background:${d.tripwireActive ? 'var(--red-soft)' : 'var(--surface-elevated)'};border:1px solid ${d.tripwireActive ? 'var(--red)' : 'var(--border)'}">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-bold">#${d.num} ${esc(d.label)}</span>
              <span class="badge ${d.tripwireActive ? 'badge-red' : 'badge-brand'}" style="font-size:9.5px">${d.tripwireActive ? 'TRIPWIRE' : 'OK'}</span>
            </div>
            <div class="mono font-bold mt-2" style="font-size:16px">${esc(d.today)}</div>
            <div class="text-xs text-muted mt-1">Target: <strong class="mono">${esc(d.target)}</strong></div>
            <div class="text-xs mt-1" style="color:${d.tripwireActive ? 'var(--red)' : 'var(--text-secondary)'}">${esc(d.tripwireNote)}</div>
          </div>
        `).join('')}
      </div>

      <div class="flex items-center justify-between flex-wrap gap-3 mt-3" style="padding:10px 13px;border-radius:9px;background:var(--bg-subtle);border:1px solid var(--border)">
        <div class="text-xs">
          <strong>Dealership Manager Validation Gate:</strong>
          <span class="mono">${dg.conversations}/${dg.targetConvos}</span> conversations ·
          <span class="mono">${dg.paidOrSprint}/${dg.targetPaid}</span> paid Discovery Sprints/Pilots
          <span class="text-muted">(${dg.unlocked ? 'Gate unlocked — ready to build!' : 'Build product ONLY after 3 paid sprints/pilots.'})</span>
        </div>
        <div class="text-xs text-muted">
          POPIA DNC: <strong class="mono">${a.optedOutCount || 0}</strong> opted-out ·
          WIP Cap: <strong class="mono" style="color:${wip.overCap ? 'var(--red)' : 'inherit'}">${wip.activeBuilds}/${wip.cap}</strong>
        </div>
      </div>
    </div>

    <!-- 0B. CUSTOMER LIFETIME CONTRACT VALUE (LTCV) — FMS / DMS / TOMBSTONES + #4 UPSELL -->
    ${a.ltcvSummary ? `
      <div class="card mb-4">
        <div class="card-header flex-wrap">
          <div>
            <h3 class="card-title">Customer Lifetime Contract Value (LTCV) &amp; #4 Upsell Attach</h3>
            <p class="card-subtitle">12m &amp; 24m revenue potential per converted client — Core Build + SEO/Analytics/QR/Flyer/Social Retainer + Phase 2 Expansion</p>
          </div>
          <div class="flex items-center gap-2 flex-wrap">
            <span class="badge badge-brand mono">Blended 12m: ${formatZar(a.ltcvSummary.blended12mLtcvZar)}</span>
            <span class="badge badge-sky mono">Live MRR × 12: ${formatZar(a.ltcvSummary.totalLiveAnnualizedMrrZar)}</span>
            <span class="badge badge-amber mono">Upsell Attach: ${a.ltcvSummary.upsellAcceptedCount}/${a.ltcvSummary.upsellPitchedCount} (${a.ltcvSummary.upsellAttachRatePct}%)</span>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Core Niche</th>
                <th>Build / Pilot (Mid)</th>
                <th>#4 Retainer / mo</th>
                <th>Print / QR / yr</th>
                <th>Phase 2</th>
                <th>12m LTCV</th>
                <th>24m LTCV</th>
                <th>Pipeline / Live</th>
              </tr>
            </thead>
            <tbody>
              ${a.ltcvSummary.byNiche.map((n) => `
                <tr>
                  <td>
                    <div class="flex items-center gap-2 flex-wrap">
                      <span class="badge ${n.badgeClass}">${esc(n.shortLabel)}</span>
                      <span class="text-xs font-semibold">${esc(n.label.replace(/^[^—]+—\s*/, ''))}</span>
                    </div>
                    <div class="text-xs text-muted mt-1">${esc(n.realAnchorLabel)}</div>
                  </td>
                  <td class="mono" style="white-space:nowrap">${formatZar(n.buildMidZar)}${n.pilotZar ? `<div class="text-xs text-muted">Pilot ${formatZar(n.pilotZar)}</div>` : ''}</td>
                  <td class="mono" style="white-space:nowrap">${formatZar(n.monthlyRetainerZar)}/mo${n.realAnchorMonthlyZar ? `<div class="text-xs" style="color:var(--sage)">Anchor ${formatZar(n.realAnchorMonthlyZar)}/mo</div>` : ''}</td>
                  <td class="mono" style="white-space:nowrap">${formatZar(n.annualPrintQrZar)}</td>
                  <td class="mono" style="white-space:nowrap">${formatZar(n.phase2ExpansionZar)}</td>
                  <td class="mono font-bold" style="color:var(--sage);white-space:nowrap">${formatZar(n.ltcv12BaseZar)}<div class="text-xs text-muted font-normal">${n.proposed ? 'PROPOSED' : 'Anchor'}</div></td>
                  <td class="mono font-bold" style="white-space:nowrap">${formatZar(n.ltcv24Zar)}</td>
                  <td class="mono text-xs" style="white-space:nowrap">${n.pipelineLeads} leads (${n.uncontactedLeads} new)<div class="text-muted">${n.activeClientCount} active · ${formatZar(n.liveMrrZar)}/mo</div></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        <div class="text-xs text-muted mt-3">
          To close the remaining gap to <strong>R30,000 MRR</strong> (from ${formatZar(a.ltcvSummary.activeTotalRetainersZar)}/mo live), you need ~<strong class="mono">${a.ltcvSummary.retainersNeededFor30k}</strong> additional <strong>R4,000/mo Growth Upsell</strong> client(s).
        </div>
      </div>
    ` : ''}

    <!-- 1. WEEKLY SCOREBOARD & R60K/MO GOAL PROGRESS -->
    <div class="card mb-4">
      <div class="card-header">
        <div>
          <h3 class="card-title">1. Weekly Scoreboard &amp; R60k/mo Target</h3>
          <p class="card-subtitle">Trailing 7-day outreach activity + live progress toward R30k once-off + R30k monthly retainers</p>
        </div>
        <span class="badge badge-brand mono">Goal: ${formatZar(ws.totalTargetZar)}/mo</span>
      </div>

      <div style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px;margin-bottom:18px" class="weekly-strip">
        <div style="padding:12px;border-radius:10px;background:var(--surface-elevated);border:1px solid var(--border)">
          <div class="text-xs text-muted">Sent (7d)</div>
          <div class="mono font-bold" style="font-size:22px;margin-top:4px">${ws.messagesSent}</div>
        </div>
        <div style="padding:12px;border-radius:10px;background:var(--surface-elevated);border:1px solid var(--border)">
          <div class="text-xs text-muted">Replies (7d)</div>
          <div class="mono font-bold" style="font-size:22px;margin-top:4px;color:var(--sage)">${ws.replies}</div>
        </div>
        <div style="padding:12px;border-radius:10px;background:var(--surface-elevated);border:1px solid var(--border)">
          <div class="text-xs text-muted">Meetings (7d)</div>
          <div class="mono font-bold" style="font-size:22px;margin-top:4px;color:var(--sky)">${ws.meetingsBooked}</div>
        </div>
        <div style="padding:12px;border-radius:10px;background:var(--surface-elevated);border:1px solid var(--border)">
          <div class="text-xs text-muted">Offers (7d)</div>
          <div class="mono font-bold" style="font-size:22px;margin-top:4px">${ws.offersSent}</div>
        </div>
        <div style="padding:12px;border-radius:10px;background:var(--surface-elevated);border:1px solid var(--border)">
          <div class="text-xs text-muted">Wins (7d)</div>
          <div class="mono font-bold" style="font-size:22px;margin-top:4px;color:var(--sage)">${ws.wins}</div>
        </div>
        <div style="padding:12px;border-radius:10px;background:var(--surface-elevated);border:1px solid var(--border)">
          <div class="text-xs text-muted">Collected (7d)</div>
          <div class="mono font-bold" style="font-size:18px;margin-top:6px">${formatZar(ws.collectedThisWeekZar)}</div>
        </div>
      </div>

      <div class="grid-3" style="gap:12px">
        <div style="padding:14px;border-radius:10px;background:var(--bg-subtle);border:1px solid var(--border)">
          <div class="flex justify-between text-xs mb-2">
            <span class="font-semibold">Once-Off Collected (This Month)</span>
            <span class="mono">${ws.onceOffTargetPct}%</span>
          </div>
          <div class="mono font-bold" style="font-size:18px">${formatZar(ws.collectedOnceOffThisMonthZar)} <span class="text-xs text-muted font-normal">/ ${formatZar(ws.onceOffTargetZar)}</span></div>
          <div class="progress-track mt-2"><div class="progress-fill" style="width:${ws.onceOffTargetPct}%"></div></div>
        </div>

        <div style="padding:14px;border-radius:10px;background:var(--bg-subtle);border:1px solid var(--border)">
          <div class="flex justify-between text-xs mb-2">
            <span class="font-semibold">Active Retainer MRR</span>
            <span class="mono">${ws.mrrTargetPct}%</span>
          </div>
          <div class="mono font-bold" style="font-size:18px;color:var(--sky)">${formatZar(ws.mrrZar)}<span class="text-xs text-muted font-normal"> / ${formatZar(ws.mrrTargetZar)}/mo</span></div>
          <div class="progress-track mt-2"><div class="progress-fill sky" style="width:${ws.mrrTargetPct}%"></div></div>
        </div>

        <div style="padding:14px;border-radius:10px;background:var(--bg-subtle);border:1px solid var(--border)">
          <div class="flex justify-between text-xs mb-2">
            <span class="font-semibold">All-Time Collected · Receivables</span>
            <span class="mono">${formatZar(a.collectedZar)}</span>
          </div>
          <div class="text-xs text-secondary mt-1">Awaiting: <strong class="mono">${formatZar(a.pendingZar)}</strong> · Overdue: <strong class="mono" style="color:${a.overdueZar > 0 ? 'var(--red)' : 'var(--sage)'}">${formatZar(a.overdueZar)}</strong></div>
          <div class="text-xs text-muted mt-2">Active retainers: <strong class="mono">${a.activeRetainerCount}</strong> · Uncontacted: <strong class="mono">${a.uncontactedCount}</strong></div>
        </div>
      </div>
    </div>

    <!-- 2. COLD-OUTREACH-ONLY FUNNEL (STRICTLY EXCLUDES EXISTING CLIENTS) -->
    <div class="card mb-4">
      <div class="card-header">
        <div>
          <h3 class="card-title">2. Cold-Outreach-Only Funnel (Excludes Existing Clients)</h3>
          <p class="card-subtitle">Sent → Replied → Meeting Booked → Offer Sent → Won — exact denominators shown on every step</p>
        </div>
        <div class="flex items-center gap-2 flex-wrap">
          <span class="badge badge-brand">${cf.totalColdLeads} Cold Leads (${cf.uncontactedCold} uncontacted)</span>
          <span class="badge">${cf.excludedExistingClientCount} Existing Client${cf.excludedExistingClientCount === 1 ? '' : 's'} Excluded</span>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px" class="funnel-5-grid">
        ${cf.steps.map((st, idx) => `
          <div style="padding:14px 15px;border-radius:12px;background:var(--surface-elevated);border:1px solid var(--border);display:flex;flex-direction:column;gap:6px">
            <div class="flex items-center justify-between gap-1">
              <span class="text-xs font-semibold text-secondary">${idx + 1}. ${esc(st.label)}</span>
            </div>
            <div class="mono font-bold" style="font-size:26px;line-height:1.1">${st.count}</div>
            <div class="flex items-center gap-2 flex-wrap">
              <span class="mono text-xs font-bold" style="color:${st.conversionPct > 0 ? 'var(--sage)' : 'var(--text-muted)'}">${st.conversionPct}%</span>
              <span class="mono text-xs text-muted">(${esc(st.denominatorText)})</span>
            </div>
            ${idx > 0 ? `<div class="text-xs text-muted mono">Of sent: ${st.fromSentPct}% (${esc(st.fromSentText)})</div>` : `<div class="text-xs text-muted mono">Cold pool coverage</div>`}
            <div style="margin-top:auto;padding-top:4px">
              ${st.tooEarly
                ? `<span class="badge badge-amber" style="font-size:10px">Too early (n=${st.sampleSize} &lt; ${sb.minSampleSize})</span>`
                : `<span class="badge badge-brand" style="font-size:10px">Readable (n=${st.sampleSize})</span>`}
            </div>
          </div>
        `).join('')}
      </div>
      <div class="text-xs text-muted mt-3">
        Origin mix in CRM: Cold Outreach <strong class="mono">${cf.totalColdLeads}</strong> · Inbound Website <strong class="mono">${cf.inboundWebsiteCount}</strong> · Referral <strong class="mono">${cf.referralCount}</strong> · Existing Client <strong class="mono">${cf.excludedExistingClientCount}</strong> (tag any existing clients in Contacts → Edit so cold stats stay pure).
      </div>
    </div>

    <!-- 3. SEGMENT PERFORMANCE MATRIX (BY NICHE | BY BATCH | BY OFFER VARIANT | BY SIGNAL) -->
    <div class="card mb-4">
      <div class="card-header">
        <div>
          <h3 class="card-title">3. Conversion Breakdown (Cold &amp; Non-Existing Leads)</h3>
          <p class="card-subtitle">Compare contacted volume, reply %, meeting %, and win % with explicit denominators &amp; n&lt;30 honesty guardrails</p>
        </div>
        <div class="tabs">
          <button class="tab-btn ${activeSegTab === 'niche' ? 'active' : ''}" data-seg-tab="niche">By Niche (${sb.byNiche.length})</button>
          <button class="tab-btn ${activeSegTab === 'batch' ? 'active' : ''}" data-seg-tab="batch">By Batch (${sb.byBatch.length})</button>
          <button class="tab-btn ${activeSegTab === 'offer' ? 'active' : ''}" data-seg-tab="offer">By Offer Variant (${sb.byOfferVariant.length})</button>
          <button class="tab-btn ${activeSegTab === 'signal' ? 'active' : ''}" data-seg-tab="signal">By Signal</button>
        </div>
      </div>
      ${renderSegmentTable(activeSegRows, activeSegTab, sb.canCompareVariants, sb.minSampleSize)}
    </div>

    <!-- 4. SPEED METRICS & STAGE-WEIGHTED FORECAST (OFFER+ ONLY) -->
    <div class="grid-2 mb-4">
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">4. Speed Metrics (Medians)</h3>
            <p class="card-subtitle">How fast leads move from first contact to reply, meeting, and close</p>
          </div>
          <span class="badge">Auto-Stamped</span>
        </div>
        <div class="grid-2" style="gap:10px">
          <div style="padding:14px;border-radius:10px;background:var(--surface-elevated);border:1px solid var(--border)">
            <div class="text-xs text-muted">To First Reply</div>
            <div class="mono font-bold" style="font-size:24px;margin-top:4px">${medReply.display}</div>
            <div class="text-xs text-muted mt-1">${medReply.sub}</div>
          </div>
          <div style="padding:14px;border-radius:10px;background:var(--surface-elevated);border:1px solid var(--border)">
            <div class="text-xs text-muted">To Meeting Booked</div>
            <div class="mono font-bold" style="font-size:24px;margin-top:4px;color:var(--sky)">${medMeeting.display}</div>
            <div class="text-xs text-muted mt-1">${medMeeting.sub}</div>
          </div>
          <div style="padding:14px;border-radius:10px;background:var(--surface-elevated);border:1px solid var(--border)">
            <div class="text-xs text-muted">To Deal Won</div>
            <div class="mono font-bold" style="font-size:24px;margin-top:4px;color:var(--sage)">${medClose.display}</div>
            <div class="text-xs text-muted mt-1">${medClose.sub}</div>
          </div>
          <div style="padding:14px;border-radius:10px;background:var(--surface-elevated);border:1px solid var(--border)">
            <div class="text-xs text-muted">Inbound Speed-to-Lead</div>
            <div class="mono font-bold" style="font-size:24px;margin-top:4px;color:var(--amber)">${medInbound.display}</div>
            <div class="text-xs text-muted mt-1">${medInbound.sub}</div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">5. Stage-Weighted Forecast (Offer+ Only)</h3>
            <p class="card-subtitle">Strictly excludes Uncontacted through Interested so forecasts stay honest</p>
          </div>
          <span class="badge badge-brand">Offer+ Rule</span>
        </div>
        <div class="flex-col gap-3">
          <div class="flex items-center justify-between" style="padding:11px 14px;border-radius:10px;background:var(--surface-elevated);border:1px solid var(--border)">
            <div>
              <div class="font-semibold text-sm">Offer Stage (${fc.offerCount} deal${fc.offerCount === 1 ? '' : 's'})</div>
              <div class="text-xs text-muted">Unweighted <span class="mono">${formatZar(fc.offerRawZar)}</span> × ${fc.offerWeightPct}% weight</div>
            </div>
            <div class="mono font-bold" style="font-size:17px">${formatZar(fc.weightedOfferZar)}</div>
          </div>
          <div class="flex items-center justify-between" style="padding:11px 14px;border-radius:10px;background:var(--surface-elevated);border:1px solid var(--border)">
            <div>
              <div class="font-semibold text-sm">Booked Meeting (${fc.bookedCount} deal${fc.bookedCount === 1 ? '' : 's'})</div>
              <div class="text-xs text-muted">Unweighted <span class="mono">${formatZar(fc.bookedRawZar)}</span> × ${fc.bookedWeightPct}% weight</div>
            </div>
            <div class="mono font-bold" style="font-size:17px;color:var(--sky)">${formatZar(fc.weightedBookedZar)}</div>
          </div>
          <div class="grid-2" style="gap:10px;margin-top:2px">
            <div style="padding:12px 14px;border-radius:10px;background:var(--bg-subtle);border:1px solid var(--border)">
              <div class="text-xs text-muted">Weighted New Builds</div>
              <div class="mono font-bold mt-1" style="font-size:19px;color:var(--sage)">${formatZar(fc.weightedTotalZar)}</div>
            </div>
            <div style="padding:12px 14px;border-radius:10px;background:var(--bg-subtle);border:1px solid var(--border)">
              <div class="text-xs text-muted">Weighted + Active MRR</div>
              <div class="mono font-bold mt-1" style="font-size:19px">${formatZar(fc.projectedWithMrrZar)}</div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 6. STUCK LEADS (SORTED WORST FIRST) -->
    <div class="card mb-4">
      <div class="card-header">
        <div>
          <h3 class="card-title">6. Stuck Leads — Days in Current Stage (Worst First)</h3>
          <p class="card-subtitle">Rule: No open lead should wait more than 7 days without a next step</p>
        </div>
        <span class="badge ${over7Count > 0 ? 'badge-red' : 'badge-brand'}">${over7Count} Over 7 Days · ${a.stuckLeads.length} Open</span>
      </div>
      ${a.stuckLeads.length ? `
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Company / Lead</th>
                <th>Niche</th>
                <th>Stage</th>
                <th>Origin</th>
                <th>Days in Stage</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              ${a.stuckLeads.slice(0, 15).map((l) => `
                <tr>
                  <td class="font-semibold">${esc(l.company)}</td>
                  <td class="text-xs text-secondary">${esc(l.industry)}</td>
                  <td><span class="badge ${stageBadgeClass(l.stage)}">${esc(l.stage)}</span></td>
                  <td class="text-xs text-muted">${esc(l.originLabel)}</td>
                  <td>
                    <span class="badge mono ${l.isOver7Days ? 'badge-red' : l.daysInStage >= 4 ? 'badge-amber' : ''}">
                      ${l.daysInStage} day${l.daysInStage === 1 ? '' : 's'}${l.isOver7Days ? ' · Overdue' : ''}
                    </span>
                  </td>
                  <td><button class="btn btn-xs btn-primary" data-open-lead="${esc(l.id)}">Open Outreach →</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : `<div class="text-muted text-sm" style="padding:12px 0">Zero open stuck leads right now.</div>`}
    </div>

    <!-- 7. REVENUE PER SOURCE (BY LEAD_ORIGIN & BY CHANNEL) -->
    <div class="grid-2 mb-4">
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">7a. Collected Revenue by Lead Origin</h3>
            <p class="card-subtitle">Paid ZAR invoices attributed to Cold Outreach, Inbound Website, Referral &amp; Existing Client</p>
          </div>
        </div>
        <div class="flex-col gap-2">
          ${a.revenueBySource.byOrigin.map((o) => {
            const pct = a.collectedZar > 0 ? Math.round((o.collectedZar / a.collectedZar) * 100) : 0;
            return `
              <div style="padding:10px 12px;border-radius:9px;background:var(--surface-elevated);border:1px solid var(--border)">
                <div class="flex justify-between text-xs mb-2">
                  <span class="font-semibold">${esc(o.label)} <span class="text-muted font-normal">(${o.invoiceCount} paid)</span></span>
                  <span class="mono font-bold">${formatZar(o.collectedZar)} <span class="text-muted">(${pct}%)</span></span>
                </div>
                <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">7b. Collected Revenue by Channel</h3>
            <p class="card-subtitle">Paid ZAR invoices grouped by acquisition channel (Maps, Website, TikTok, Facebook, Manual)</p>
          </div>
        </div>
        <div class="flex-col gap-2">
          ${a.revenueBySource.byChannel.map((ch) => {
            const pct = a.collectedZar > 0 ? Math.round((ch.collectedZar / a.collectedZar) * 100) : 0;
            return `
              <div style="padding:10px 12px;border-radius:9px;background:var(--surface-elevated);border:1px solid var(--border)">
                <div class="flex justify-between text-xs mb-2">
                  <span class="font-semibold">${esc(ch.channel)} <span class="text-muted font-normal">(${ch.invoiceCount} paid)</span></span>
                  <span class="mono font-bold">${formatZar(ch.collectedZar)} <span class="text-muted">(${pct}%)</span></span>
                </div>
                <div class="progress-track"><div class="progress-fill sky" style="width:${pct}%"></div></div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    </div>

    <!-- Actionable Outreach Advice Panel -->
    <div class="card mb-4">
      <div class="card-header">
        <div>
          <h3 class="card-title">Actionable Founder Advice</h3>
          <p class="card-subtitle">Honest next moves based on stuck leads, overdue follow-ups &amp; readable niches</p>
        </div>
        <span class="badge badge-amber">${a.adviceItems.length} insight${a.adviceItems.length === 1 ? '' : 's'}</span>
      </div>
      <div class="grid-2" style="gap:12px">
        ${a.adviceItems.map((adv) => `
          <div class="flex items-center justify-between gap-3 flex-wrap" style="padding:12px 14px;border-radius:10px;background:var(--surface-elevated);border:1px solid var(--border)">
            <div style="min-width:0;flex:1">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="badge ${adv.priority === 'amber' ? 'badge-amber' : adv.priority === 'brand' ? 'badge-brand' : 'badge-sky'}">${adv.priority === 'amber' ? 'Action' : adv.priority === 'brand' ? 'Winner' : 'Queue'}</span>
                <span class="font-semibold text-sm">${esc(adv.title)}</span>
              </div>
              <div class="text-xs text-secondary mt-2">${esc(adv.detail)}</div>
            </div>
            <button class="btn btn-sm ${adv.priority === 'amber' ? 'btn-primary' : ''}" data-advice-route="${esc(adv.route)}" data-advice-filter="${esc(adv.filter || '')}" data-advice-niche="${esc(adv.niche || '')}">${esc(adv.actionLabel)}</button>
          </div>
        `).join('')}
      </div>
    </div>

    <div class="grid-2 mb-4">
      <!-- 11-Stage Manual Funnel Breakdown -->
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">11-Stage Pipeline Distribution</h3>
            <p class="card-subtitle">All CRM contacts &amp; ZAR value across every manual stage</p>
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
                <div class="flex justify-between text-xs" style="margin-bottom:4px">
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
    <div class="card">
      <div class="card-header">
        <div>
          <h3 class="card-title">South Africa R1,000,000 Compulsory VAT Threshold Monitor</h3>
          <p class="card-subtitle">No tax is charged while trailing turnover remains below R1,000,000.</p>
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
  `;
}

export function bindAnalytics(root) {
  root.querySelector('#an-copy-daily-dump')?.addEventListener('click', () => {
    const { dailyDumpText } = computeAnalytics(store.state);
    copyText(dailyDumpText, 'Copied Daily Dump summary to clipboard!');
  });

  root.querySelectorAll('[data-seg-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeSegTab = btn.getAttribute('data-seg-tab') || 'niche';
      store.emit();
    });
  });

  root.querySelectorAll('[data-open-lead]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.navigate('inbox', { inboxContactId: btn.getAttribute('data-open-lead'), inboxFilter: 'all' });
    });
  });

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
