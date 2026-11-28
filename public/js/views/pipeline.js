// 9-Stage Outreach & Messaging Sales Pipeline
// Exact Stages: 1st Outreach, 2nd Outreach, 3rd Outreach, Call, Interested, Offer, Booked Meeting, Won, Lost / Ghosted
// Moving to Won launches 1-click Convert to Client + Project + Monthly Retainer flow.

import { PIPELINE_STAGES, esc, formatZar, formatCompact, stageBadgeClass, todayIso } from '../data.js';
import { icon } from '../icons.js';
import { store, openModal, showToast } from '../store.js';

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
        Congrats! Moving <strong>${esc(contact.company)}</strong> to <strong>Won</strong> can automatically create their Client profile, seed an active Project with Kanban board & Client Portal, and attach an optional Monthly Retainer.
      </p>
      <form id="won-convert-form" class="form-grid mt-3">
        <div class="field span-2"><label>Project Name</label><input class="input" name="projectName" value="${esc(contact.company)} — Digital Growth Build" required /></div>
        <div class="field"><label>Project Budget (ZAR, No Tax)</label><input class="input mono" type="number" name="budgetZar" value="${contact.dealValueZar || 28000}" /></div>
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

  store.update((s) => ({
    ...s,
    contacts: s.contacts.map((c) => (c.id === contactId ? { ...c, stage: targetStage } : c)),
    automationLog: [
      { id: `al_${Date.now()}`, timestamp: new Date().toISOString(), text: `Pipeline: ${contact.company} moved from ${contact.stage} → ${targetStage}.` },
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
  const totalOpen = state.contacts
    .filter((c) => c.stage !== 'Won' && c.stage !== 'Lost / Ghosted')
    .reduce((s, c) => s + (Number(c.dealValueZar) || 0), 0);

  return `
    <div class="flex items-center justify-between flex-wrap gap-3 mb-4">
      <div>
        <h2 style="margin:0;font-size:21px;font-weight:750;letter-spacing:-0.025em">Outreach & Messaging Pipeline</h2>
        <p class="text-muted text-sm" style="margin:3px 0 0">9-stage founder sales pipeline · Drag cards between columns or drop into <strong>Won</strong> to spin up a Client & Project.</p>
      </div>
      <div class="flex items-center gap-3 flex-wrap">
        <span class="badge badge-brand mono">Open Pipeline: ${formatZar(totalOpen)}</span>
        <div class="tabs">
          <button class="tab-btn ${view === 'kanban' ? 'active' : ''}" data-pipe-view="kanban">Kanban (9 Stages)</button>
          <button class="tab-btn ${view === 'list' ? 'active' : ''}" data-pipe-view="list">List View</button>
        </div>
      </div>
    </div>

    ${view === 'kanban' ? `
      <div class="kanban-board" id="pipeline-kanban">
        ${PIPELINE_STAGES.map((stage) => {
          const cards = state.contacts.filter((c) => c.stage === stage);
          const colSum = cards.reduce((s, c) => s + (Number(c.dealValueZar) || 0), 0);
          return `
            <div class="kanban-col" data-stage="${esc(stage)}">
              <div class="kanban-col-head">
                <div>
                  <div class="flex items-center gap-2">
                    <span class="font-bold text-sm">${esc(stage)}</span>
                    <span class="badge ${stageBadgeClass(stage)} mono" style="font-size:10.5px">${cards.length}</span>
                  </div>
                  <div class="mono text-xs text-muted mt-2" style="margin-top:2px">${formatZar(colSum)}</div>
                </div>
              </div>
              <div class="kanban-col-body" data-drop-stage="${esc(stage)}">
                ${cards.map((c) => `
                  <div class="kanban-card" draggable="true" data-drag-contact="${esc(c.id)}">
                    <div class="flex items-center justify-between gap-2">
                      <span class="font-semibold text-sm truncate">${esc(c.company)}</span>
                      <span class="badge ${c.heatScore === 'Hot' ? 'badge-brand' : c.heatScore === 'Warm' ? 'badge-amber' : ''}" style="font-size:10px">${esc(c.heatScore || 'Warm')}</span>
                    </div>
                    <div class="text-xs text-muted mt-2" style="margin-top:3px">${esc(c.name)} · ${esc(c.industry)}</div>
                    <div class="flex items-center justify-between mt-3" style="margin-top:9px">
                      <span class="mono text-xs font-bold">${formatZar(c.dealValueZar)}</span>
                      <span class="text-xs text-muted">${esc(c.platform)} · ${formatCompact(c.followers)}</span>
                    </div>
                    <div class="flex items-center justify-between gap-2 mt-3" style="margin-top:9px;padding-top:8px;border-top:1px solid var(--border)">
                      <span class="text-xs text-muted">${c.listeningEnabled ? '● Listening' : '○ Paused'} · ${c.outboundCount || 0} out</span>
                      <button class="btn btn-xs" data-pipe-inbox="${esc(c.id)}">3 Replies</button>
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
              <th>Company</th>
              <th>Contact</th>
              <th>Platform</th>
              <th>Outbounds</th>
              <th>Deal Value (ZAR)</th>
              <th>Stage (Quick Move)</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${state.contacts.map((c) => `
              <tr>
                <td class="font-semibold">${esc(c.company)}</td>
                <td class="text-sm">${esc(c.name)}</td>
                <td><span class="badge ${c.platform === 'TikTok' ? 'badge-sky' : ''}">${esc(c.platform)}</span></td>
                <td class="mono text-xs">${c.outboundCount || 0}</td>
                <td class="mono text-sm font-semibold">${formatZar(c.dealValueZar)}</td>
                <td>
                  <select class="select" data-quick-stage="${esc(c.id)}" style="width:170px;padding:5px 8px;font-size:12px">
                    ${PIPELINE_STAGES.map((st) => `<option value="${esc(st)}" ${c.stage === st ? 'selected' : ''}>${esc(st)}</option>`).join('')}
                  </select>
                </td>
                <td>
                  <button class="btn btn-xs" data-pipe-inbox="${esc(c.id)}">Open Inbox</button>
                </td>
              </tr>
            `).join('')}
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

  root.querySelectorAll('[data-pipe-inbox]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      store.navigate('inbox', { inboxContactId: btn.getAttribute('data-pipe-inbox') });
    });
  });

  root.querySelectorAll('[data-quick-stage]').forEach((sel) => {
    sel.addEventListener('change', () => moveContactToStage(sel.getAttribute('data-quick-stage'), sel.value));
  });

  // Native HTML5 Drag-and-Drop across all 9 stages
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
