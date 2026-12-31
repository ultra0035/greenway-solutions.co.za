// Client Handling & Full PM Suite — Structured Commercial Pricing:
// 1. Once-Off Project: Admin/Onboarding Fee + Software Setup Fee + Project Fee (Paid in Stages!)
// 2. Monthly Retainer: Admin/Onboarding Fee + Software Setup Fee + Monthly Fee (Recurring ZAR/mo)
// Plus Kanban Task Board, Live Time Tracker, File Attachments & Client-Facing Status Portal

import { TASK_COLUMNS, calculateProjectCommercials, esc, formatZar, formatDate, formatDuration, todayIso } from '../data.js';
import { calculateInvoiceTotalZar, computeAnalytics } from '../engine.js';
import { GREENWAY_LOGO_SVG, icon } from '../icons.js';
import { store, openModal, showToast, copyText } from '../store.js';

function getProjectProgress(project) {
  const tasks = project.tasks || [];
  if (!tasks.length) return 0;
  return Math.round((tasks.filter((t) => t.column === 'Done').length / tasks.length) * 100);
}

function getProjectTotalSeconds(project) {
  const logged = (project.timeEntries || []).reduce((s, e) => s + (Number(e.durationSec) || 0), 0);
  const timer = store.ui.activeTimer;
  if (timer && timer.projectId === project.id) {
    return logged + Math.floor((Date.now() - timer.startedAt) / 1000);
  }
  return logged;
}

function nextInvoiceNumber() {
  const prefix = store.state.company.invoicePrefix || 'GW-2026-';
  return `${prefix}${String((store.state.invoices || []).length + 1).padStart(3, '0')}`;
}

function createInvoiceFromItems({ clientId, projectId, isRetainerInvoice = false, items, notes }) {
  const inv = {
    id: `inv_${Date.now()}`,
    invoiceNumber: nextInvoiceNumber(),
    clientId,
    projectId,
    isRetainerInvoice,
    issueDate: todayIso(),
    dueDate: todayIso(),
    status: 'Draft',
    items: items.map((it, idx) => ({ id: `it_${Date.now()}_${idx}`, quantity: 1, ...it })),
    notes: notes || 'Please use invoice number as EFT reference. Thank you!',
  };
  store.update((s) => ({ ...s, invoices: [...s.invoices, inv] }));
  store.navigate('finance', { financeTab: 'maker', selectedInvoiceId: inv.id });
  showToast(`Created ZAR invoice ${inv.invoiceNumber} (No VAT)`);
}

export function renderClients() {
  if (store.ui.selectedProjectId) {
    return renderProjectWorkspace(store.ui.selectedProjectId);
  }

  const { state, ui } = store;
  const tab = ui.clientsTab || 'current';
  const currentProjects = state.projects.filter((p) => p.status === 'Current');
  const oldProjects = state.projects.filter((p) => p.status === 'Old');
  const stats = computeAnalytics(state);
  const totalTrackedHours = (state.projects.reduce((s, p) => s + getProjectTotalSeconds(p), 0) / 3600).toFixed(1);
  const avgProgress = currentProjects.length
    ? Math.round(currentProjects.reduce((s, p) => s + getProjectProgress(p), 0) / currentProjects.length)
    : 0;

  const wip = stats.wipStatus || { activeBuilds: 0, cap: 3, atCap: false, overCap: false };

  return `
    <div class="flex items-center justify-between flex-wrap gap-3 mb-4">
      <div>
        <div class="flex items-center gap-2 flex-wrap">
          <h2 style="margin:0;font-size:21px;font-weight:750;letter-spacing:-0.025em">Client Handling & Full PM Suite</h2>
          <span class="badge ${wip.overCap ? 'badge-red' : wip.atCap ? 'badge-amber' : 'badge-brand'} mono">WIP ${wip.activeBuilds}/${wip.cap} Active Builds</span>
        </div>
        <p class="text-muted text-sm" style="margin:3px 0 0">Manage Once-Off Staged Projects & Monthly Retainers · Cap: <strong>${wip.cap} active builds</strong> max · Track Dial 6 SEO handover pitches.</p>
      </div>
      <div class="flex items-center gap-2 flex-wrap">
        <button class="btn" id="pm-new-client">${icon('plus')} New Client</button>
        <button class="btn btn-primary" id="pm-new-project">${icon('plus')} Create New Project</button>
      </div>
    </div>

    <!-- Top KPI Metric Score Cards -->
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label"><span>WIP Builds (Cap ${wip.cap})</span><span class="badge ${wip.overCap ? 'badge-red' : wip.atCap ? 'badge-amber' : 'badge-brand'}">${wip.overCap ? 'Over Cap' : wip.atCap ? 'At Cap' : 'Healthy'}</span></div>
        <div class="kpi-value">${wip.activeBuilds} <span class="text-muted" style="font-size:14px">/ ${wip.cap}</span></div>
        <div class="kpi-meta">${stats.activeRetainerCount} active retainer(s) · ${currentProjects.length} total current</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Active Contract Value</span><span class="badge badge-sky">ZAR · No Tax</span></div>
        <div class="kpi-value">${formatZar(stats.activeProjectValueZar)}</div>
        <div class="kpi-meta">${state.clients.length} client(s) · ${oldProjects.length} archived</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Monthly Retainers (MRR)</span><span class="badge badge-brand">Recurring</span></div>
        <div class="kpi-value">${formatZar(stats.mrrZar)}<span class="text-xs text-muted">/mo</span></div>
        <div class="kpi-meta">${stats.activeRetainerCount} active monthly retainer(s)</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Total Tracked Time</span><span class="badge">Stopwatch</span></div>
        <div class="kpi-value">${totalTrackedHours}h</div>
        <div class="kpi-meta">Avg task progress ${avgProgress}%</div>
      </div>
    </div>

    <div class="flex items-center justify-between flex-wrap gap-3 mb-4">
      <div class="tabs">
        <button class="tab-btn ${tab === 'current' ? 'active' : ''}" data-cl-tab="current">Current Projects (${currentProjects.length})</button>
        <button class="tab-btn ${tab === 'old' ? 'active' : ''}" data-cl-tab="old">Old Projects (${oldProjects.length})</button>
        <button class="tab-btn ${tab === 'clients' ? 'active' : ''}" data-cl-tab="clients">All Clients (${state.clients.length})</button>
      </div>
      <button class="btn btn-sm" id="pm-go-retainers">${icon('receipt')} Retainers & ZAR Invoices →</button>
    </div>

    ${tab === 'current' || tab === 'old' ? renderProjectCards(tab === 'current' ? currentProjects : oldProjects, tab) : renderClientDirectory()}
  `;
}

