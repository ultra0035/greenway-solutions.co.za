// Full Agency PM Suite — Clients, Current Projects, Old Projects, Monthly Retainers,
// Per-Project Kanban Task Board, Live Time Tracker, File Attachments & Client-Facing Status Portal

import { TASK_COLUMNS, esc, formatZar, formatDate, formatDuration, todayIso } from '../data.js';
import { calculateInvoiceTotalZar } from '../engine.js';
import { GREENWAY_LOGO_SVG, icon } from '../icons.js';
import { store, openModal, showToast, copyText } from '../store.js';

function getProjectProgress(project) {
  const tasks = project.tasks || [];
  if (!tasks.length) return 0;
  const done = tasks.filter((t) => t.column === 'Done').length;
  return Math.round((done / tasks.length) * 100);
}

function getProjectTotalSeconds(project) {
  const logged = (project.timeEntries || []).reduce((s, e) => s + (Number(e.durationSec) || 0), 0);
  const timer = store.ui.activeTimer;
  if (timer && timer.projectId === project.id) {
    return logged + Math.floor((Date.now() - timer.startedAt) / 1000);
  }
  return logged;
}

export function renderClients() {
  if (store.ui.selectedProjectId) {
    return renderProjectWorkspace(store.ui.selectedProjectId);
  }

  const { state, ui } = store;
  const tab = ui.clientsTab || 'current';
  const currentProjects = state.projects.filter((p) => p.status === 'Current');
  const oldProjects = state.projects.filter((p) => p.status === 'Old');
  const activeBudgetZar = currentProjects.reduce((s, p) => s + (Number(p.budgetZar) || 0), 0);
  const totalTrackedHours = (state.projects.reduce((s, p) => s + getProjectTotalSeconds(p), 0) / 3600).toFixed(1);
  const avgProgress = currentProjects.length
    ? Math.round(currentProjects.reduce((s, p) => s + getProjectProgress(p), 0) / currentProjects.length)
    : 0;
  const activeRetainersMrr = state.retainers
    .filter((r) => r.status === 'Active')
    .reduce((s, r) => s + (Number(r.monthlyFeeZar) || 0), 0);

  return `
    <div class="flex items-center justify-between flex-wrap gap-3 mb-4">
      <div>
        <h2 style="margin:0;font-size:21px;font-weight:750;letter-spacing:-0.025em">Client Handling & Full PM Suite</h2>
        <p class="text-muted text-sm" style="margin:3px 0 0">Current projects, archived old projects, per-project Kanban boards, time tracking, file deliverables & client status portals.</p>
      </div>
      <div class="flex items-center gap-2 flex-wrap">
        <button class="btn" id="pm-new-client">${icon('plus')} New Client</button>
        <button class="btn btn-primary" id="pm-new-project">${icon('plus')} New Project</button>
      </div>
    </div>

    <!-- Top KPI Metric Score Cards -->
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label"><span>Current Projects</span><span class="badge badge-brand">${avgProgress}% avg</span></div>
        <div class="kpi-value">${currentProjects.length}</div>
        <div class="kpi-meta">${oldProjects.length} completed & archived in Old Projects</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Active Project Value</span><span class="badge badge-sky">ZAR</span></div>
        <div class="kpi-value">${formatZar(activeBudgetZar)}</div>
        <div class="kpi-meta">${state.clients.length} total clients on roster</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Monthly Retainers</span><span class="badge badge-brand">Recurring</span></div>
        <div class="kpi-value">${formatZar(activeRetainersMrr)}<span class="text-xs text-muted">/mo</span></div>
        <div class="kpi-meta">${state.retainers.filter((r) => r.status === 'Active').length} active retainers</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Total Tracked Time</span><span class="badge">Timer</span></div>
        <div class="kpi-value">${totalTrackedHours}h</div>
        <div class="kpi-meta">Logged across all client projects</div>
      </div>
    </div>

    <div class="flex items-center justify-between flex-wrap gap-3 mb-4">
      <div class="tabs">
        <button class="tab-btn ${tab === 'current' ? 'active' : ''}" data-cl-tab="current">Current Projects (${currentProjects.length})</button>
        <button class="tab-btn ${tab === 'old' ? 'active' : ''}" data-cl-tab="old">Old Projects (${oldProjects.length})</button>
        <button class="tab-btn ${tab === 'clients' ? 'active' : ''}" data-cl-tab="clients">All Clients (${state.clients.length})</button>
      </div>
      <button class="btn btn-sm" id="pm-go-retainers">${icon('receipt')} Monthly Retainers & Invoices →</button>
    </div>

    ${tab === 'current' || tab === 'old' ? renderProjectCards(tab === 'current' ? currentProjects : oldProjects, tab) : renderClientDirectory()}
  `;
}

