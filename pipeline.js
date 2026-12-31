// Manual 9-Stage Sales Pipeline (Zero external API automation)
// Drag-and-drop, 1-click Advance, Offer-stage ZAR Deal Value prompt, and 4-day UNSENT follow-up badges.
// Moving a lead to Won converts directly into Client + Once-Off Staged Project or Monthly Retainer.

import { PIPELINE_STAGES, isStagePriced, applyStageTimestamps, esc, formatZar, formatCompact, stageBadgeClass, daysSince, todayIso, getCoreNicheBucket, getCoreNicheMeta } from '../data.js';
import { computeAnalytics, runFourDayFollowUpCheck } from '../engine.js';
import { icon } from '../icons.js';
import { store, openModal, showToast } from '../store.js';

const HEAT_RANK = { Hot: 3, Warm: 2, Cold: 1 };

function sortStageCards(cards, sortBy) {
  const copy = [...cards];
  if (sortBy === 'heat') return copy.sort((a, b) => (HEAT_RANK[b.heatScore] || 0) - (HEAT_RANK[a.heatScore] || 0));
  if (sortBy === 'value') return copy.sort((a, b) => (Number(b.dealValueZar) || 0) - (Number(a.dealValueZar) || 0));
  if (sortBy === 'az') return copy.sort((a, b) => (a.company || '').localeCompare(b.company || ''));
  return copy.sort((a, b) => (b.saveDate || '').localeCompare(a.saveDate || ''));
}

export function openSetOfferValueModal(contact, targetStage = contact.stage, afterSave = null) {
  openModal({
    title: `Set Offer Deal Value (ZAR) — ${esc(contact.company)}`,
    bodyHtml: `
      <p class="text-secondary text-sm" style="margin-top:0">
        Deal value is strictly recorded from the <strong>Offer</strong> stage onward so your ZAR pipeline forecast stays real.
      </p>
      <form id="offer-val-form" class="form-grid mt-3">
        <div class="field span-2">
          <label>Formal Offer Value (ZAR · No Tax) *</label>
          <input class="input mono" type="number" min="0" step="500" name="dealValueZar" value="${contact.dealValueZar || 25000}" required autofocus />
        </div>
        <div class="field span-2">
          <label>Offer Scope / Proposal Notes</label>
          <textarea class="textarea" name="notes" placeholder="e.g. Once-off project (Admin fee + 3 payment stages) or Monthly Retainer...">${esc(contact.notes || '')}</textarea>
        </div>
      </form>
    `,
    footerHtml: `<button class="btn" id="ov-cancel">Cancel</button><button class="btn btn-primary" id="ov-save">${icon('check')} Save ZAR Offer Value</button>`,
    onMount(modalRoot, close) {
      modalRoot.querySelector('#ov-cancel')?.addEventListener('click', close);
      modalRoot.querySelector('#ov-save')?.addEventListener('click', () => {
        const form = modalRoot.querySelector('#offer-val-form');
        if (!form.reportValidity()) return;
        const fd = new FormData(form);
        const dealValueZar = Math.max(0, Number(fd.get('dealValueZar')) || 0);
        const notes = String(fd.get('notes') || '').trim();
        const nowIso = new Date().toISOString();
        store.update((s) => ({
          ...s,
          contacts: s.contacts.map((c) =>
            c.id === contact.id ? applyStageTimestamps(c, targetStage, nowIso, { dealValueZar, notes }) : c
          ),
          automationLog: [
            { id: `al_${Date.now()}`, timestamp: nowIso, text: `${contact.company} priced at ${formatZar(dealValueZar)} in ${targetStage}.` },
            ...(s.automationLog || []),
          ].slice(0, 40),
        }));
        close();
        showToast(`Set ${contact.company} offer value to ${formatZar(dealValueZar)}`);
        if (typeof afterSave === 'function') afterSave(applyStageTimestamps(contact, targetStage, nowIso, { dealValueZar, notes }));
      });
    },
  });
}