function renderProjectCards(projects, tab) {
  if (!projects.length) {
    return `
      <div class="card" style="text-align:center;padding:42px 20px">
        <h3 style="margin:0 0 6px;font-size:16.5px">No ${tab === 'current' ? 'Current' : 'Old'} Projects Yet</h3>
        <p class="text-muted text-sm" style="margin:0 auto 16px;max-width:440px">
          ${tab === 'current'
            ? 'Add a client first, then create either a Once-Off Staged Project or a Monthly Retainer with Admin/Onboarding & Software Setup fees.'
            : 'Completed projects you archive will appear here for reference.'}
        </p>
        ${tab === 'current' ? `
          <div class="flex justify-center gap-2" style="justify-content:center">
            <button class="btn" id="pm-empty-client">${icon('plus')} Add Client</button>
            <button class="btn btn-primary" id="pm-empty-project">${icon('plus')} Create New Project</button>
          </div>
        ` : ''}
      </div>
    `;
  }
  return `
    <div class="grid-2">
      ${projects.map((p) => {
        const client = store.state.clients.find((c) => c.id === p.clientId);
        const pct = getProjectProgress(p);
        const hrs = (getProjectTotalSeconds(p) / 3600).toFixed(1);
        const com = calculateProjectCommercials(p);
        const stages = p.paymentStages || [];
        return `
          <div class="card flex-col justify-between" style="gap:14px">
            <div>
              <div class="flex items-center justify-between gap-2 flex-wrap">
                <div class="flex items-center gap-2">
                  <span class="badge ${com.isRetainer ? 'badge-sky' : 'badge-brand'}">${com.isRetainer ? 'Monthly Retainer' : 'Once-Off Project'}</span>
                  <span class="badge">${p.status === 'Current' ? 'Active' : 'Archived'}</span>
                </div>
                <span class="mono font-bold text-sm">
                  ${com.isRetainer ? `${formatZar(com.monthlyFee)}/mo` : formatZar(com.totalContractZar)}
                </span>
              </div>
              <h3 style="margin:10px 0 4px;font-size:16px;font-weight:700">${esc(p.name)}</h3>
              <div class="text-xs text-muted">${client ? `${esc(client.company)} · ${esc(client.name)}` : 'Client'} · Started ${formatDate(p.startDate)}</div>
              ${p.summary ? `<p class="text-secondary text-sm" style="margin:8px 0 0">${esc(p.summary)}</p>` : ''}

              <!-- Structured Fee Breakdown Pills -->
              <div class="flex flex-wrap gap-2 mt-3" style="gap:6px">
                ${com.adminFee > 0 ? `<span class="badge">Admin/Onboard: <strong class="mono">${formatZar(com.adminFee)}</strong></span>` : ''}
                ${com.setupFee > 0 ? `<span class="badge">Software Setup: <strong class="mono">${formatZar(com.setupFee)}</strong></span>` : ''}
                ${!com.isRetainer && com.projectFee > 0 ? `<span class="badge badge-brand">Project Fee: <strong class="mono">${formatZar(com.projectFee)}</strong> (${stages.length} stages)</span>` : ''}
                ${com.isRetainer ? `<span class="badge badge-sky">Monthly: <strong class="mono">${formatZar(com.monthlyFee)}/mo</strong> (Day ${p.billingDay || 1})</span>` : ''}
              </div>

              ${!com.isRetainer ? `
                <div class="flex flex-wrap gap-2 mt-3" style="gap:6px">
                  <button class="btn btn-xs ${p.seoPitchedAt ? 'btn-primary' : ''}" data-toggle-seo-pitched="${esc(p.id)}" title="Dial 6: Track #4 Upsell Pack (SEO, Analytics, QR, Flyers & Social) pitched at handover">
                    ${p.seoPitchedAt ? '✓ #4 Upsell Pitched' : '+ Mark #4 Upsell Pitched'}
                  </button>
                  <button class="btn btn-xs ${p.seoAccepted ? 'btn-primary' : ''}" data-toggle-seo-accepted="${esc(p.id)}" title="Dial 6: Mark client accepted monthly #4 Upsell Pack retainer">
                    ${p.seoAccepted ? '✓ #4 Upsell Accepted' : 'Mark #4 Upsell Accepted'}
                  </button>
                </div>
              ` : ''}
            </div>

            <div>
              <div class="flex justify-between text-xs" style="margin-bottom:6px">
                <span class="text-muted">Tasks (${(p.tasks || []).filter((t) => t.column === 'Done').length}/${(p.tasks || []).length})</span>
                <span class="mono font-semibold">${pct}%</span>
              </div>
              <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
              <div class="flex items-center justify-between text-xs text-muted mt-3">
                <span>${icon('clock', 12)} <span class="mono">${hrs}h</span> tracked · ${(p.attachments || []).length} files</span>
                ${!com.isRetainer && stages.length ? `<span class="mono">Stages Paid: ${formatZar(com.stagesPaid)} / ${formatZar(com.stagesTotal)}</span>` : ''}
              </div>
            </div>

            <div class="flex items-center justify-between gap-2 flex-wrap" style="padding-top:10px;border-top:1px solid var(--border)">
              <div class="flex gap-2">
                <button class="btn btn-primary btn-sm" data-open-project="${esc(p.id)}">Open PM Workspace →</button>
                <button class="btn btn-sm" data-open-portal="${esc(p.id)}">${icon('external', 13)} Client Portal</button>
              </div>
              <div class="flex gap-2">
                <button class="btn btn-xs btn-ghost" data-toggle-archive="${esc(p.id)}">
                  ${icon('archive', 13)} ${p.status === 'Current' ? 'Archive' : 'Restore'}
                </button>
                <button class="btn btn-xs btn-danger" data-del-project="${esc(p.id)}">Delete</button>
              </div>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function renderClientDirectory() {
  const { clients, projects, invoices } = store.state;
  if (!clients.length) {
    return `
      <div class="card" style="text-align:center;padding:38px 20px">
        <div class="text-muted text-sm mb-3">No clients added yet.</div>
        <button class="btn btn-primary" id="pm-empty-client">${icon('plus')} Add Your First Client</button>
      </div>
    `;
  }
  return `
    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>Client & Company</th>
            <th>Contact</th>
            <th>Projects & Retainers</th>
            <th>Total Paid (ZAR)</th>
            <th>Client Since</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          ${clients.map((cl) => {
            const clProjects = projects.filter((p) => p.clientId === cl.id);
            const paidSum = invoices
              .filter((inv) => inv.clientId === cl.id && inv.status === 'Paid')
              .reduce((s, inv) => s + calculateInvoiceTotalZar(inv), 0);
            return `
              <tr>
                <td>
                  <div class="font-semibold">${esc(cl.company)}</div>
                  <div class="text-xs text-muted">${esc(cl.name)} · ${esc(cl.industry)}</div>
                </td>
                <td>
                  <div class="mono text-xs">${esc(cl.phone)}</div>
                  <div class="text-xs text-muted">${esc(cl.email)}</div>
                </td>
                <td class="text-xs">
                  ${clProjects.map((p) => `<button class="btn btn-xs" style="margin:2px" data-open-project="${esc(p.id)}">${esc(p.name)} (${p.billingType === 'monthly_retainer' ? 'Retainer' : 'Once-Off'})</button>`).join('') || '<span class="text-muted">None</span>'}
                </td>
                <td class="mono font-semibold">${formatZar(paidSum)}</td>
                <td class="mono text-xs text-muted">${esc(cl.since)}</td>
                <td>
                  <button class="btn btn-xs btn-danger" data-del-client="${esc(cl.id)}">Delete</button>
                </td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function renderProjectWorkspace(projectId) {
  const project = store.state.projects.find((p) => p.id === projectId);
  if (!project) {
    store.ui.selectedProjectId = null;
    return renderClients();
  }
  const client = store.state.clients.find((c) => c.id === project.clientId);
  const pct = getProjectProgress(project);
  const totalSec = getProjectTotalSeconds(project);
  const totalHours = totalSec / 3600;
  const com = calculateProjectCommercials(project);
  const effRate = totalHours > 0.1 ? Math.round(com.totalContractZar / totalHours) : 0;
  const isTimingThis = store.ui.activeTimer?.projectId === project.id;

  return `
    <div class="flex items-center justify-between flex-wrap gap-3 mb-4">
      <div>
        <button class="btn btn-xs btn-ghost" id="pm-back-list" style="margin-bottom:6px">← Back to Projects</button>
        <div class="flex items-center gap-2 flex-wrap">
          <h2 style="margin:0;font-size:20px;font-weight:750;letter-spacing:-0.02em">${esc(project.name)}</h2>
          <span class="badge ${com.isRetainer ? 'badge-sky' : 'badge-brand'}">${com.isRetainer ? 'Monthly Retainer' : 'Once-Off Staged Project'}</span>
          <span class="badge">${esc(project.status)}</span>
        </div>
        <p class="text-muted text-sm" style="margin:3px 0 0">${client ? `${esc(client.company)} (${esc(client.name)})` : ''} · Progress <strong class="mono">${pct}%</strong></p>
      </div>
      <div class="flex gap-2 flex-wrap">
        <button class="btn btn-danger btn-sm" id="pm-del-project">Delete Project</button>
        <button class="btn" data-open-portal="${esc(project.id)}">${icon('external')} Preview Client Portal</button>
        <button class="btn btn-primary" id="pm-add-task">${icon('plus')} Add Task</button>
      </div>
    </div>

    <!-- Commercial Pricing & Staged Payments Card -->
    <div class="card mb-4">
      <div class="card-header flex-wrap">
        <div>
          <h3 class="card-title">Commercial Structure & Staged Billing (ZAR · No Tax)</h3>
          <p class="card-subtitle">
            ${com.isRetainer
              ? 'Monthly Retainer: Admin/Onboarding Fee + Software Setup Fee + Recurring Monthly Fee'
              : 'Once-Off Project: Admin/Onboarding Fee + Software Setup Fee + Project Fee Paid in Stages'}
          </p>
        </div>
        <div class="flex gap-2 flex-wrap">
          ${com.upfrontTotal > 0 ? `<button class="btn btn-xs" id="pm-inv-upfront">${icon('receipt', 12)} Invoice Upfront Fees (${formatZar(com.upfrontTotal)})</button>` : ''}
          ${com.isRetainer ? `<button class="btn btn-xs btn-primary" id="pm-inv-monthly">${icon('receipt', 12)} Invoice Monthly (${formatZar(com.monthlyFee)})</button>` : `<button class="btn btn-xs btn-primary" id="pm-add-stage">${icon('plus', 12)} Add Payment Stage</button>`}
        </div>
      </div>

      <div class="kpi-grid" style="margin-bottom:${!com.isRetainer ? '14px' : '0'}">
        <div class="kpi-card">
          <div class="kpi-label"><span>Admin / Onboarding Fee</span><span class="badge">Once-Off</span></div>
          <div class="kpi-value" style="font-size:20px">${formatZar(com.adminFee)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>Software Setup Fee</span><span class="badge">Once-Off</span></div>
          <div class="kpi-value" style="font-size:20px">${formatZar(com.setupFee)}</div>
        </div>
        ${com.isRetainer ? `
          <div class="kpi-card">
            <div class="kpi-label"><span>Monthly Retainer Fee</span><span class="badge badge-sky">Day ${project.billingDay || 1}</span></div>
            <div class="kpi-value" style="font-size:20px">${formatZar(com.monthlyFee)}<span class="text-xs text-muted">/mo</span></div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label"><span>Retainer Status</span><span class="badge badge-brand">${esc(project.retainerStatus || 'Active')}</span></div>
            <div class="kpi-value" style="font-size:20px">${formatZar(com.upfrontTotal + com.monthlyFee)}</div>
            <div class="kpi-meta text-xs">Month 1 total (upfront + month 1)</div>
          </div>
        ` : `
          <div class="kpi-card">
            <div class="kpi-label"><span>Project Fee (Staged)</span><span class="badge badge-brand">${(project.paymentStages || []).length} stages</span></div>
            <div class="kpi-value" style="font-size:20px">${formatZar(com.projectFee)}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label"><span>Total Once-Off Value</span><span class="badge">No VAT</span></div>
            <div class="kpi-value" style="font-size:20px">${formatZar(com.totalContractZar)}</div>
            <div class="kpi-meta text-xs">Stages paid: ${formatZar(com.stagesPaid)}</div>
          </div>
        `}
      </div>

      ${!com.isRetainer ? `
        <div class="flex-col gap-2">
          ${(project.paymentStages || []).map((st, idx) => `
            <div class="flex items-center justify-between gap-3 flex-wrap" style="padding:10px 12px;border-radius:9px;background:var(--surface-elevated);border:1px solid var(--border)">
              <div>
                <div class="font-semibold text-sm">${idx + 1}. ${esc(st.label)}</div>
                <div class="text-xs text-muted">${st.dueDate ? `Due ${formatDate(st.dueDate)}` : 'Milestone triggered'}</div>
              </div>
              <div class="flex items-center gap-2 flex-wrap">
                <span class="mono font-bold text-sm">${formatZar(st.amountZar)}</span>
                <span class="badge ${st.status === 'Paid' ? 'badge-brand' : st.status === 'Invoiced' ? 'badge-sky' : 'badge-amber'}">${esc(st.status)}</span>
                ${st.status !== 'Paid' ? `<button class="btn btn-xs btn-primary" data-inv-stage="${esc(st.id)}">Invoice Stage</button>` : ''}
                <button class="btn btn-xs" data-toggle-stage-paid="${esc(st.id)}">${st.status === 'Paid' ? 'Undo Paid' : 'Mark Paid'}</button>
                <button class="btn btn-xs btn-ghost" data-del-stage="${esc(st.id)}">✕</button>
              </div>
            </div>
          `).join('') || `<div class="text-xs text-muted">No payment stages defined yet — click <strong>+ Add Payment Stage</strong> above.</div>`}
        </div>
      ` : ''}
    </div>

    <!-- Per-Project Kanban Board -->
    <div class="card mb-4">
      <div class="card-header">
        <div>
          <h3 class="card-title">Project Kanban Board</h3>
          <p class="card-subtitle">Drag tasks across columns. Tasks tagged "Portal" appear automatically on the Client-Facing Status Portal.</p>
        </div>
        <span class="mono text-xs text-muted">${pct}% complete</span>
      </div>
      <div class="kanban-board" id="pm-kanban">
        ${TASK_COLUMNS.map((col) => {
          const tasks = (project.tasks || []).filter((t) => t.column === col);
          return `
            <div class="kanban-col" style="flex:1;min-width:225px" data-task-col="${esc(col)}">
              <div class="kanban-col-head">
                <span class="font-bold text-sm">${esc(col)}</span>
                <span class="badge mono">${tasks.length}</span>
              </div>
              <div class="kanban-col-body">
                ${tasks.map((t) => `
                  <div class="kanban-card" draggable="true" data-drag-task="${esc(t.id)}">
                    <div class="flex items-center justify-between gap-2">
                      <span class="badge ${t.priority === 'High' ? 'badge-red' : t.priority === 'Medium' ? 'badge-amber' : ''}" style="font-size:10px">${esc(t.priority)}</span>
                      ${t.clientVisible ? `<span class="badge badge-brand" style="font-size:10px">Portal</span>` : `<span class="badge" style="font-size:10px">Internal</span>`}
                    </div>
                    <div class="font-semibold text-sm mt-2">${esc(t.title)}</div>
                    <div class="flex items-center justify-between mt-3 text-xs text-muted">
                      <span class="mono">${t.dueDate ? formatDate(t.dueDate) : 'No due date'}</span>
                      <div class="flex gap-2">
                        <button class="btn btn-xs btn-ghost" data-toggle-vis="${esc(t.id)}">${t.clientVisible ? '👁' : '🔒'}</button>
                        <button class="btn btn-xs btn-ghost" data-del-task="${esc(t.id)}">✕</button>
                      </div>
                    </div>
                  </div>
                `).join('') || `<div class="text-xs text-muted" style="text-align:center;padding:16px;border:1px dashed var(--border);border-radius:8px">Drop task here</div>`}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>

    <!-- Bottom Row: Time Tracker + File Attachments + Client Portal Controls -->
    <div class="grid-3">
      <div class="card">
        <div class="card-header">
          <div><h3 class="card-title">Time Tracker</h3><p class="card-subtitle">Live stopwatch & manual logs</p></div>
          <span class="badge badge-sky mono">${totalHours.toFixed(1)}h</span>
        </div>
        <div style="padding:14px;border-radius:10px;background:var(--bg-subtle);border:1px solid var(--border);text-align:center">
          <div class="mono" id="pm-live-clock" style="font-size:26px;font-weight:750">${formatDuration(totalSec)}</div>
          <div class="text-xs text-muted mt-2">${effRate ? `Effective rate: <strong class="mono">${formatZar(effRate)}/hr</strong>` : 'Start timer to track billable velocity'}</div>
          <div class="flex gap-2 mt-3" style="justify-content:center">
            ${isTimingThis ? `<button class="btn btn-danger btn-sm" id="pm-stop-timer">${icon('square', 13)} Stop & Log</button>` : `<button class="btn btn-primary btn-sm" id="pm-start-timer">${icon('play', 13)} Start Timer</button>`}
            <button class="btn btn-sm" id="pm-manual-time">+ Log Hours</button>
          </div>
        </div>
        <div class="flex-col gap-2 mt-3">
          ${(project.timeEntries || []).slice(0, 8).map((e) => `
            <div class="flex items-center justify-between gap-2 text-xs" style="padding:7px 9px;border-radius:8px;background:var(--surface-elevated);border:1px solid var(--border)">
              <div class="truncate" style="max-width:170px"><div class="font-semibold truncate">${esc(e.taskTitle)}</div><div class="text-muted">${esc(e.date)}</div></div>
              <div class="flex items-center gap-2">
                <span class="mono font-semibold">${(e.durationSec / 3600).toFixed(2)}h</span>
                <button class="btn btn-xs btn-ghost" data-del-time="${esc(e.id)}" title="Delete time log" style="padding:1px 5px">✕</button>
              </div>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div><h3 class="card-title">File Attachments</h3><p class="card-subtitle">Deliverables, briefs & assets</p></div>
          <button class="btn btn-xs btn-primary" id="pm-upload-file-btn">${icon('paperclip', 12)} Attach</button>
          <input type="file" id="pm-file-input" style="display:none" multiple />
        </div>
        <div class="flex-col gap-2">
          ${(project.attachments || []).map((f) => `
            <div class="flex items-center justify-between gap-2" style="padding:9px 10px;border-radius:8px;background:var(--surface-elevated);border:1px solid var(--border)">
              <div style="min-width:0"><div class="font-semibold text-xs truncate">${esc(f.name)}</div><div class="text-xs text-muted">${esc(f.sizeLabel)} · ${esc(f.uploadedAt)}</div></div>
              <div class="flex items-center gap-2">
                <button class="btn btn-xs ${f.clientVisible ? 'btn-primary' : ''}" data-toggle-file-vis="${esc(f.id)}">${f.clientVisible ? 'Client' : 'Internal'}</button>
                <button class="btn btn-xs btn-ghost" data-del-file="${esc(f.id)}">✕</button>
              </div>
            </div>
          `).join('') || `<div class="text-xs text-muted" style="padding:18px 0">No deliverables attached yet.</div>`}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div><h3 class="card-title">Client Status Portal</h3><p class="card-subtitle">Branded Greenway Solutions live view</p></div>
          <span class="badge ${project.portalEnabled ? 'badge-brand' : 'badge-red'}">${project.portalEnabled ? 'Live' : 'Hidden'}</span>
        </div>
        <div class="field mb-3">
          <label>Client-Visible Update Banner</label>
          <textarea class="textarea" id="pm-portal-msg" style="min-height:84px">${esc(project.portalMessage || '')}</textarea>
        </div>
        <div class="flex flex-wrap gap-2">
          <button class="btn btn-sm btn-primary" id="pm-save-portal-msg">Update Note</button>
          <button class="btn btn-sm" data-open-portal="${esc(project.id)}">${icon('external', 13)} Open Portal</button>
          <button class="btn btn-sm" id="pm-copy-portal-link">${icon('copy', 13)} Copy Link</button>
        </div>
      </div>
    </div>
  `;
}

export function renderClientPortal(projectId) {
  const project = store.state.projects.find((p) => p.id === projectId);
  if (!project) {
    return `<div class="portal-wrap"><div class="card"><h2>Portal Not Found</h2><button class="btn mt-3" id="portal-back-bos">Return to Greenway BOS</button></div></div>`;
  }
  const client = store.state.clients.find((c) => c.id === project.clientId);
  const { company } = store.state;
  const visibleTasks = (project.tasks || []).filter((t) => t.clientVisible);
  const doneCount = visibleTasks.filter((t) => t.column === 'Done').length;
  const pct = visibleTasks.length ? Math.round((doneCount / visibleTasks.length) * 100) : 0;
  const visibleFiles = (project.attachments || []).filter((f) => f.clientVisible);
  const projectInvoices = store.state.invoices.filter((i) => i.projectId === project.id || i.clientId === project.clientId);

  return `
    <div class="portal-wrap">
      <div class="flex items-center justify-between flex-wrap gap-3 mb-4" style="padding-bottom:18px;border-bottom:1px solid var(--border)">
        <div class="flex items-center gap-3">
          <div class="brand-mark">${GREENWAY_LOGO_SVG}</div>
          <div>
            <div style="font-size:16px;font-weight:750">${esc(company.name)}</div>
            <div class="text-xs text-muted">${esc(company.tagline)} · Client Project Portal</div>
          </div>
        </div>
        <button class="btn btn-sm" id="portal-back-bos">← Return to Founder BOS</button>
      </div>

      <div class="card mb-4">
        <div class="flex items-center justify-between flex-wrap gap-3">
          <div>
            <span class="badge badge-brand mb-3">${project.billingType === 'monthly_retainer' ? 'Monthly Retainer' : 'Staged Project'}</span>
            <h1 style="margin:6px 0 4px;font-size:24px;font-weight:750">${esc(project.name)}</h1>
            <div class="text-sm text-muted">Prepared for <strong>${esc(client?.company || 'Client')}</strong></div>
          </div>
          <div style="text-align:right">
            <div class="mono" style="font-size:32px;font-weight:800;color:var(--brand)">${pct}%</div>
            <div class="text-xs text-muted">${doneCount} of ${visibleTasks.length} milestones complete</div>
          </div>
        </div>
        <div class="progress-track mt-4"><div class="progress-fill" style="width:${pct}%"></div></div>
        ${project.portalMessage ? `<div class="mt-4" style="padding:12px 14px;border-radius:10px;background:var(--brand-soft);border:1px solid var(--brand-border);font-size:13.5px"><strong>Latest Update:</strong> ${esc(project.portalMessage)}</div>` : ''}
      </div>

      <div class="grid-2">
        <div class="card">
          <h3 class="card-title mb-3">Milestone & Deliverable Status</h3>
          <div class="flex-col gap-2">
            ${visibleTasks.map((t) => `
              <div class="flex items-center justify-between gap-2" style="padding:10px 12px;border-radius:9px;background:var(--surface-elevated);border:1px solid var(--border)">
                <div><div class="font-semibold text-sm">${esc(t.title)}</div><div class="text-xs text-muted">Due: ${t.dueDate ? formatDate(t.dueDate) : 'TBD'}</div></div>
                <span class="badge ${t.column === 'Done' ? 'badge-brand' : t.column === 'In Progress' ? 'badge-sky' : t.column === 'Review' ? 'badge-amber' : ''}">${esc(t.column)}</span>
              </div>
            `).join('') || `<div class="text-sm text-muted">No milestones shared yet.</div>`}
          </div>
        </div>

        <div class="flex-col gap-4">
          <div class="card">
            <h3 class="card-title mb-3">Shared Deliverables</h3>
            <div class="flex-col gap-2">
              ${visibleFiles.map((f) => `
                <div class="flex items-center justify-between" style="padding:9px 11px;border-radius:8px;background:var(--surface-elevated);border:1px solid var(--border)">
                  <div><div class="font-semibold text-xs">${esc(f.name)}</div><div class="text-xs text-muted">${esc(f.sizeLabel)} · ${esc(f.uploadedAt)}</div></div>
                  <span class="badge badge-brand">Ready</span>
                </div>
              `).join('') || `<div class="text-sm text-muted">No deliverables uploaded yet.</div>`}
            </div>
          </div>

          <div class="card">
            <h3 class="card-title mb-3">Billing & Invoices (ZAR · Non-VAT)</h3>
            <div class="flex-col gap-2">
              ${projectInvoices.map((inv) => `
                <div class="flex items-center justify-between" style="padding:9px 11px;border-radius:8px;background:var(--surface-elevated);border:1px solid var(--border)">
                  <div><div class="mono font-semibold text-xs">${esc(inv.invoiceNumber)}</div><div class="text-xs text-muted">Due ${formatDate(inv.dueDate)}</div></div>
                  <div class="flex items-center gap-2"><span class="mono font-bold text-sm">${formatZar(calculateInvoiceTotalZar(inv))}</span><span class="badge ${inv.status === 'Paid' ? 'badge-brand' : 'badge-amber'}">${esc(inv.status)}</span></div>
                </div>
              `).join('') || `<div class="text-sm text-muted">No invoices issued yet.</div>`}
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

function openNewClientModal() {
  openModal({
    title: 'Add New Client',
    bodyHtml: `
      <form id="new-client-form" class="form-grid">
        <div class="field"><label>Company Name *</label><input class="input" name="company" required /></div>
        <div class="field"><label>Primary Contact *</label><input class="input" name="name" required /></div>
        <div class="field"><label>Email</label><input class="input" name="email" /></div>
        <div class="field"><label>Phone</label><input class="input mono" name="phone" /></div>
        <div class="field span-2"><label>Industry</label><input class="input" name="industry" /></div>
      </form>
    `,
    footerHtml: `<button class="btn" id="nc-cancel">Cancel</button><button class="btn btn-primary" id="nc-save">Save Client</button>`,
    onMount(modalRoot, close) {
      modalRoot.querySelector('#nc-cancel')?.addEventListener('click', close);
      modalRoot.querySelector('#nc-save')?.addEventListener('click', () => {
        const form = modalRoot.querySelector('#new-client-form');
        if (!form.reportValidity()) return;
        const fd = new FormData(form);
        const client = {
          id: `cl_${Date.now()}`,
          contactId: null,
          company: String(fd.get('company')).trim(),
          name: String(fd.get('name')).trim(),
          email: String(fd.get('email') || '').trim(),
          phone: String(fd.get('phone') || '').trim(),
          industry: String(fd.get('industry') || 'General').trim(),
          since: todayIso(),
          notes: '',
        };
        store.update((s) => ({ ...s, clients: [client, ...s.clients] }));
        close();
        showToast(`Added client ${client.company}`);
      });
    },
  });
}

function openNewProjectModal() {
  const clients = store.state.clients || [];
  if (!clients.length) {
    showToast('Add a client first, then create their project');
    openNewClientModal();
    return;
  }

  let draftStages = [
    { label: 'Stage 1 — Kickoff Deposit (50%)', amountZar: 15000, dueDate: todayIso() },
    { label: 'Stage 2 — Mid-Build Milestone (25%)', amountZar: 7500, dueDate: '' },
    { label: 'Stage 3 — Final Handover (25%)', amountZar: 7500, dueDate: '' },
  ];

  openModal({
    title: 'Create New Project — Once-Off or Monthly Retainer',
    wide: true,
    bodyHtml: `
      <form id="new-proj-form" class="form-grid">
        <div class="field">
          <label>Client *</label>
          <select class="select" name="clientId" required>
            ${clients.map((c) => `<option value="${esc(c.id)}">${esc(c.company)} (${esc(c.name)})</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label>Engagement Type *</label>
          <select class="select" name="billingType" id="np-billing-type">
            <option value="once_off">Once-Off Project (Admin/Onboard + Staged Project Fee)</option>
            <option value="monthly_retainer">Monthly Retainer (Admin/Onboard + Software Setup + Monthly Fee)</option>
          </select>
        </div>
        <div class="field span-2"><label>Project Name *</label><input class="input" name="name" required placeholder="e.g. Custom Sales System & Brand Build" /></div>

        <!-- Commercial Fee Breakdown -->
        <div class="field">
          <label>Admin / Onboarding Fee (ZAR · Once-Off)</label>
          <input class="input mono" type="number" min="0" name="adminOnboardFeeZar" value="2500" />
        </div>
        <div class="field">
          <label>Software Setup Fee (ZAR · Once-Off)</label>
          <input class="input mono" type="number" min="0" name="softwareSetupFeeZar" value="3500" />
        </div>

        <!-- Once-Off Project Fee & Payment Stages -->
        <div class="field" id="np-onceoff-fee">
          <label>Project Fee (ZAR · Paid in Stages)</label>
          <input class="input mono" type="number" min="0" id="np-project-fee-input" name="projectFeeZar" value="30000" />
        </div>
        <div class="field" id="np-target-date">
          <label>Target Delivery Date</label>
          <input class="input mono" type="date" name="targetEndDate" value="${todayIso()}" />
        </div>

        <!-- Monthly Retainer Fields -->
        <div class="field" id="np-retainer-fee" style="display:none">
          <label>Monthly Retainer Fee (ZAR / month) *</label>
          <input class="input mono" type="number" min="0" name="monthlyFeeZar" value="8500" />
        </div>
        <div class="field" id="np-billing-day" style="display:none">
          <label>Monthly Billing Day (1–28)</label>
          <input class="input mono" type="number" min="1" max="28" name="billingDay" value="1" />
        </div>

        <div class="span-2" id="np-stages-section" style="padding:12px;border-radius:10px;background:var(--bg-subtle);border:1px solid var(--border)">
          <div class="flex items-center justify-between mb-3">
            <div>
              <strong class="text-sm">Project Fee Payment Stages</strong>
              <div class="text-xs text-muted">Split the once-off project fee into milestone stages you can invoice in 1 click.</div>
            </div>
            <div class="flex gap-2">
              <button type="button" class="btn btn-xs" id="np-autosplit-btn">Auto-Split 50/25/25</button>
              <button type="button" class="btn btn-xs btn-primary" id="np-add-stage-btn">+ Add Stage</button>
            </div>
          </div>
          <div id="np-stages-list" class="flex-col gap-2"></div>
        </div>

        <div class="field span-2"><label>Project Summary / Scope</label><textarea class="textarea" name="summary" placeholder="Deliverables, milestones, included software setup..."></textarea></div>
      </form>
    `,
    footerHtml: `<button class="btn" id="np-cancel">Cancel</button><button class="btn btn-primary" id="np-save">Create Project</button>`,
    onMount(modalRoot, close) {
      const typeSel = modalRoot.querySelector('#np-billing-type');
      const stagesListEl = modalRoot.querySelector('#np-stages-list');

      const renderStagesInputs = () => {
        stagesListEl.innerHTML = draftStages.map((st, idx) => `
          <div class="flex items-center gap-2">
            <input class="input" data-st-label="${idx}" value="${esc(st.label)}" placeholder="Stage label" style="flex:1" />
            <input class="input mono" type="number" data-st-amt="${idx}" value="${st.amountZar}" placeholder="ZAR" style="width:115px" />
            <input class="input mono" type="date" data-st-date="${idx}" value="${esc(st.dueDate || '')}" style="width:138px" />
            <button type="button" class="btn btn-xs btn-ghost" data-st-del="${idx}">✕</button>
          </div>
        `).join('');

        stagesListEl.querySelectorAll('[data-st-label]').forEach((el) => {
          el.addEventListener('input', () => { draftStages[Number(el.getAttribute('data-st-label'))].label = el.value; });
        });
        stagesListEl.querySelectorAll('[data-st-amt]').forEach((el) => {
          el.addEventListener('input', () => { draftStages[Number(el.getAttribute('data-st-amt'))].amountZar = Number(el.value) || 0; });
        });
        stagesListEl.querySelectorAll('[data-st-date]').forEach((el) => {
          el.addEventListener('change', () => { draftStages[Number(el.getAttribute('data-st-date'))].dueDate = el.value; });
        });
        stagesListEl.querySelectorAll('[data-st-del]').forEach((el) => {
          el.addEventListener('click', () => {
            draftStages.splice(Number(el.getAttribute('data-st-del')), 1);
            renderStagesInputs();
          });
        });
      };

      const syncType = () => {
        const isRet = typeSel.value === 'monthly_retainer';
        modalRoot.querySelector('#np-onceoff-fee').style.display = isRet ? 'none' : 'flex';
        modalRoot.querySelector('#np-target-date').style.display = isRet ? 'none' : 'flex';
        modalRoot.querySelector('#np-stages-section').style.display = isRet ? 'none' : 'block';
        modalRoot.querySelector('#np-retainer-fee').style.display = isRet ? 'flex' : 'none';
        modalRoot.querySelector('#np-billing-day').style.display = isRet ? 'flex' : 'none';
      };

      renderStagesInputs();
      syncType();
      typeSel.addEventListener('change', syncType);

      modalRoot.querySelector('#np-autosplit-btn')?.addEventListener('click', () => {
        const fee = Number(modalRoot.querySelector('#np-project-fee-input')?.value) || 0;
        const s1 = Math.round(fee * 0.5);
        const s2 = Math.round(fee * 0.25);
        const s3 = Math.max(0, fee - s1 - s2);
        draftStages = [
          { label: 'Stage 1 — Kickoff Deposit (50%)', amountZar: s1, dueDate: todayIso() },
          { label: 'Stage 2 — Mid-Build Milestone (25%)', amountZar: s2, dueDate: '' },
          { label: 'Stage 3 — Final Handover (25%)', amountZar: s3, dueDate: '' },
        ];
        renderStagesInputs();
      });

      modalRoot.querySelector('#np-add-stage-btn')?.addEventListener('click', () => {
        draftStages.push({ label: `Stage ${draftStages.length + 1} — Milestone`, amountZar: 5000, dueDate: '' });
        renderStagesInputs();
      });

      modalRoot.querySelector('#np-cancel')?.addEventListener('click', close);
      modalRoot.querySelector('#np-save')?.addEventListener('click', () => {
        const form = modalRoot.querySelector('#new-proj-form');
        if (!form.reportValidity()) return;
        const fd = new FormData(form);
        const billingType = String(fd.get('billingType') || 'once_off');
        const adminOnboardFeeZar = Number(fd.get('adminOnboardFeeZar')) || 0;
        const softwareSetupFeeZar = Number(fd.get('softwareSetupFeeZar')) || 0;
        const projectFeeZar = billingType === 'once_off' ? (Number(fd.get('projectFeeZar')) || 0) : 0;
        const monthlyFeeZar = billingType === 'monthly_retainer' ? (Number(fd.get('monthlyFeeZar')) || 0) : 0;

        const proj = {
          id: `proj_${Date.now()}`,
          clientId: String(fd.get('clientId')),
          name: String(fd.get('name')).trim(),
          status: 'Current',
          billingType,
          adminOnboardFeeZar,
          softwareSetupFeeZar,
          projectFeeZar,
          monthlyFeeZar,
          billingDay: Number(fd.get('billingDay')) || 1,
          retainerStatus: 'Active',
          paymentStages: billingType === 'once_off'
            ? draftStages.map((s, idx) => ({ id: `ps_${Date.now()}_${idx}`, ...s, status: 'Pending' }))
            : [],
          summary: String(fd.get('summary') || '').trim(),
          startDate: todayIso(),
          targetEndDate: String(fd.get('targetEndDate') || ''),
          portalEnabled: true,
          portalMessage: 'Kickoff underway — live milestones will appear here.',
          tasks: [
            { id: `t_${Date.now()}`, title: 'Onboarding, admin & software setup', column: 'In Progress', priority: 'High', dueDate: todayIso(), clientVisible: true },
          ],
          timeEntries: [],
          attachments: [],
        };
        store.update((s) => ({ ...s, projects: [proj, ...s.projects] }));
        close();
        showToast(`Created ${billingType === 'monthly_retainer' ? 'Monthly Retainer' : 'Once-Off Staged Project'}: ${proj.name}`);
      });
    },
  });
}

export function bindClients(root) {
  root.querySelectorAll('[data-cl-tab]').forEach((btn) => {
    btn.addEventListener('click', () => store.setUi({ clientsTab: btn.getAttribute('data-cl-tab') }));
  });
  root.querySelector('#pm-go-retainers')?.addEventListener('click', () => store.navigate('finance', { financeTab: 'retainers' }));
  root.querySelector('#pm-new-client')?.addEventListener('click', openNewClientModal);
  root.querySelector('#pm-empty-client')?.addEventListener('click', openNewClientModal);
  root.querySelector('#pm-new-project')?.addEventListener('click', openNewProjectModal);
  root.querySelector('#pm-empty-project')?.addEventListener('click', openNewProjectModal);

  root.querySelectorAll('[data-open-project]').forEach((btn) => {
    btn.addEventListener('click', () => store.setUi({ selectedProjectId: btn.getAttribute('data-open-project') }));
  });
  root.querySelectorAll('[data-open-portal]').forEach((btn) => {
    btn.addEventListener('click', () => store.navigate('portal', { portalProjectId: btn.getAttribute('data-open-portal') }));
  });
  root.querySelectorAll('[data-toggle-archive]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-toggle-archive');
      store.update((s) => ({
        ...s,
        projects: s.projects.map((p) => (p.id === id ? { ...p, status: p.status === 'Current' ? 'Old' : 'Current' } : p)),
      }));
      showToast('Updated project archive status');
    });
  });

  root.querySelectorAll('[data-toggle-seo-pitched]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-toggle-seo-pitched');
      const nowIso = new Date().toISOString();
      store.update((s) => ({
        ...s,
        projects: s.projects.map((p) => (p.id === id ? { ...p, seoPitchedAt: p.seoPitchedAt ? null : nowIso } : p)),
      }));
      showToast('Updated Dial 6 SEO handover pitch status');
    });
  });

  root.querySelectorAll('[data-toggle-seo-accepted]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-toggle-seo-accepted');
      const nowIso = new Date().toISOString();
      store.update((s) => ({
        ...s,
        projects: s.projects.map((p) => {
          if (p.id !== id) return p;
          const next = !p.seoAccepted;
          return { ...p, seoAccepted: next, seoPitchedAt: next ? (p.seoPitchedAt || nowIso) : p.seoPitchedAt };
        }),
      }));
      showToast('Updated Dial 6 SEO retainer acceptance');
    });
  });

  const deleteProjectById = (pid) => {
    const p = store.state.projects.find((x) => x.id === pid);
    if (store.ui.activeTimer?.projectId === pid) store.ui.activeTimer = null;
    if (store.ui.selectedProjectId === pid) store.ui.selectedProjectId = null;
    store.update(
      (s) => ({
        ...s,
        projects: s.projects.filter((x) => x.id !== pid),
      }),
      { immediate: true }
    );
    showToast(`Deleted project "${p?.name || 'Project'}" & synced to Supabase`);
  };

  root.querySelectorAll('[data-del-project]').forEach((btn) => {
    btn.addEventListener('click', () => deleteProjectById(btn.getAttribute('data-del-project')));
  });

  root.querySelectorAll('[data-del-client]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cid = btn.getAttribute('data-del-client');
      const cl = store.state.clients.find((x) => x.id === cid);
      const removedProjIds = new Set(store.state.projects.filter((p) => p.clientId === cid).map((p) => p.id));
      if (store.ui.activeTimer && removedProjIds.has(store.ui.activeTimer.projectId)) store.ui.activeTimer = null;
      if (store.ui.selectedProjectId && removedProjIds.has(store.ui.selectedProjectId)) store.ui.selectedProjectId = null;
      store.update(
        (s) => ({
          ...s,
          clients: s.clients.filter((c) => c.id !== cid),
          projects: s.projects.filter((p) => p.clientId !== cid),
          invoices: s.invoices.filter((i) => i.clientId !== cid),
        }),
        { immediate: true }
      );
      showToast(`Deleted client ${cl?.company || 'Client'} & linked projects`);
    });
  });

  const projectId = store.ui.selectedProjectId;
  if (!projectId) return;
  const project = store.state.projects.find((p) => p.id === projectId);
  if (!project) return;
  const com = calculateProjectCommercials(project);

  root.querySelector('#pm-back-list')?.addEventListener('click', () => store.setUi({ selectedProjectId: null }));
  root.querySelector('#pm-del-project')?.addEventListener('click', () => deleteProjectById(projectId));

  // Commercial Invoicing & Payment Stages Handlers
  root.querySelector('#pm-inv-upfront')?.addEventListener('click', () => {
    const items = [];
    if (com.adminFee > 0) items.push({ description: `${project.name} — Admin / Onboarding Fee`, unitPriceZar: com.adminFee });
    if (com.setupFee > 0) items.push({ description: `${project.name} — Software Setup Fee`, unitPriceZar: com.setupFee });
    if (!items.length) return;
    createInvoiceFromItems({ clientId: project.clientId, projectId: project.id, items });
  });

  root.querySelector('#pm-inv-monthly')?.addEventListener('click', () => {
    const monthLabel = new Date().toLocaleDateString('en-ZA', { month: 'short', year: 'numeric' });
    store.update((s) => ({
      ...s,
      projects: s.projects.map((p) => (p.id === project.id ? { ...p, lastInvoicedMonth: todayIso().slice(0, 7) } : p)),
    }));
    createInvoiceFromItems({
      clientId: project.clientId,
      projectId: project.id,
      isRetainerInvoice: true,
      items: [{ description: `${project.name} — Monthly Retainer (${monthLabel})`, unitPriceZar: com.monthlyFee }],
    });
  });

  root.querySelector('#pm-add-stage')?.addEventListener('click', () => {
    openModal({
      title: 'Add Project Payment Stage',
      bodyHtml: `
        <form id="add-stage-form" class="form-grid">
          <div class="field span-2"><label>Stage Label *</label><input class="input" name="label" required placeholder="e.g. Stage 4 — Additional Scope" /></div>
          <div class="field"><label>Amount (ZAR) *</label><input class="input mono" type="number" name="amountZar" value="5000" required /></div>
          <div class="field"><label>Due Date</label><input class="input mono" type="date" name="dueDate" value="${todayIso()}" /></div>
        </form>
      `,
      footerHtml: `<button class="btn" id="as-cancel">Cancel</button><button class="btn btn-primary" id="as-save">Add Stage</button>`,
      onMount(modalRoot, close) {
        modalRoot.querySelector('#as-cancel')?.addEventListener('click', close);
        modalRoot.querySelector('#as-save')?.addEventListener('click', () => {
          const form = modalRoot.querySelector('#add-stage-form');
          if (!form.reportValidity()) return;
          const fd = new FormData(form);
          const stage = {
            id: `ps_${Date.now()}`,
            label: String(fd.get('label')).trim(),
            amountZar: Number(fd.get('amountZar')) || 0,
            dueDate: String(fd.get('dueDate') || ''),
            status: 'Pending',
          };
          store.update((s) => ({
            ...s,
            projects: s.projects.map((p) =>
              p.id === projectId ? { ...p, paymentStages: [...(p.paymentStages || []), stage] } : p
            ),
          }));
          close();
          showToast('Added payment stage');
        });
      },
    });
  });

  root.querySelectorAll('[data-inv-stage]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sid = btn.getAttribute('data-inv-stage');
      const st = (project.paymentStages || []).find((x) => x.id === sid);
      if (!st) return;
      store.update((s) => ({
        ...s,
        projects: s.projects.map((p) =>
          p.id === projectId
            ? { ...p, paymentStages: (p.paymentStages || []).map((x) => (x.id === sid ? { ...x, status: 'Invoiced' } : x)) }
            : p
        ),
      }));
      createInvoiceFromItems({
        clientId: project.clientId,
        projectId: project.id,
        items: [{ description: `${project.name} — ${st.label}`, unitPriceZar: st.amountZar }],
      });
    });
  });

  root.querySelectorAll('[data-toggle-stage-paid]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sid = btn.getAttribute('data-toggle-stage-paid');
      store.update((s) => ({
        ...s,
        projects: s.projects.map((p) =>
          p.id === projectId
            ? { ...p, paymentStages: (p.paymentStages || []).map((x) => (x.id === sid ? { ...x, status: x.status === 'Paid' ? 'Pending' : 'Paid' } : x)) }
            : p
        ),
      }));
    });
  });

  root.querySelectorAll('[data-del-stage]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sid = btn.getAttribute('data-del-stage');
      store.update((s) => ({
        ...s,
        projects: s.projects.map((p) =>
          p.id === projectId ? { ...p, paymentStages: (p.paymentStages || []).filter((x) => x.id !== sid) } : p
        ),
      }));
    });
  });

  // Kanban Task Board
  root.querySelector('#pm-add-task')?.addEventListener('click', () => {
    openModal({
      title: 'Add Project Task',
      bodyHtml: `
        <form id="add-task-form" class="form-grid">
          <div class="field span-2"><label>Task Title *</label><input class="input" name="title" required /></div>
          <div class="field"><label>Column</label><select class="select" name="column">${TASK_COLUMNS.map((c) => `<option>${c}</option>`).join('')}</select></div>
          <div class="field"><label>Priority</label><select class="select" name="priority"><option>High</option><option selected>Medium</option><option>Low</option></select></div>
          <div class="field"><label>Due Date</label><input class="input mono" type="date" name="dueDate" value="${todayIso()}" /></div>
          <div class="field" style="justify-content:center"><label><input type="checkbox" name="clientVisible" checked /> Show on Client Portal</label></div>
        </form>
      `,
      footerHtml: `<button class="btn" id="at-cancel">Cancel</button><button class="btn btn-primary" id="at-save">Add Task</button>`,
      onMount(modalRoot, close) {
        modalRoot.querySelector('#at-cancel')?.addEventListener('click', close);
        modalRoot.querySelector('#at-save')?.addEventListener('click', () => {
          const form = modalRoot.querySelector('#add-task-form');
          if (!form.reportValidity()) return;
          const fd = new FormData(form);
          const task = {
            id: `t_${Date.now()}`,
            title: String(fd.get('title')).trim(),
            column: String(fd.get('column') || 'Backlog'),
            priority: String(fd.get('priority') || 'Medium'),
            dueDate: String(fd.get('dueDate') || ''),
            clientVisible: Boolean(fd.get('clientVisible')),
          };
          store.update((s) => ({
            ...s,
            projects: s.projects.map((p) => (p.id === projectId ? { ...p, tasks: [...p.tasks, task] } : p)),
          }));
          close();
          showToast('Task added');
        });
      },
    });
  });

  let draggedTaskId = null;
  root.querySelectorAll('[data-drag-task]').forEach((card) => {
    card.addEventListener('dragstart', (e) => {
      draggedTaskId = card.getAttribute('data-drag-task');
      e.dataTransfer.setData('text/plain', draggedTaskId);
    });
  });
  root.querySelectorAll('[data-task-col]').forEach((col) => {
    col.addEventListener('dragover', (e) => { e.preventDefault(); col.classList.add('drag-target'); });
    col.addEventListener('dragleave', () => col.classList.remove('drag-target'));
    col.addEventListener('drop', (e) => {
      e.preventDefault();
      col.classList.remove('drag-target');
      const tid = draggedTaskId || e.dataTransfer.getData('text/plain');
      const targetCol = col.getAttribute('data-task-col');
      if (!tid || !targetCol) return;
      store.update((s) => ({
        ...s,
        projects: s.projects.map((p) =>
          p.id === projectId ? { ...p, tasks: p.tasks.map((t) => (t.id === tid ? { ...t, column: targetCol } : t)) } : p
        ),
      }));
    });
  });

  root.querySelectorAll('[data-toggle-vis]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tid = btn.getAttribute('data-toggle-vis');
      store.update((s) => ({
        ...s,
        projects: s.projects.map((p) =>
          p.id === projectId ? { ...p, tasks: p.tasks.map((t) => (t.id === tid ? { ...t, clientVisible: !t.clientVisible } : t)) } : p
        ),
      }));
    });
  });
  root.querySelectorAll('[data-del-task]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tid = btn.getAttribute('data-del-task');
      store.update((s) => ({
        ...s,
        projects: s.projects.map((p) => (p.id === projectId ? { ...p, tasks: p.tasks.filter((t) => t.id !== tid) } : p)),
      }));
    });
  });

  // Live Timer
  root.querySelector('#pm-start-timer')?.addEventListener('click', () => {
    const activeTask = project.tasks.find((t) => t.column === 'In Progress')?.title || project.name;
    store.setUi({ activeTimer: { projectId, taskTitle: activeTask, startedAt: Date.now() } });
    showToast(`Timer started for "${activeTask}"`);
  });
  root.querySelector('#pm-stop-timer')?.addEventListener('click', () => {
    const timer = store.ui.activeTimer;
    if (!timer) return;
    const elapsedSec = Math.max(60, Math.floor((Date.now() - timer.startedAt) / 1000));
    const entry = { id: `te_${Date.now()}`, taskTitle: timer.taskTitle, date: todayIso(), durationSec: elapsedSec, note: 'Live timer' };
    store.ui.activeTimer = null;
    store.update((s) => ({
      ...s,
      projects: s.projects.map((p) => (p.id === projectId ? { ...p, timeEntries: [entry, ...(p.timeEntries || [])] } : p)),
    }));
    showToast(`Logged ${formatDuration(elapsedSec)}`);
  });
  root.querySelector('#pm-manual-time')?.addEventListener('click', () => {
    openModal({
      title: 'Log Manual Time',
      bodyHtml: `
        <form id="manual-time-form" class="form-grid">
          <div class="field span-2"><label>Work / Task *</label><input class="input" name="taskTitle" required /></div>
          <div class="field"><label>Hours *</label><input class="input mono" type="number" step="0.25" name="hours" value="1.5" required /></div>
          <div class="field"><label>Date</label><input class="input mono" type="date" name="date" value="${todayIso()}" /></div>
        </form>
      `,
      footerHtml: `<button class="btn" id="mtm-cancel">Cancel</button><button class="btn btn-primary" id="mtm-save">Save Time</button>`,
      onMount(modalRoot, close) {
        modalRoot.querySelector('#mtm-cancel')?.addEventListener('click', close);
        modalRoot.querySelector('#mtm-save')?.addEventListener('click', () => {
          const form = modalRoot.querySelector('#manual-time-form');
          if (!form.reportValidity()) return;
          const fd = new FormData(form);
          const entry = { id: `te_${Date.now()}`, taskTitle: String(fd.get('taskTitle')).trim(), date: String(fd.get('date') || todayIso()), durationSec: Math.round((Number(fd.get('hours')) || 1) * 3600), note: 'Manual' };
          store.update((s) => ({
            ...s,
            projects: s.projects.map((p) => (p.id === projectId ? { ...p, timeEntries: [entry, ...(p.timeEntries || [])] } : p)),
          }));
          close();
          showToast('Time logged');
        });
      },
    });
  });

  root.querySelectorAll('[data-del-time]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const teId = btn.getAttribute('data-del-time');
      store.update((s) => ({
        ...s,
        projects: s.projects.map((p) =>
          p.id === projectId ? { ...p, timeEntries: (p.timeEntries || []).filter((e) => e.id !== teId) } : p
        ),
      }));
      showToast('Time entry deleted');
    });
  });

  // Files & Portal
  const fileInput = root.querySelector('#pm-file-input');
  root.querySelector('#pm-upload-file-btn')?.addEventListener('click', () => fileInput?.click());
  fileInput?.addEventListener('change', (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const added = files.map((f, idx) => ({
      id: `att_${Date.now()}_${idx}`,
      name: f.name,
      sizeLabel: f.size > 1_000_000 ? `${(f.size / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(f.size / 1024))} KB`,
      uploadedAt: todayIso(),
      clientVisible: true,
      type: f.type || 'application/octet-stream',
    }));
    store.update((s) => ({
      ...s,
      projects: s.projects.map((p) => (p.id === projectId ? { ...p, attachments: [...added, ...(p.attachments || [])] } : p)),
    }));
    showToast(`Attached ${added.length} file(s)`);
  });
  root.querySelectorAll('[data-toggle-file-vis]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const fid = btn.getAttribute('data-toggle-file-vis');
      store.update((s) => ({
        ...s,
        projects: s.projects.map((p) =>
          p.id === projectId ? { ...p, attachments: p.attachments.map((f) => (f.id === fid ? { ...f, clientVisible: !f.clientVisible } : f)) } : p
        ),
      }));
    });
  });
  root.querySelectorAll('[data-del-file]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const fid = btn.getAttribute('data-del-file');
      store.update((s) => ({
        ...s,
        projects: s.projects.map((p) => (p.id === projectId ? { ...p, attachments: p.attachments.filter((f) => f.id !== fid) } : p)),
      }));
    });
  });
  root.querySelector('#pm-save-portal-msg')?.addEventListener('click', () => {
    const msg = root.querySelector('#pm-portal-msg')?.value || '';
    store.update((s) => ({ ...s, projects: s.projects.map((p) => (p.id === projectId ? { ...p, portalMessage: msg } : p)) }));
    showToast('Client portal note updated');
  });
  root.querySelector('#pm-copy-portal-link')?.addEventListener('click', () => {
    copyText(`${window.location.origin}${window.location.pathname}#portal/${projectId}`, 'Client Status Portal link copied!');
  });
}

export function bindClientPortal(root) {
  root.querySelector('#portal-back-bos')?.addEventListener('click', () => {
    store.navigate('clients', { selectedProjectId: store.ui.portalProjectId });
  });
}