function renderProjectCards(projects, tab) {
  if (!projects.length) {
    return `<div class="card text-muted" style="text-align:center;padding:36px">No ${tab === 'current' ? 'current' : 'archived'} projects yet.</div>`;
  }
  return `
    <div class="grid-2">
      ${projects.map((p) => {
        const client = store.state.clients.find((c) => c.id === p.clientId);
        const pct = getProjectProgress(p);
        const hrs = (getProjectTotalSeconds(p) / 3600).toFixed(1);
        const retainer = store.state.retainers.find((r) => r.clientId === p.clientId && r.status === 'Active');
        return `
          <div class="card flex-col justify-between" style="gap:14px">
            <div>
              <div class="flex items-center justify-between gap-2">
                <span class="badge ${p.status === 'Current' ? 'badge-brand' : ''}">${p.status === 'Current' ? 'Current Project' : 'Old / Archived'}</span>
                <span class="mono font-bold text-sm">${formatZar(p.budgetZar)}</span>
              </div>
              <h3 style="margin:10px 0 4px;font-size:16px;font-weight:700">${esc(p.name)}</h3>
              <div class="text-xs text-muted">${client ? `${esc(client.company)} · ${esc(client.name)}` : 'Client'} · Started ${formatDate(p.startDate)}</div>
              <p class="text-secondary text-sm" style="margin:10px 0 0">${esc(p.summary)}</p>
            </div>

            <div>
              <div class="flex justify-between text-xs mb-3" style="margin-bottom:6px">
                <span class="text-muted">Deliverables Progress (${(p.tasks || []).filter((t) => t.column === 'Done').length}/${(p.tasks || []).length} tasks)</span>
                <span class="mono font-semibold">${pct}%</span>
              </div>
              <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
              <div class="flex items-center justify-between text-xs text-muted mt-3">
                <span>${icon('clock', 12)} <span class="mono">${hrs}h</span> tracked · ${(p.attachments || []).length} files</span>
                ${retainer ? `<span class="badge badge-sky">Retainer ${formatZar(retainer.monthlyFeeZar)}/m</span>` : ''}
              </div>
            </div>

            <div class="flex items-center justify-between gap-2 flex-wrap" style="padding-top:10px;border-top:1px solid var(--border)">
              <div class="flex gap-2">
                <button class="btn btn-primary btn-sm" data-open-project="${esc(p.id)}">Open PM Workspace →</button>
                <button class="btn btn-sm" data-open-portal="${esc(p.id)}">${icon('external', 13)} Client Portal</button>
              </div>
              <button class="btn btn-xs btn-ghost" data-toggle-archive="${esc(p.id)}">
                ${icon('archive', 13)} ${p.status === 'Current' ? 'Archive to Old' : 'Restore'}
              </button>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function renderClientDirectory() {
  const { clients, projects, retainers, invoices } = store.state;
  return `
    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>Client & Company</th>
            <th>Contact</th>
            <th>Projects</th>
            <th>Monthly Retainer</th>
            <th>Total Paid (ZAR)</th>
            <th>Client Since</th>
          </tr>
        </thead>
        <tbody>
          ${clients.map((cl) => {
            const clProjects = projects.filter((p) => p.clientId === cl.id);
            const activeRet = retainers.find((r) => r.clientId === cl.id && r.status === 'Active');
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
                  ${clProjects.map((p) => `<button class="btn btn-xs" style="margin:2px" data-open-project="${esc(p.id)}">${esc(p.name)}</button>`).join('') || '<span class="text-muted">None</span>'}
                </td>
                <td>${activeRet ? `<span class="badge badge-brand mono">${formatZar(activeRet.monthlyFeeZar)}/mo</span>` : '<span class="text-muted text-xs">—</span>'}</td>
                <td class="mono font-semibold">${formatZar(paidSum)}</td>
                <td class="mono text-xs text-muted">${esc(cl.since)}</td>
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
  const effRate = totalHours > 0.1 ? Math.round(project.budgetZar / totalHours) : 0;
  const isTimingThis = store.ui.activeTimer?.projectId === project.id;

  return `
    <div class="flex items-center justify-between flex-wrap gap-3 mb-4">
      <div>
        <button class="btn btn-xs btn-ghost mb-3" id="pm-back-list" style="margin-bottom:6px">← Back to Projects</button>
        <div class="flex items-center gap-2 flex-wrap">
          <h2 style="margin:0;font-size:20px;font-weight:750;letter-spacing:-0.02em">${esc(project.name)}</h2>
          <span class="badge ${project.status === 'Current' ? 'badge-brand' : ''}">${esc(project.status)}</span>
        </div>
        <p class="text-muted text-sm" style="margin:3px 0 0">${client ? `${esc(client.company)} (${esc(client.name)})` : ''} · Budget <strong class="mono">${formatZar(project.budgetZar)}</strong> · Progress <strong class="mono">${pct}%</strong></p>
      </div>
      <div class="flex gap-2 flex-wrap">
        <button class="btn" data-open-portal="${esc(project.id)}">${icon('external')} Preview Client Status Portal</button>
        <button class="btn btn-primary" id="pm-add-task">${icon('plus')} Add Task</button>
      </div>
    </div>

    <!-- Per-Project Kanban Board -->
    <div class="card mb-4">
      <div class="card-header">
        <div>
          <h3 class="card-title">Project Kanban Board</h3>
          <p class="card-subtitle">Drag tasks across columns. Tasks marked "Portal" appear automatically on the Client-Facing Status Portal.</p>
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
                        <button class="btn btn-xs btn-ghost" data-toggle-vis="${esc(t.id)}" title="Toggle client portal visibility">${t.clientVisible ? '👁' : '🔒'}</button>
                        <button class="btn btn-xs btn-ghost" data-del-task="${esc(t.id)}" title="Delete task">✕</button>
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

    <!-- Bottom Row: Live Time Tracker + File Attachments + Client Portal Controls -->
    <div class="grid-3">
      <!-- Time Tracker -->
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Time Tracker</h3>
            <p class="card-subtitle">Live stopwatch & manual hours</p>
          </div>
          <span class="badge badge-sky mono">${(totalHours).toFixed(1)}h</span>
        </div>
        <div style="padding:14px;border-radius:10px;background:var(--bg-subtle);border:1px solid var(--border);text-align:center">
          <div class="mono" id="pm-live-clock" style="font-size:26px;font-weight:750;letter-spacing:-0.02em">${formatDuration(totalSec)}</div>
          <div class="text-xs text-muted mt-2">${effRate ? `Effective rate: <strong class="mono">${formatZar(effRate)}/hr</strong>` : 'Start timer to track billable velocity'}</div>
          <div class="flex gap-2 justify-center mt-3" style="justify-content:center">
            ${isTimingThis ? `
              <button class="btn btn-danger btn-sm" id="pm-stop-timer">${icon('square', 13)} Stop & Log</button>
            ` : `
              <button class="btn btn-primary btn-sm" id="pm-start-timer">${icon('play', 13)} Start Timer</button>
            `}
            <button class="btn btn-sm" id="pm-manual-time">+ Log Hours</button>
          </div>
        </div>
        <div class="flex-col gap-2 mt-3">
          ${(project.timeEntries || []).slice(0, 5).map((e) => `
            <div class="flex items-center justify-between text-xs" style="padding:7px 9px;border-radius:8px;background:var(--surface-elevated);border:1px solid var(--border)">
              <div class="truncate" style="max-width:190px">
                <div class="font-semibold truncate">${esc(e.taskTitle)}</div>
                <div class="text-muted">${esc(e.date)}</div>
              </div>
              <span class="mono font-semibold">${(e.durationSec / 3600).toFixed(2)}h</span>
            </div>
          `).join('')}
        </div>
      </div>

      <!-- File Attachments Hub -->
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">File Attachments</h3>
            <p class="card-subtitle">Deliverables, briefs & assets</p>
          </div>
          <button class="btn btn-xs btn-primary" id="pm-upload-file-btn">${icon('paperclip', 12)} Attach</button>
          <input type="file" id="pm-file-input" style="display:none" multiple />
        </div>
        <div class="flex-col gap-2">
          ${(project.attachments || []).map((f) => `
            <div class="flex items-center justify-between gap-2" style="padding:9px 10px;border-radius:8px;background:var(--surface-elevated);border:1px solid var(--border)">
              <div style="min-width:0">
                <div class="font-semibold text-xs truncate">${esc(f.name)}</div>
                <div class="text-xs text-muted">${esc(f.sizeLabel)} · ${esc(f.uploadedAt)}</div>
              </div>
              <div class="flex items-center gap-2">
                <button class="btn btn-xs ${f.clientVisible ? 'btn-primary' : ''}" data-toggle-file-vis="${esc(f.id)}" title="Toggle client portal access">
                  ${f.clientVisible ? 'Client' : 'Internal'}
                </button>
                <button class="btn btn-xs btn-ghost" data-del-file="${esc(f.id)}">✕</button>
              </div>
            </div>
          `).join('') || `<div class="text-xs text-muted" style="padding:18px 0">No deliverables attached yet.</div>`}
        </div>
      </div>

      <!-- Client-Facing Status Portal Controls -->
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Client Status Portal</h3>
            <p class="card-subtitle">Branded Greenway Solutions live view</p>
          </div>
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
        <div class="text-xs text-muted mt-3">
          Only tasks & files tagged <strong>Portal / Client</strong> are shown. Internal CRM stages, margins & notes stay 100% private.
        </div>
      </div>
    </div>
  `;
}

/**
 * Standalone Greenway Solutions Client-Facing Status Portal (Zero internal BOS chrome or CRM exposure)
 */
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
            <div style="font-size:16px;font-weight:750;letter-spacing:-0.02em">${esc(company.name)}</div>
            <div class="text-xs text-muted">${esc(company.tagline)} · Client Project Portal</div>
          </div>
        </div>
        <button class="btn btn-sm" id="portal-back-bos">← Return to Founder BOS</button>
      </div>

      <div class="card mb-4">
        <div class="flex items-center justify-between flex-wrap gap-3">
          <div>
            <span class="badge badge-brand mb-3">${project.status === 'Current' ? 'Active Engagement' : 'Completed & Handed Over'}</span>
            <h1 style="margin:6px 0 4px;font-size:24px;font-weight:750;letter-spacing:-0.025em">${esc(project.name)}</h1>
            <div class="text-sm text-muted">Prepared exclusively for <strong>${esc(client?.company || 'Client')}</strong> · Target Delivery: <span class="mono">${formatDate(project.targetEndDate)}</span></div>
          </div>
          <div style="text-align:right">
            <div class="mono" style="font-size:32px;font-weight:800;color:var(--brand)">${pct}%</div>
            <div class="text-xs text-muted">${doneCount} of ${visibleTasks.length} milestones complete</div>
          </div>
        </div>
        <div class="progress-track mt-4"><div class="progress-fill" style="width:${pct}%"></div></div>
        ${project.portalMessage ? `
          <div class="mt-4" style="padding:12px 14px;border-radius:10px;background:var(--brand-soft);border:1px solid var(--brand-border);font-size:13.5px">
            <strong>Latest Studio Update:</strong> ${esc(project.portalMessage)}
          </div>
        ` : ''}
      </div>

      <div class="grid-2">
        <div class="card">
          <h3 class="card-title mb-3">Live Milestone & Deliverable Status</h3>
          <div class="flex-col gap-2">
            ${visibleTasks.map((t) => `
              <div class="flex items-center justify-between gap-2" style="padding:10px 12px;border-radius:9px;background:var(--surface-elevated);border:1px solid var(--border)">
                <div>
                  <div class="font-semibold text-sm">${esc(t.title)}</div>
                  <div class="text-xs text-muted">Due: ${t.dueDate ? formatDate(t.dueDate) : 'TBD'}</div>
                </div>
                <span class="badge ${t.column === 'Done' ? 'badge-brand' : t.column === 'In Progress' ? 'badge-sky' : t.column === 'Review' ? 'badge-amber' : ''}">${esc(t.column)}</span>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="flex-col gap-4">
          <div class="card">
            <h3 class="card-title mb-3">Shared Deliverables & Files</h3>
            <div class="flex-col gap-2">
              ${visibleFiles.map((f) => `
                <div class="flex items-center justify-between" style="padding:9px 11px;border-radius:8px;background:var(--surface-elevated);border:1px solid var(--border)">
                  <div>
                    <div class="font-semibold text-xs">${esc(f.name)}</div>
                    <div class="text-xs text-muted">${esc(f.sizeLabel)} · Uploaded ${esc(f.uploadedAt)}</div>
                  </div>
                  <span class="badge badge-brand">Ready</span>
                </div>
              `).join('') || `<div class="text-sm text-muted">Deliverables will appear here as milestones ship.</div>`}
            </div>
          </div>

          <div class="card">
            <h3 class="card-title mb-3">Billing & Invoice Status (ZAR · Non-VAT)</h3>
            <div class="flex-col gap-2">
              ${projectInvoices.map((inv) => `
                <div class="flex items-center justify-between" style="padding:9px 11px;border-radius:8px;background:var(--surface-elevated);border:1px solid var(--border)">
                  <div>
                    <div class="mono font-semibold text-xs">${esc(inv.invoiceNumber)}</div>
                    <div class="text-xs text-muted">Due ${formatDate(inv.dueDate)}</div>
                  </div>
                  <div class="flex items-center gap-2">
                    <span class="mono font-bold text-sm">${formatZar(calculateInvoiceTotalZar(inv))}</span>
                    <span class="badge ${inv.status === 'Paid' ? 'badge-brand' : inv.status === 'Overdue' ? 'badge-red' : 'badge-amber'}">${esc(inv.status)}</span>
                  </div>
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
  openModal({
    title: 'Create New Project',
    bodyHtml: `
      <form id="new-proj-form" class="form-grid">
        <div class="field span-2">
          <label>Client *</label>
          <select class="select" name="clientId" required>
            ${clients.map((c) => `<option value="${esc(c.id)}">${esc(c.company)} (${esc(c.name)})</option>`).join('')}
          </select>
        </div>
        <div class="field span-2"><label>Project Name *</label><input class="input" name="name" required placeholder="e.g. Q1 Conversion Funnel & Portal" /></div>
        <div class="field"><label>Budget (ZAR)</label><input class="input mono" type="number" name="budgetZar" value="30000" /></div>
        <div class="field"><label>Target Delivery</label><input class="input mono" type="date" name="targetEndDate" value="2026-12-20" /></div>
        <div class="field span-2"><label>Summary</label><textarea class="textarea" name="summary"></textarea></div>
      </form>
    `,
    footerHtml: `<button class="btn" id="np-cancel">Cancel</button><button class="btn btn-primary" id="np-save">Create Project</button>`,
    onMount(modalRoot, close) {
      modalRoot.querySelector('#np-cancel')?.addEventListener('click', close);
      modalRoot.querySelector('#np-save')?.addEventListener('click', () => {
        const form = modalRoot.querySelector('#new-proj-form');
        if (!form.reportValidity()) return;
        const fd = new FormData(form);
        const proj = {
          id: `proj_${Date.now()}`,
          clientId: String(fd.get('clientId')),
          name: String(fd.get('name')).trim(),
          status: 'Current',
          summary: String(fd.get('summary') || '').trim(),
          startDate: todayIso(),
          targetEndDate: String(fd.get('targetEndDate') || ''),
          budgetZar: Number(fd.get('budgetZar')) || 0,
          portalEnabled: true,
          portalMessage: 'Kickoff underway — milestones will update here live.',
          tasks: [
            { id: `t_${Date.now()}`, title: 'Project kickoff & scope sign-off', column: 'In Progress', priority: 'High', dueDate: todayIso(), clientVisible: true },
          ],
          timeEntries: [],
          attachments: [],
        };
        store.update((s) => ({ ...s, projects: [proj, ...s.projects] }));
        close();
        showToast(`Created project ${proj.name}`);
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
  root.querySelector('#pm-new-project')?.addEventListener('click', openNewProjectModal);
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

  // Inside Per-Project Workspace
  const projectId = store.ui.selectedProjectId;
  if (!projectId) return;
  const project = store.state.projects.find((p) => p.id === projectId);
  if (!project) return;

  root.querySelector('#pm-back-list')?.addEventListener('click', () => store.setUi({ selectedProjectId: null }));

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
          showToast('Task added to board');
        });
      },
    });
  });

  // Task Kanban Drag-and-Drop
  let draggedTaskId = null;
  root.querySelectorAll('[data-drag-task]').forEach((card) => {
    card.addEventListener('dragstart', (e) => {
      draggedTaskId = card.getAttribute('data-drag-task');
      e.dataTransfer.setData('text/plain', draggedTaskId);
    });
  });
  root.querySelectorAll('[data-task-col]').forEach((col) => {
    col.addEventListener('dragover', (e) => {
      e.preventDefault();
      col.classList.add('drag-target');
    });
    col.addEventListener('dragleave', () => col.classList.remove('drag-target'));
    col.addEventListener('drop', (e) => {
      e.preventDefault();
      col.classList.remove('drag-target');
      const taskId = draggedTaskId || e.dataTransfer.getData('text/plain');
      const targetCol = col.getAttribute('data-task-col');
      if (!taskId || !targetCol) return;
      store.update((s) => ({
        ...s,
        projects: s.projects.map((p) =>
          p.id === projectId
            ? { ...p, tasks: p.tasks.map((t) => (t.id === taskId ? { ...t, column: targetCol } : t)) }
            : p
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
          p.id === projectId
            ? { ...p, tasks: p.tasks.map((t) => (t.id === tid ? { ...t, clientVisible: !t.clientVisible } : t)) }
            : p
        ),
      }));
    });
  });

  root.querySelectorAll('[data-del-task]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tid = btn.getAttribute('data-del-task');
      store.update((s) => ({
        ...s,
        projects: s.projects.map((p) =>
          p.id === projectId ? { ...p, tasks: p.tasks.filter((t) => t.id !== tid) } : p
        ),
      }));
    });
  });

  // Live Stopwatch Time Tracker
  root.querySelector('#pm-start-timer')?.addEventListener('click', () => {
    const activeTask = project.tasks.find((t) => t.column === 'In Progress')?.title || project.name;
    store.setUi({ activeTimer: { projectId, taskTitle: activeTask, startedAt: Date.now() } });
    showToast(`Timer started for "${activeTask}"`);
  });

  root.querySelector('#pm-stop-timer')?.addEventListener('click', () => {
    const timer = store.ui.activeTimer;
    if (!timer) return;
    const elapsedSec = Math.max(60, Math.floor((Date.now() - timer.startedAt) / 1000));
    const entry = {
      id: `te_${Date.now()}`,
      taskTitle: timer.taskTitle,
      date: todayIso(),
      durationSec: elapsedSec,
      note: 'Logged via live timer',
    };
    store.ui.activeTimer = null;
    store.update((s) => ({
      ...s,
      projects: s.projects.map((p) =>
        p.id === projectId ? { ...p, timeEntries: [entry, ...(p.timeEntries || [])] } : p
      ),
    }));
    showToast(`Logged ${formatDuration(elapsedSec)} to ${project.name}`);
  });

  root.querySelector('#pm-manual-time')?.addEventListener('click', () => {
    openModal({
      title: 'Log Manual Time',
      bodyHtml: `
        <form id="manual-time-form" class="form-grid">
          <div class="field span-2"><label>Work / Task Description *</label><input class="input" name="taskTitle" required placeholder="e.g. Client design revisions" /></div>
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
          const entry = {
            id: `te_${Date.now()}`,
            taskTitle: String(fd.get('taskTitle')).trim(),
            date: String(fd.get('date') || todayIso()),
            durationSec: Math.round((Number(fd.get('hours')) || 1) * 3600),
            note: 'Manual entry',
          };
          store.update((s) => ({
            ...s,
            projects: s.projects.map((p) =>
              p.id === projectId ? { ...p, timeEntries: [entry, ...(p.timeEntries || [])] } : p
            ),
          }));
          close();
          showToast('Time entry logged');
        });
      },
    });
  });

  // File Attachments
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
      projects: s.projects.map((p) =>
        p.id === projectId ? { ...p, attachments: [...added, ...(p.attachments || [])] } : p
      ),
    }));
    showToast(`Attached ${added.length} file(s) to ${project.name}`);
  });

  root.querySelectorAll('[data-toggle-file-vis]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const fid = btn.getAttribute('data-toggle-file-vis');
      store.update((s) => ({
        ...s,
        projects: s.projects.map((p) =>
          p.id === projectId
            ? { ...p, attachments: p.attachments.map((f) => (f.id === fid ? { ...f, clientVisible: !f.clientVisible } : f)) }
            : p
        ),
      }));
    });
  });

  root.querySelectorAll('[data-del-file]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const fid = btn.getAttribute('data-del-file');
      store.update((s) => ({
        ...s,
        projects: s.projects.map((p) =>
          p.id === projectId ? { ...p, attachments: p.attachments.filter((f) => f.id !== fid) } : p
        ),
      }));
    });
  });

  // Portal Controls
  root.querySelector('#pm-save-portal-msg')?.addEventListener('click', () => {
    const msg = root.querySelector('#pm-portal-msg')?.value || '';
    store.update((s) => ({
      ...s,
      projects: s.projects.map((p) => (p.id === projectId ? { ...p, portalMessage: msg } : p)),
    }));
    showToast('Client status portal message updated');
  });

  root.querySelector('#pm-copy-portal-link')?.addEventListener('click', () => {
    const shareUrl = `${window.location.origin}${window.location.pathname}#portal/${projectId}`;
    copyText(shareUrl, 'Client Status Portal link copied!');
  });
}

export function bindClientPortal(root) {
  root.querySelector('#portal-back-bos')?.addEventListener('click', () => {
    store.navigate('clients', { selectedProjectId: store.ui.portalProjectId });
  });
}
