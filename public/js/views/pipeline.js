// 9-Stage Outreach & Messaging Sales Pipeline
// Top KPI Score Cards + Ordered 1→9 Stage Stepper + Sort Controls + 1-Click Advance
// Deal Value is strictly set once a lead reaches Offer stage (auto-prompts Set Offer Modal + inline Edit)

import { PIPELINE_STAGES, isStagePriced, esc, formatZar, formatCompact, stageBadgeClass, todayIso } from '../data.js';
import { computeAnalytics } from '../engine.js';
import { icon } from '../icons.js';
import { store, openModal, showToast } from '../store.js';

const HEAT_RANK = { Hot: 3, Warm: 2, Cold: 1 };

function sortStageCards(cards, sortBy) {
  const copy = [...cards];
  if (sortBy === 'heat') {
    return copy.sort((a, b) => (HEAT_RANK[b.heatScore] || 0) - (HEAT_RANK[a.heatScore] || 0));
  }
  if (sortBy === 'value') {
    return copy.sort((a, b) => (Number(b.dealValueZar) || 0) - (Number(a.dealValueZar) || 0));
  }
  if (sortBy === 'az') {
    return copy.sort((a, b) => (a.company || '').localeCompare(b.company || ''));
  }
  // newest saveDate first
  return copy.sort((a, b) => (b.saveDate || '').localeCompare(a.saveDate || ''));
}

export function openSetOfferValueModal(contact, targetStage = contact.stage, afterSave = null) {
  openModal({
    title: `Set Offer Deal Value (ZAR) — ${esc(contact.company)}`,
    bodyHtml: `
      <p class="text-secondary text-sm" style="margin-top:0">
        Deal value is captured starting at the <strong>Offer</strong> stage so your ZAR pipeline forecast stays 100% real (no guessed numbers on cold leads).
      </p>
      <form id="offer-val-form" class="form-grid mt-3">
        <div class="field span-2">
          <label>Formal Offer Value (ZAR · No Tax) *</label>
          <input class="input mono" type="number" min="0" step="500" name="dealValueZar" value="${contact.dealValueZar || 25000}" required autofocus />
        </div>
        <div class="field span-2">
          <label>Offer Scope / Proposal Notes</label>
          <textarea class="textarea" name="notes" placeholder="e.g. R35,000 build + R7,500/m optional retainer...">${esc(contact.notes || '')}</textarea>
        </div>
      </form>
    `,
    footerHtml: `
      <button class="btn" id="ov-cancel">Cancel</button>
      <button class="btn btn-primary" id="ov-save">${icon('check')} Save ZAR Offer Value</button>
    `,
    onMount(modalRoot, close) {
      modalRoot.querySelector('#ov-cancel')?.addEventListener('click', close);
      modalRoot.querySelector('#ov-save')?.addEventListener('click', () => {
        const form = modalRoot.querySelector('#offer-val-form');
        if (!form.reportValidity()) return;
        const fd = new FormData(form);
        const dealValueZar = Math.max(0, Number(fd.get('dealValueZar')) || 0);
        const notes = String(fd.get('notes') || '').trim();
        store.update((s) => ({
          ...s,
          contacts: s.contacts.map((c) =>
            c.id === contact.id ? { ...c, stage: targetStage, dealValueZar, notes } : c
          ),
          automationLog: [
            {
              id: `al_${Date.now()}`,
              timestamp: new Date().toISOString(),
              text: `${contact.company} priced at ${formatZar(dealValueZar)} in ${targetStage} stage.`,
            },
            ...(s.automationLog || []),
          ].slice(0, 30),
        }));
        close();
        showToast(`Set ${contact.company} offer value to ${formatZar(dealValueZar)}`);
        if (typeof afterSave === 'function') afterSave({ ...contact, stage: targetStage, dealValueZar, notes });
      });
    },
  });
}