export function openWonConversionModal(contact) {
  const existingClient = store.state.clients.find((cl) => cl.contactId === contact.id || cl.company === contact.company);
  if (existingClient) {
    showToast(`${contact.company} marked Won (already in Client directory)`);
    return;
  }

  openModal({
    title: `Deal Won! Convert ${esc(contact.company)} into Client & Project`,
    bodyHtml: `
      <form id="won-convert-form" class="form-grid">
        <div class="field span-2"><label>Project Name *</label><input class="input" name="projectName" value="${esc(contact.company)} — Project" required /></div>
        <div class="field span-2">
          <label>Billing Model *</label>
          <select class="select" name="billingType" id="won-billing-type">
            <option value="once_off">Once-Off Project (Admin/Onboarding Fee + Staged Project Fee)</option>
            <option value="monthly_retainer">Monthly Retainer (Admin/Onboarding + Software Setup + Monthly Fee)</option>
          </select>
        </div>
        <div class="field"><label>Admin / Onboarding Fee (ZAR)</label><input class="input mono" type="number" name="adminOnboardFeeZar" value="2500" /></div>
        <div class="field"><label>Software Setup Fee (ZAR)</label><input class="input mono" type="number" name="softwareSetupFeeZar" value="0" /></div>
        <div class="field" id="won-proj-fee-wrap"><label>Project Fee — Paid in Stages (ZAR)</label><input class="input mono" type="number" name="projectFeeZar" value="${contact.dealValueZar || 25000}" /></div>
        <div class="field" id="won-monthly-fee-wrap" style="display:none"><label>Monthly Retainer / #4 Upsell Fee (ZAR / mo)</label><input class="input mono" type="number" name="monthlyFeeZar" value="4000" /></div>
        <div class="field"><label>Target Delivery / Start</label><input class="input mono" type="date" name="targetEndDate" value="${todayIso()}" /></div>
      </form>
    `,
    footerHtml: `<button class="btn" id="won-skip">Pipeline Only</button><button class="btn btn-primary" id="won-confirm">${icon('check')} Create Client & Project</button>`,
    onMount(modalRoot, close) {
      const sel = modalRoot.querySelector('#won-billing-type');
      const syncFields = () => {
        const isRet = sel.value === 'monthly_retainer';
        modalRoot.querySelector('#won-proj-fee-wrap').style.display = isRet ? 'none' : 'flex';
        modalRoot.querySelector('#won-monthly-fee-wrap').style.display = isRet ? 'flex' : 'none';
      };
      sel?.addEventListener('change', syncFields);

      modalRoot.querySelector('#won-skip')?.addEventListener('click', close);
      modalRoot.querySelector('#won-confirm')?.addEventListener('click', () => {
        const fd = new FormData(modalRoot.querySelector('#won-convert-form'));
        const clientId = `cl_${Date.now()}`;
        const projectId = `proj_${Date.now()}`;
        const billingType = String(fd.get('billingType') || 'once_off');
        const adminOnboardFeeZar = Number(fd.get('adminOnboardFeeZar')) || 0;
        const softwareSetupFeeZar = Number(fd.get('softwareSetupFeeZar')) || 0;
        const projectFeeZar = billingType === 'once_off' ? (Number(fd.get('projectFeeZar')) || 0) : 0;
        const monthlyFeeZar = billingType === 'monthly_retainer' ? (Number(fd.get('monthlyFeeZar')) || 0) : 0;

        const paymentStages = billingType === 'once_off' && projectFeeZar > 0
          ? [
              { id: `ps_${Date.now()}_1`, label: 'Stage 1 — Kickoff Deposit (50%)', amountZar: Math.round(projectFeeZar * 0.5), dueDate: todayIso(), status: 'Pending' },
              { id: `ps_${Date.now()}_2`, label: 'Stage 2 — Mid-Build Milestone (25%)', amountZar: Math.round(projectFeeZar * 0.25), dueDate: '', status: 'Pending' },
              { id: `ps_${Date.now()}_3`, label: 'Stage 3 — Final Handover (25%)', amountZar: projectFeeZar - Math.round(projectFeeZar * 0.5) - Math.round(projectFeeZar * 0.25), dueDate: '', status: 'Pending' },
            ]
          : [];

        const newClient = {
          id: clientId,
          contactId: contact.id,
          name: contact.name,
          company: contact.company,
          email: contact.email,
          phone: contact.phone,
          industry: contact.industry,
          since: todayIso(),
          notes: '',
        };

        const newProject = {
          id: projectId,
          clientId,
          name: String(fd.get('projectName') || `${contact.company} Project`).trim(),
          status: 'Current',
          billingType,
          adminOnboardFeeZar,
          softwareSetupFeeZar,
          projectFeeZar,
          monthlyFeeZar,
          billingDay: 1,
          retainerStatus: 'Active',
          paymentStages,
          summary: contact.extractedInfo || '',
          startDate: todayIso(),
          targetEndDate: String(fd.get('targetEndDate') || ''),
          portalEnabled: true,
          portalMessage: 'Welcome to your Greenway Solutions project portal!',
          tasks: [
            { id: `t_${Date.now()}_1`, title: 'Client onboarding & kickoff', column: 'In Progress', priority: 'High', dueDate: todayIso(), clientVisible: true },
          ],
          timeEntries: [],
          attachments: [],
        };

        store.update((s) => ({
          ...s,
          clients: [newClient, ...s.clients],
          projects: [newProject, ...s.projects],
          automationLog: [
            { id: `al_${Date.now()}`, timestamp: new Date().toISOString(), text: `Deal Won! Converted ${contact.company} into Client + ${billingType === 'monthly_retainer' ? 'Monthly Retainer' : 'Once-Off Staged Project'}.` },
            ...(s.automationLog || []),
          ].slice(0, 40),
        }));
        close();
        showToast(`${contact.company} converted to Client & active Project!`);
      });
    },
  });
}

function moveContactToStage(contactId, targetStage) {
  const contact = store.state.contacts.find((c) => c.id === contactId);
  if (!contact || contact.stage === targetStage) return;

  if (isStagePriced(targetStage) && !(Number(contact.dealValueZar) > 0)) {
    openSetOfferValueModal(contact, targetStage, (updated) => {
      if (targetStage === 'Won') openWonConversionModal(updated);
    });
    return;
  }

  const nowIso = new Date().toISOString();
  const isOutreachStage = ['1st Outreach', '2nd Outreach', '3rd Outreach'].includes(targetStage);
  store.update((s) => ({
    ...s,
    contacts: s.contacts.map((c) =>
      c.id === contactId
        ? applyStageTimestamps(c, targetStage, nowIso, {
            lastOutboundAt: isOutreachStage ? nowIso : c.lastOutboundAt,
            lastInboundAt: targetStage === 'Replied' ? nowIso : c.lastInboundAt,
            outboundCount: isOutreachStage
              ? Math.max(c.outboundCount || 0, targetStage === '1st Outreach' ? 1 : targetStage === '2nd Outreach' ? 2 : 3)
              : c.outboundCount,
          })
        : c
    ),
    automationLog: [
      { id: `al_${Date.now()}`, timestamp: nowIso, text: `Pipeline: ${contact.company} moved ${contact.stage} → ${targetStage}.` },
      ...(s.automationLog || []),
    ].slice(0, 40),
  }));

  if (targetStage === 'Won') {
    openWonConversionModal({ ...contact, stage: 'Won' });
  } else {
    showToast(`Moved ${contact.company} → ${targetStage}`);
  }
}