export function openWonConversionModal(contact) {
  const existingClient = store.state.clients.find((cl) => cl.contactId === contact.id || cl.company === contact.company);
  if (existingClient) {
    showToast(`${contact.company} marked Won (already linked to Client directory)`);
    return;
  }

  openModal({
    title: `Deal Won! Convert ${esc(contact.company)} into Client & Project`,
    bodyHtml: `
      <p class="text-secondary text-sm" style="margin-top:0">
        Congrats! Moving <strong>${esc(contact.company)}</strong> to <strong>Won</strong> automatically creates their Client profile, seeds an active Project with Kanban board & Client Portal, and attaches an optional Monthly Retainer.
      </p>
      <form id="won-convert-form" class="form-grid mt-3">
        <div class="field span-2"><label>Project Name</label><input class="input" name="projectName" value="${esc(contact.company)} — Digital Growth Build" required /></div>
        <div class="field"><label>Agreed Project Budget (ZAR · No Tax)</label><input class="input mono" type="number" name="budgetZar" value="${contact.dealValueZar || 25000}" /></div>
        <div class="field"><label>Target Launch Date</label><input class="input mono" type="date" name="targetEndDate" value="2026-12-20" /></div>
        <div class="field"><label>Monthly Retainer (ZAR — 0 if none)</label><input class="input mono" type="number" name="retainerZar" value="7500" /></div>
        <div class="field"><label>Retainer Title</label><input class="input" name="retainerTitle" value="Monthly Care & Growth Optimization" /></div>
        <div class="field span-2"><label>Project Summary</label><textarea class="textarea" name="summary">${esc(contact.extractedInfo || 'Custom Greenway Solutions engagement.')}</textarea></div>
      </form>
    `,
    footerHtml: `
      <button class="btn" id="won-skip">Keep in Pipeline Only</button>
      <button class="btn btn-primary" id="won-confirm">${icon('check')} Create Client, Project & Retainer</button>
    `,
    onMount(modalRoot, close) {
      modalRoot.querySelector('#won-skip')?.addEventListener('click', close);
      modalRoot.querySelector('#won-confirm')?.addEventListener('click', () => {
        const fd = new FormData(modalRoot.querySelector('#won-convert-form'));
        const clientId = `cl_${Date.now()}`;
        const projectId = `proj_${Date.now()}`;
        const budgetZar = Number(fd.get('budgetZar')) || 25000;
        const retainerZar = Number(fd.get('retainerZar')) || 0;

        const newClient = {
          id: clientId,
          contactId: contact.id,
          name: contact.name,
          company: contact.company,
          email: contact.email,
          phone: contact.phone,
          industry: contact.industry,
          since: todayIso(),
          notes: `Converted from ${contact.platform} pipeline deal.`,
        };

        const newProject = {
          id: projectId,
          clientId,
          name: String(fd.get('projectName') || `${contact.company} Build`).trim(),
          status: 'Current',
          summary: String(fd.get('summary') || '').trim(),
          startDate: todayIso(),
          targetEndDate: String(fd.get('targetEndDate') || ''),
          budgetZar,
          portalEnabled: true,
          portalMessage: 'Welcome to your Greenway Solutions client status portal! Kickoff sprint is now underway.',
          tasks: [
            { id: `t_${Date.now()}_1`, title: 'Kickoff onboarding & asset collection', column: 'In Progress', priority: 'High', dueDate: todayIso(), clientVisible: true },
            { id: `t_${Date.now()}_2`, title: 'Core architecture & first draft milestone', column: 'Backlog', priority: 'High', dueDate: '', clientVisible: true },
            { id: `t_${Date.now()}_3`, title: 'Client review & launch handover', column: 'Backlog', priority: 'Medium', dueDate: '', clientVisible: true },
          ],
          timeEntries: [],
          attachments: [],
        };

        const newRetainers = retainerZar > 0 ? [{
          id: `ret_${Date.now()}`,
          clientId,
          title: String(fd.get('retainerTitle') || 'Monthly Retainer').trim(),
          monthlyFeeZar: retainerZar,
          billingDay: 1,
          status: 'Active',
          startDate: todayIso(),
        }] : [];

        store.update((s) => ({
          ...s,
          contacts: s.contacts.map((c) => (c.id === contact.id ? { ...c, dealValueZar: budgetZar } : c)),
          clients: [newClient, ...s.clients],
          projects: [newProject, ...s.projects],
          retainers: [...newRetainers, ...s.retainers],
          automationLog: [
            { id: `al_${Date.now()}`, timestamp: new Date().toISOString(), text: `Deal Won! Converted ${contact.company} into active Client + Project (${formatZar(budgetZar)}).` },
            ...(s.automationLog || []),
          ].slice(0, 30),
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

  // When entering Offer (or Booked Meeting / Won without an offer value yet), prompt founder to set the real ZAR deal value!
  if (isStagePriced(targetStage) && !(Number(contact.dealValueZar) > 0)) {
    openSetOfferValueModal(contact, targetStage, (updated) => {
      if (targetStage === 'Won') openWonConversionModal(updated);
    });
    return;
  }

  store.update((s) => ({
    ...s,
    contacts: s.contacts.map((c) => (c.id === contactId ? { ...c, stage: targetStage } : c)),
    automationLog: [
      { id: `al_${Date.now()}`, timestamp: new Date().toISOString(), text: `Pipeline: ${contact.company} moved ${contact.stage} → ${targetStage}.` },
      ...(s.automationLog || []),
    ].slice(0, 30),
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
  const activeLeadsCount = state.contacts.filter((c) => c.stage !== 'Won' && c.stage !== 'Lost / Ghosted').length;
  const bookedCount = state.contacts.filter((c) => c.stage === 'Booked Meeting').length;
  const offerCount = state.contacts.filter((c) => c.stage === 'Offer').length;

  return `
    <div class="flex items-center justify-between flex-wrap gap-3 mb-4">
      <div>
        <h2 style="margin:0;font-size:21px;font-weight:750;letter-spacing:-0.025em">Outreach & Messaging Pipeline</h2>
        <p class="text-muted text-sm" style="margin:3px 0 0">Ordered 1 → 9 sales progression. Deal value (ZAR) is set once a lead enters <strong>Offer</strong> — drag cards or click <strong>Advance →</strong>.</p>
      </div>
      <div class="flex items-center gap-2 flex-wrap">
        <select class="select" id="pipe-sort" style="width:170px;padding:6px 10px;font-size:12.5px">
          <option value="newest" ${sortBy === 'newest' ? 'selected' : ''}>Sort: Newest Saved</option>
          <option value="heat" ${sortBy === 'heat' ? 'selected' : ''}>Sort: Hot Leads First</option>
          <option value="value" ${sortBy === 'value' ? 'selected' : ''}>Sort: Highest ZAR Value</option>
          <option value="az" ${sortBy === 'az' ? 'selected' : ''}>Sort: Company A–Z</option>
        </select>
        <div class="tabs">
          <button class="tab-btn ${view === 'kanban' ? 'active' : ''}" data-pipe-view="kanban">Kanban (9 Stages)</button>
          <button class="tab-btn ${view === 'list' ? 'active' : ''}" data-pipe-view="list">List View</button>
        </div>
      </div>
    </div>

    <!-- Top KPI Metric Score Cards -->
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label"><span>Active Pipeline Leads</span><span class="badge">Stages 1–7</span></div>
        <div class="kpi-value">${activeLeadsCount}</div>
        <div class="kpi-meta">Pre-offer leads don’t inflate ZAR totals</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Priced Offers & Meetings</span><span class="badge badge-sky">${offerCount + bookedCount} priced</span></div>
        <div class="kpi-value">${formatZar(stats.offerStageZar)}</div>
        <div class="kpi-meta">${offerCount} in Offer · ${bookedCount} Booked Meetings</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Won Deals Value (ZAR)</span><span class="badge badge-brand">${stats.wonCount} won</span></div>
        <div class="kpi-value">${formatZar(stats.wonRevenueZar)}</div>
        <div class="kpi-meta">Close / win rate: <strong class="mono">${stats.winRatePct}%</strong></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Auto-Listener Watch</span><span class="badge badge-brand">Active</span></div>
        <div class="kpi-value">${stats.listeningCount}</div>
        <div class="kpi-meta">Auto-advances 1st → 2nd → 3rd Outreach</div>
      </div>
    </div>

    <!-- Numbered 1→9 Stage Order Quick-Jump Stepper -->
    <div class="stage-stepper" aria-label="Pipeline stage order jump bar">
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

    ${view === 'kanban' ? `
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
                    ${priced ? formatZar(colSum) : 'Value set at Offer stage'}
                  </div>
                </div>
              </div>
              <div class="kanban-col-body" data-drop-stage="${esc(stage)}">
                ${cards.map((c) => `
                  <div class="kanban-card" draggable="true" data-drag-contact="${esc(c.id)}">
                    <div class="flex items-center justify-between gap-2">
                      <span class="font-semibold text-sm truncate">${esc(c.company)}</span>
                      <span class="badge ${c.heatScore === 'Hot' ? 'badge-brand' : c.heatScore === 'Warm' ? 'badge-amber' : ''}" style="font-size:10px">${esc(c.heatScore || 'Warm')}</span>
                    </div>
                    <div class="text-xs text-muted" style="margin-top:3px">${esc(c.name)} · ${esc(c.industry)}</div>

                    <div class="flex items-center justify-between mt-3" style="margin-top:9px">
                      ${priced || c.dealValueZar > 0 ? `
                        <button class="btn btn-xs" data-edit-offer="${esc(c.id)}" title="Click to edit ZAR Offer Value">
                          <span class="mono font-bold" style="color:var(--sage)">${c.dealValueZar > 0 ? formatZar(c.dealValueZar) : 'Set R Offer'}</span> ✎
                        </button>
                      ` : `
                        <span class="text-xs text-muted">Value TBD (Offer stage)</span>
                      `}
                      <span class="text-xs text-muted">${esc(c.platform)} · ${formatCompact(c.followers)}</span>
                    </div>

                    <div class="flex items-center justify-between gap-2 mt-3" style="margin-top:9px;padding-top:8px;border-top:1px solid var(--border)">
                      <button class="btn btn-xs" data-pipe-inbox="${esc(c.id)}">3 Replies</button>
                      ${nextStage ? `
                        <button class="btn btn-xs btn-primary" data-advance-id="${esc(c.id)}" data-advance-to="${esc(nextStage)}" title="Move to ${esc(nextStage)}">
                          ${nextStage === 'Offer' ? 'Make Offer →' : `${esc(nextStage.split(' ')[0])} →`}
                        </button>
                      ` : `<span class="text-xs text-muted">${c.outboundCount || 0} out</span>`}
                    </div>
                  </div>
                `).join('') || `<div class="text-xs text-muted" style="text-align:center;padding:18px 6px;border:1px dashed var(--border);border-radius:8px">Drop lead here</div>`}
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
              <th>Company & Contact</th>
              <th>Platform</th>
              <th>Outbounds</th>
              <th>Stage (Ordered 1→9)</th>
              <th>Offer Deal Value (ZAR)</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${sortStageCards(state.contacts, sortBy).map((c) => {
              const stageNum = PIPELINE_STAGES.indexOf(c.stage) + 1;
              const priced = isStagePriced(c.stage);
              return `
                <tr>
                  <td class="mono text-xs text-muted">${stageNum}</td>
                  <td>
                    <div class="font-semibold">${esc(c.company)}</div>
                    <div class="text-xs text-muted">${esc(c.name)} · ${esc(c.industry)}</div>
                  </td>
                  <td><span class="badge ${c.platform === 'TikTok' ? 'badge-sky' : ''}">${esc(c.platform)}</span></td>
                  <td class="mono text-xs">${c.outboundCount || 0}</td>
                  <td>
                    <select class="select" data-quick-stage="${esc(c.id)}" style="width:175px;padding:5px 8px;font-size:12px">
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
                    <button class="btn btn-xs" data-pipe-inbox="${esc(c.id)}">Open Inbox</button>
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
  root.querySelectorAll('[data-pipe-view]').forEach((btn) => {
    btn.addEventListener('click', () => store.setUi({ pipelineView: btn.getAttribute('data-pipe-view') }));
  });

  root.querySelector('#pipe-sort')?.addEventListener('change', (e) => {
    store.setUi({ pipelineSort: e.target.value });
  });

  root.querySelectorAll('[data-jump-stage]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const stage = btn.getAttribute('data-jump-stage');
      const idx = PIPELINE_STAGES.indexOf(stage);
      const col = root.querySelector(`#col-stage-${idx}`);
      if (col) col.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    });
  });

  root.querySelectorAll('[data-pipe-inbox]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      store.navigate('inbox', { inboxContactId: btn.getAttribute('data-pipe-inbox') });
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