export function renderPipeline() {
  const { state, ui } = store;
  const view = ui.pipelineView || 'kanban';
  const sortBy = ui.pipelineSort || 'newest';
  const stats = computeAnalytics(state);
  const dueMap = new Map(stats.dueLeads.map((d) => [d.contact.id, d]));
  const bookedCount = state.contacts.filter((c) => c.stage === 'Booked Meeting').length;
  const offerCount = state.contacts.filter((c) => c.stage === 'Offer').length;

  return `
    <div class="flex items-center justify-between flex-wrap gap-3 mb-4">
      <div>
        <h2 style="margin:0;font-size:21px;font-weight:750;letter-spacing:-0.025em">Manual Outreach Pipeline (11 Stages)</h2>
        <p class="text-muted text-sm" style="margin:3px 0 0">You control every stage move manually from <strong>Uncontacted</strong> → <strong>Replied</strong> → <strong>Won</strong>. After 4 days in 1st or 2nd Outreach, BOS flags follow-up advice.</p>
      </div>
      <div class="flex items-center gap-2 flex-wrap">
        <select class="select" id="pipe-sort" style="width:165px;padding:6px 10px;font-size:12.5px">
          <option value="newest" ${sortBy === 'newest' ? 'selected' : ''}>Sort: Newest Saved</option>
          <option value="heat" ${sortBy === 'heat' ? 'selected' : ''}>Sort: Hot Leads First</option>
          <option value="value" ${sortBy === 'value' ? 'selected' : ''}>Sort: Highest ZAR Value</option>
          <option value="az" ${sortBy === 'az' ? 'selected' : ''}>Sort: Company A–Z</option>
        </select>
        <div class="tabs">
          <button class="tab-btn ${view === 'kanban' ? 'active' : ''}" data-pipe-view="kanban">Kanban (11 Stages)</button>
          <button class="tab-btn ${view === 'list' ? 'active' : ''}" data-pipe-view="list">List View</button>
        </div>
      </div>
    </div>

    <!-- Top KPI Metric Score Cards -->
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label"><span>Uncontacted Leads</span><span class="badge badge-sky">Ready</span></div>
        <div class="kpi-value">${stats.uncontactedCount}</div>
        <div class="kpi-meta">${state.contacts.length} total leads in CRM</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Due for Follow-Up (4d+)</span><span class="badge badge-amber">Advice</span></div>
        <div class="kpi-value">${stats.dueTotalCount}</div>
        <div class="kpi-meta">${stats.due2ndCount} need 2nd · ${stats.due3rdCount} need 3rd</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Replied & Progressed</span><span class="badge badge-brand">${stats.manualReplyRatePct}%</span></div>
        <div class="kpi-value">${stats.repliedCount}</div>
        <div class="kpi-meta">${offerCount} Offer · ${bookedCount} Booked · ${stats.wonCount} Won</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Priced Offers & Won</span><span class="badge badge-brand">ZAR</span></div>
        <div class="kpi-value">${formatZar(stats.offerStageZar + stats.wonRevenueZar)}</div>
        <div class="kpi-meta">Win rate: <strong class="mono">${stats.winRatePct}%</strong></div>
      </div>
    </div>

    <!-- Ordered 1→11 Stage Jump Stepper -->
    <div class="stage-stepper">
      ${PIPELINE_STAGES.map((stage, idx) => {
        const count = state.contacts.filter((c) => c.stage === stage).length;
        return `
          <button class="stage-step-btn" data-jump-stage="${esc(stage)}">
            <span class="stage-step-num">${idx + 1}</span>
            <span>${esc(stage)}</span>
            <span class="mono text-xs" style="color:var(--brand)">${count}</span>
          </button>
        `;
      }).join('')}
    </div>

    ${!state.contacts.length ? `
      <div class="card" style="text-align:center;padding:42px 20px">
        <h3 style="margin:0 0 6px;font-size:17px">Your Pipeline Is Clean & Ready</h3>
        <p class="text-muted text-sm" style="margin:0 auto 16px;max-width:430px">Import a Google Maps scraper CSV in Lead Sorter or add contacts manually to populate Uncontacted leads.</p>
        <div class="flex justify-center gap-2" style="justify-content:center">
          <button class="btn btn-primary" data-go="lead-sorter">${icon('sparkles')} Import Google Maps CSV</button>
          <button class="btn" data-go="contacts">${icon('plus')} Add First Lead</button>
        </div>
      </div>
    ` : view === 'kanban' ? `
      <div class="kanban-board" id="pipeline-kanban">
        ${PIPELINE_STAGES.map((stage, stageIdx) => {
          const cards = sortStageCards(state.contacts.filter((c) => c.stage === stage), sortBy);
          const priced = isStagePriced(stage);
          const colSum = cards.reduce((s, c) => s + (Number(c.dealValueZar) || 0), 0);
          const nextStage = stageIdx < PIPELINE_STAGES.length - 2 ? PIPELINE_STAGES[stageIdx + 1] : null;
          return `
            <div class="kanban-col" data-stage="${esc(stage)}" id="col-stage-${stageIdx}">
              <div class="kanban-col-head">
                <div>
                  <div class="flex items-center gap-2">
                    <span class="stage-step-num">${stageIdx + 1}</span>
                    <span class="font-bold text-sm">${esc(stage)}</span>
                    <span class="badge ${stageBadgeClass(stage)} mono" style="font-size:10.5px">${cards.length}</span>
                  </div>
                  <div class="mono text-xs text-muted" style="margin-top:4px">
                    ${priced ? formatZar(colSum) : stage === 'Uncontacted' ? 'Ready for 1st Outreach' : 'Manual progression'}
                  </div>
                </div>
              </div>
              <div class="kanban-col-body" data-drop-stage="${esc(stage)}">
                ${cards.map((c) => {
                  const due = dueMap.get(c.id);
                  const dSince = daysSince(c.stageChangedAt || c.lastOutboundAt || c.saveDate);
                  const nicheMeta = getCoreNicheMeta(getCoreNicheBucket(c));
                  return `
                    <div class="kanban-card" draggable="true" data-drag-contact="${esc(c.id)}">
                      <div class="flex items-center justify-between gap-2">
                        <span class="font-semibold text-sm truncate">${esc(c.company)}</span>
                        ${due
                          ? `<span class="badge badge-amber" style="font-size:9.5px">⏰ ${due.daysInStage}d Due</span>`
                          : `<span class="badge ${c.heatScore === 'Hot' ? 'badge-brand' : c.heatScore === 'Warm' ? 'badge-amber' : ''}" style="font-size:10px">${esc(c.heatScore || 'Warm')}</span>`}
                      </div>
                      <div class="text-xs text-muted truncate flex items-center gap-1" style="margin-top:3px">
                        <span class="badge ${nicheMeta.badgeClass}" style="font-size:9px;padding:0 5px">${esc(nicheMeta.label)}</span>
                        <span class="truncate">${esc(c.industry)}${c.location ? ` · ${esc(c.location.split(',')[0])}` : ''}</span>
                      </div>

                      <div class="flex items-center justify-between mt-3" style="margin-top:8px">
                        ${priced || c.dealValueZar > 0 ? `
                          <button class="btn btn-xs" data-edit-offer="${esc(c.id)}">
                            <span class="mono font-bold" style="color:var(--sage)">${c.dealValueZar > 0 ? formatZar(c.dealValueZar) : 'Set R Offer'}</span> ✎
                          </button>
                        ` : due ? `
                          <span class="text-xs font-semibold" style="color:var(--amber)">Time for ${esc(due.nextStage)}</span>
                        ` : `
                          <span class="text-xs text-muted">${c.rating > 0 ? `★ ${c.rating.toFixed(1)} (${c.reviewCount || 0})` : dSince !== null ? `${dSince}d in stage` : 'Ready'}</span>
                        `}
                        <span class="text-xs text-muted">${esc(c.platform)}</span>
                      </div>

                      <div class="flex items-center justify-between gap-2 mt-3" style="margin-top:9px;padding-top:8px;border-top:1px solid var(--border)">
                        <div class="flex gap-2">
                          <button class="btn btn-xs" data-pipe-inbox="${esc(c.id)}">${due ? 'Prep Follow-Up' : 'Prep Msg'}</button>
                          <button class="btn btn-xs btn-ghost" data-del-lead="${esc(c.id)}" title="Delete Lead" style="color:var(--red)">✕</button>
                        </div>
                        ${nextStage ? `
                          <button class="btn btn-xs btn-primary" data-advance-id="${esc(c.id)}" data-advance-to="${esc(nextStage)}">
                            ${nextStage === 'Offer' ? 'Offer →' : `${esc(nextStage.split(' ')[0])} →`}
                          </button>
                        ` : `<span class="text-xs text-muted">${esc(c.stage)}</span>`}
                      </div>
                    </div>
                  `;
                }).join('') || `<div class="text-xs text-muted" style="text-align:center;padding:18px 6px;border:1px dashed var(--border);border-radius:8px">Drop lead here</div>`}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    ` : `
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Company & Niche</th>
              <th>Location & Rating</th>
              <th>Follow-Up Status</th>
              <th>Manual Stage (1→11)</th>
              <th>Offer Value (ZAR)</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${sortStageCards(state.contacts, sortBy).map((c) => {
              const stageNum = PIPELINE_STAGES.indexOf(c.stage) + 1;
              const priced = isStagePriced(c.stage);
              const due = dueMap.get(c.id);
              return `
                <tr>
                  <td class="mono text-xs text-muted">${stageNum}</td>
                  <td>
                    <div class="font-semibold">${esc(c.company)}</div>
                    <div class="text-xs text-muted">${esc(c.industry)} · ${esc(c.platform)}</div>
                  </td>
                  <td>
                    <div class="text-xs">${esc(c.location || '—')}</div>
                    <div class="mono text-xs text-muted">${c.rating > 0 ? `★ ${c.rating.toFixed(1)} (${c.reviewCount || 0})` : ''}</div>
                  </td>
                  <td>
                    ${due ? `<span class="badge badge-amber">⏰ ${esc(due.adviceText)}</span>` : `<span class="text-xs text-muted">On track</span>`}
                  </td>
                  <td>
                    <select class="select" data-quick-stage="${esc(c.id)}" style="width:180px;padding:5px 8px;font-size:12px">
                      ${PIPELINE_STAGES.map((st, idx) => `<option value="${esc(st)}" ${c.stage === st ? 'selected' : ''}>${idx + 1}. ${esc(st)}</option>`).join('')}
                    </select>
                  </td>
                  <td>
                    ${priced || c.dealValueZar > 0 ? `
                      <button class="btn btn-xs" data-edit-offer="${esc(c.id)}">
                        <span class="mono font-bold">${c.dealValueZar > 0 ? formatZar(c.dealValueZar) : 'Set R Offer'}</span> ✎
                      </button>
                    ` : `<span class="text-xs text-muted">TBD until Offer</span>`}
                  </td>
                  <td>
                    <div class="flex gap-2">
                      <button class="btn btn-xs" data-pipe-inbox="${esc(c.id)}">Prep Msg</button>
                      <button class="btn btn-xs btn-danger" data-del-lead="${esc(c.id)}">Delete</button>
                    </div>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `}
  `;
}

export function bindPipeline(root) {
  root.querySelectorAll('[data-go]').forEach((btn) => {
    btn.addEventListener('click', () => store.navigate(btn.getAttribute('data-go')));
  });

  root.querySelectorAll('[data-pipe-view]').forEach((btn) => {
    btn.addEventListener('click', () => store.setUi({ pipelineView: btn.getAttribute('data-pipe-view') }));
  });

  root.querySelector('#pipe-sort')?.addEventListener('change', (e) => {
    store.setUi({ pipelineSort: e.target.value });
  });

  root.querySelectorAll('[data-jump-stage]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = PIPELINE_STAGES.indexOf(btn.getAttribute('data-jump-stage'));
      root.querySelector(`#col-stage-${idx}`)?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    });
  });

  root.querySelectorAll('[data-pipe-inbox]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.getAttribute('data-pipe-inbox');
      const c = store.state.contacts.find((x) => x.id === id);
      const tab = c?.stage === '1st Outreach' ? '2nd' : c?.stage === '2nd Outreach' ? '3rd' : c?.stage === 'Replied' ? 'reply' : '1st';
      store.navigate('inbox', { inboxContactId: id, outreachStageTab: tab });
    });
  });

  root.querySelectorAll('[data-del-lead]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.getAttribute('data-del-lead');
      const c = store.state.contacts.find((x) => x.id === id);
      store.update(
        (s) => ({
          ...s,
          contacts: s.contacts.filter((x) => x.id !== id),
          messages: s.messages.filter((m) => m.contactId !== id),
          meetings: s.meetings.filter((mt) => mt.contactId !== id),
        }),
        { immediate: true }
      );
      showToast(`Deleted ${c?.company || 'lead'} & synced to Supabase`);
    });
  });

  root.querySelectorAll('[data-advance-id]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      moveContactToStage(btn.getAttribute('data-advance-id'), btn.getAttribute('data-advance-to'));
    });
  });

  root.querySelectorAll('[data-edit-offer]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const c = store.state.contacts.find((x) => x.id === btn.getAttribute('data-edit-offer'));
      if (c) openSetOfferValueModal(c, c.stage);
    });
  });

  root.querySelectorAll('[data-quick-stage]').forEach((sel) => {
    sel.addEventListener('change', () => moveContactToStage(sel.getAttribute('data-quick-stage'), sel.value));
  });

  let draggedId = null;
  root.querySelectorAll('[data-drag-contact]').forEach((card) => {
    card.addEventListener('dragstart', (e) => {
      draggedId = card.getAttribute('data-drag-contact');
      e.dataTransfer.setData('text/plain', draggedId);
      card.style.opacity = '0.5';
    });
    card.addEventListener('dragend', () => {
      card.style.opacity = '1';
      root.querySelectorAll('.kanban-col').forEach((col) => col.classList.remove('drag-target'));
    });
  });

  root.querySelectorAll('.kanban-col').forEach((col) => {
    col.addEventListener('dragover', (e) => {
      e.preventDefault();
      col.classList.add('drag-target');
    });
    col.addEventListener('dragleave', () => col.classList.remove('drag-target'));
    col.addEventListener('drop', (e) => {
      e.preventDefault();
      col.classList.remove('drag-target');
      const id = draggedId || e.dataTransfer.getData('text/plain');
      const stage = col.getAttribute('data-stage');
      if (id && stage) moveContactToStage(id, stage);
    });
  });
}
