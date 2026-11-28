// Finance Hub — Monthly Retainers, Income/Payments Tracker & Branded ZAR Non-VAT Invoice Maker
// Strictly ZAR (R), Zero Tax / Non-VAT Registered Vendor (under R1,000,000 SA threshold)

import { esc, formatZar, formatDate, todayIso } from '../data.js';
import { calculateInvoiceTotalZar, computeAnalytics } from '../engine.js';
import { GREENWAY_LOGO_SVG, icon } from '../icons.js';
import { store, openModal, showToast } from '../store.js';

function nextInvoiceNumber() {
  const prefix = store.state.company.invoicePrefix || 'GW-2026-';
  const count = (store.state.invoices || []).length + 1;
  return `${prefix}${String(count).padStart(3, '0')}`;
}

export function renderFinance() {
  const { state, ui } = store;
  const tab = ui.financeTab || 'invoices';
  const stats = computeAnalytics(state);

  return `
    <div class="flex items-center justify-between flex-wrap gap-3 mb-4 no-print">
      <div>
        <h2 style="margin:0;font-size:21px;font-weight:750;letter-spacing:-0.025em">Retainers, Payments & ZAR Invoice Maker</h2>
        <p class="text-muted text-sm" style="margin:3px 0 0">Strictly ZAR (R) · Non-VAT Vendor (under R1,000,000 SA turnover threshold — zero tax applied).</p>
      </div>
      <div class="tabs">
        <button class="tab-btn ${tab === 'invoices' ? 'active' : ''}" data-fin-tab="invoices">Invoices & Payments (${state.invoices.length})</button>
        <button class="tab-btn ${tab === 'maker' ? 'active' : ''}" data-fin-tab="maker">Invoice Maker & PDF</button>
        <button class="tab-btn ${tab === 'retainers' ? 'active' : ''}" data-fin-tab="retainers">Monthly Retainers (${state.retainers.length})</button>
      </div>
    </div>

    <div class="kpi-grid no-print">
      <div class="kpi-card">
        <div class="kpi-label"><span>Collected Income</span><span class="badge badge-brand">Paid</span></div>
        <div class="kpi-value">${formatZar(stats.collectedZar)}</div>
        <div class="kpi-meta">No VAT · Pure ZAR cashflow</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Awaiting Payment</span><span class="badge badge-amber">Sent</span></div>
        <div class="kpi-value">${formatZar(stats.pendingZar)}</div>
        <div class="kpi-meta">Invoices sent to clients</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Overdue Balance</span><span class="badge badge-red">Action</span></div>
        <div class="kpi-value" style="color:${stats.overdueZar ? 'var(--red)' : 'inherit'}">${formatZar(stats.overdueZar)}</div>
        <div class="kpi-meta">Follow up via WhatsApp/Email</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Monthly Retainers (MRR)</span><span class="badge badge-sky">Recurring</span></div>
        <div class="kpi-value">${formatZar(stats.mrrZar)}<span class="text-xs text-muted">/mo</span></div>
        <div class="kpi-meta">${stats.vatThresholdPct}% of R1M VAT threshold</div>
      </div>
    </div>

    ${tab === 'invoices' ? renderInvoicesList() : tab === 'maker' ? renderInvoiceMaker() : renderRetainersTab()}
  `;
}

function renderInvoicesList() {
  const { invoices, clients } = store.state;
  const sorted = [...invoices].sort((a, b) => (b.issueDate || '').localeCompare(a.issueDate || ''));

  return `
    <div class="card">
      <div class="card-header">
        <div>
          <h3 class="card-title">All Invoices & Payment Ledger</h3>
          <p class="card-subtitle">Mark invoices as Paid to update Income Analytics & your R1,000,000 VAT tracker immediately.</p>
        </div>
        <button class="btn btn-primary btn-sm" id="fin-create-inv">${icon('plus')} Create New Invoice</button>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Invoice #</th>
              <th>Client</th>
              <th>Description</th>
              <th>Issued</th>
              <th>Due Date</th>
              <th>Total (ZAR · No Tax)</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${sorted.map((inv) => {
              const client = clients.find((c) => c.id === inv.clientId);
              const total = calculateInvoiceTotalZar(inv);
              return `
                <tr>
                  <td class="mono font-bold">${esc(inv.invoiceNumber)}</td>
                  <td>
                    <div class="font-semibold">${esc(client?.company || 'Client')}</div>
                    <div class="text-xs text-muted">${esc(client?.name || '')}</div>
                  </td>
                  <td class="text-xs text-secondary" style="max-width:260px">${esc(inv.items?.[0]?.description || 'Services')}</td>
                  <td class="mono text-xs">${formatDate(inv.issueDate)}</td>
                  <td class="mono text-xs">${formatDate(inv.dueDate)}</td>
                  <td class="mono font-bold">${formatZar(total)}</td>
                  <td>
                    <span class="badge ${inv.status === 'Paid' ? 'badge-brand' : inv.status === 'Overdue' ? 'badge-red' : inv.status === 'Sent' ? 'badge-amber' : ''}">${esc(inv.status)}</span>
                  </td>
                  <td>
                    <div class="flex gap-2">
                      ${inv.status !== 'Paid' ? `<button class="btn btn-xs btn-primary" data-mark-paid="${esc(inv.id)}">Mark Paid</button>` : ''}
                      <button class="btn btn-xs" data-edit-inv="${esc(inv.id)}">Preview / PDF</button>
                    </div>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderInvoiceMaker() {
  const { invoices, clients, company } = store.state;
  const activeId = store.ui.selectedInvoiceId && invoices.some((i) => i.id === store.ui.selectedInvoiceId)
    ? store.ui.selectedInvoiceId
    : invoices[invoices.length - 1]?.id;
  const inv = invoices.find((i) => i.id === activeId);
  if (!inv) {
    return `<div class="card"><button class="btn btn-primary" id="fin-create-inv">Create First ZAR Invoice</button></div>`;
  }
  const client = clients.find((c) => c.id === inv.clientId) || clients[0];
  const totalZar = calculateInvoiceTotalZar(inv);

  return `
    <div class="grid-main-side" style="align-items:start">
      <!-- Editor Panel (Hidden on Print) -->
      <div class="card no-print">
        <div class="card-header">
          <div>
            <h3 class="card-title">ZAR Invoice Editor</h3>
            <p class="card-subtitle">Non-VAT Vendor · Live updates print-ready A4 preview</p>
          </div>
          <div class="flex gap-2">
            <select class="select" id="inv-switcher" style="width:150px;padding:5px 8px;font-size:12px">
              ${invoices.map((x) => `<option value="${esc(x.id)}" ${x.id === inv.id ? 'selected' : ''}>${esc(x.invoiceNumber)}</option>`).join('')}
            </select>
            <button class="btn btn-sm btn-primary" id="fin-create-inv">${icon('plus')} New</button>
          </div>
        </div>

        <div class="form-grid mb-4">
          <div class="field"><label>Invoice Number</label><input class="input mono" id="inv-num" value="${esc(inv.invoiceNumber)}" /></div>
          <div class="field"><label>Status</label>
            <select class="select" id="inv-status">
              ${['Draft', 'Sent', 'Paid', 'Overdue'].map((st) => `<option ${inv.status === st ? 'selected' : ''}>${st}</option>`).join('')}
            </select>
          </div>
          <div class="field span-2"><label>Bill To Client</label>
            <select class="select" id="inv-client">
              ${clients.map((c) => `<option value="${esc(c.id)}" ${c.id === inv.clientId ? 'selected' : ''}>${esc(c.company)} — ${esc(c.name)}</option>`).join('')}
            </select>
          </div>
          <div class="field"><label>Issue Date</label><input class="input mono" type="date" id="inv-issue" value="${esc(inv.issueDate)}" /></div>
          <div class="field"><label>Due Date</label><input class="input mono" type="date" id="inv-due" value="${esc(inv.dueDate)}" /></div>
        </div>

        <div class="flex items-center justify-between mb-3">
          <label class="text-xs font-bold uppercase text-muted" style="letter-spacing:0.06em">Line Items (ZAR · No Tax)</label>
          <button class="btn btn-xs" id="inv-add-item">${icon('plus', 12)} Add Line Item</button>
        </div>

        <div class="flex-col gap-2 mb-4">
          ${(inv.items || []).map((item, idx) => `
            <div class="flex gap-2 items-center" style="padding:8px;border-radius:8px;background:var(--bg-subtle);border:1px solid var(--border)">
              <input class="input" data-item-desc="${idx}" value="${esc(item.description)}" placeholder="Service description" style="flex:1" />
              <input class="input mono" type="number" data-item-qty="${idx}" value="${item.quantity}" style="width:64px" title="Qty" />
              <input class="input mono" type="number" data-item-price="${idx}" value="${item.unitPriceZar}" style="width:110px" title="Unit Price ZAR" />
              <button class="btn btn-xs btn-ghost" data-del-item="${idx}">✕</button>
            </div>
          `).join('')}
        </div>

        <div class="field mb-4">
          <label>Invoice Notes / Payment Reference Instructions</label>
          <textarea class="textarea" id="inv-notes">${esc(inv.notes || '')}</textarea>
        </div>

        <div class="flex justify-between items-center flex-wrap gap-2">
          <button class="btn btn-danger btn-sm" id="inv-delete">Delete Invoice</button>
          <button class="btn btn-primary" id="inv-print-pdf">${icon('printer')} Print / Save PDF</button>
        </div>
      </div>

      <!-- Live Printable A4 Greenway Solutions Invoice Sheet -->
      <div class="invoice-sheet" id="printable-invoice">
        <div class="flex justify-between items-start gap-4" style="border-bottom:2px solid #0f1f18;padding-bottom:18px">
          <div>
            <div class="flex items-center gap-2">
              <div style="width:32px;height:32px;border-radius:8px;background:#0f1f18;display:grid;place-items:center">${GREENWAY_LOGO_SVG}</div>
              <div>
                <div style="font-size:18px;font-weight:800;letter-spacing:-0.02em;color:#0f1f18">${esc(company.name)}</div>
                <div style="font-size:11px;color:#4b6156">${esc(company.tagline)}</div>
              </div>
            </div>
            <div style="font-size:11.5px;color:#4b6156;margin-top:10px;line-height:1.5">
              ${esc(company.address)}<br />
              ${esc(company.email)} · ${esc(company.phone)}
            </div>
          </div>
          <div style="text-align:right">
            <div style="font-size:24px;font-weight:800;letter-spacing:-0.03em;color:#059669">INVOICE</div>
            <div class="mono" style="font-size:13px;font-weight:700;margin-top:4px">${esc(inv.invoiceNumber)}</div>
            <div style="font-size:11.5px;color:#4b6156;margin-top:6px">
              Issued: <strong class="mono">${formatDate(inv.issueDate)}</strong><br />
              Due: <strong class="mono">${formatDate(inv.dueDate)}</strong>
            </div>
          </div>
        </div>

        <div class="flex justify-between gap-4" style="margin-top:18px">
          <div>
            <div style="font-size:10.5px;text-transform:uppercase;letter-spacing:0.08em;color:#4b6156;font-weight:700">Billed To</div>
            <div style="font-size:14.5px;font-weight:700;margin-top:3px">${esc(client?.company || 'Client')}</div>
            <div style="font-size:12px;color:#4b6156">${esc(client?.name || '')}<br />${esc(client?.email || '')}<br />${esc(client?.phone || '')}</div>
          </div>
          <div style="text-align:right">
            <div style="font-size:10.5px;text-transform:uppercase;letter-spacing:0.08em;color:#4b6156;font-weight:700">Payment Status</div>
            <div style="margin-top:6px;display:inline-block;padding:3px 10px;border-radius:999px;font-size:11.5px;font-weight:700;background:${inv.status === 'Paid' ? '#d1fae5' : '#fef3c7'};color:${inv.status === 'Paid' ? '#065f46' : '#92400e'}">
              ${esc(inv.status.toUpperCase())}
            </div>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th>Description</th>
              <th style="text-align:right;width:65px">Qty</th>
              <th style="text-align:right;width:120px">Unit (ZAR)</th>
              <th style="text-align:right;width:125px">Amount</th>
            </tr>
          </thead>
          <tbody>
            ${(inv.items || []).map((item) => `
              <tr>
                <td>${esc(item.description)}</td>
                <td class="mono" style="text-align:right">${item.quantity}</td>
                <td class="mono" style="text-align:right">${formatZar(item.unitPriceZar)}</td>
                <td class="mono" style="text-align:right;font-weight:600">${formatZar((Number(item.quantity) || 0) * (Number(item.unitPriceZar) || 0))}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>

        <div class="flex justify-between items-start gap-4" style="margin-top:22px">
          <div style="background:#f5f7f5;border:1px solid #dce4df;border-radius:8px;padding:12px 14px;font-size:11.5px;line-height:1.55;max-width:300px">
            <div style="font-weight:700;color:#0f1f18;margin-bottom:4px">EFT Banking Details (South Africa)</div>
            Bank: <strong>${esc(company.bankName)}</strong><br />
            Account Holder: <strong>${esc(company.accountHolder)}</strong><br />
            Account Number: <strong class="mono">${esc(company.accountNumber)}</strong><br />
            Branch Code: <strong class="mono">${esc(company.branchCode)}</strong> (${esc(company.accountType)})<br />
            Reference: <strong class="mono">${esc(inv.invoiceNumber)}</strong>
          </div>

          <div style="min-width:210px">
            <div class="flex justify-between" style="padding:6px 0;font-size:12.5px;color:#4b6156">
              <span>Subtotal</span>
              <span class="mono">${formatZar(totalZar)}</span>
            </div>
            <div class="flex justify-between" style="padding:6px 0;font-size:12px;color:#4b6156">
              <span>VAT / Tax</span>
              <span class="mono">R 0 (Non-VAT)</span>
            </div>
            <div class="flex justify-between" style="padding:10px 0 4px;border-top:2px solid #0f1f18;font-size:16px;font-weight:800;color:#0f1f18">
              <span>Total Due (ZAR)</span>
              <span class="mono" style="color:#059669">${formatZar(totalZar)}</span>
            </div>
          </div>
        </div>

        <div style="margin-top:22px;padding-top:12px;border-top:1px solid #e4eae6;font-size:11px;color:#5a6f64;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap">
          <span>${esc(inv.notes || '')}</span>
          <span>${esc(company.taxNotice)}</span>
        </div>
      </div>
    </div>
  `;
}

function renderRetainersTab() {
  const { retainers, clients } = store.state;
  return `
    <div class="card">
      <div class="card-header">
        <div>
          <h3 class="card-title">Monthly Retainers</h3>
          <p class="card-subtitle">Predictable ZAR recurring revenue — generate a branded non-VAT monthly invoice in one click.</p>
        </div>
        <button class="btn btn-primary btn-sm" id="ret-add-btn">${icon('plus')} Add Retainer</button>
      </div>
      <div class="grid-3">
        ${retainers.map((r) => {
          const cl = clients.find((c) => c.id === r.clientId);
          return `
            <div class="card card-tight" style="background:var(--surface-elevated)">
              <div class="flex items-center justify-between gap-2">
                <span class="badge ${r.status === 'Active' ? 'badge-brand' : 'badge-amber'}">${esc(r.status)}</span>
                <span class="text-xs text-muted">Bills day <strong class="mono">${r.billingDay}</strong></span>
              </div>
              <div class="font-bold mt-3" style="font-size:15px">${esc(cl?.company || 'Client')}</div>
              <div class="text-xs text-secondary mt-2">${esc(r.title)}</div>
              <div class="mono font-bold mt-3" style="font-size:22px;color:var(--sage)">${formatZar(r.monthlyFeeZar)}<span class="text-xs text-muted">/mo</span></div>
              <div class="text-xs text-muted mt-2">Last invoiced: <span class="mono">${esc(r.lastInvoicedMonth || 'Not yet')}</span></div>
              <div class="flex gap-2 mt-3" style="padding-top:10px;border-top:1px solid var(--border)">
                <button class="btn btn-xs btn-primary" data-gen-ret-inv="${esc(r.id)}">${icon('receipt', 12)} Generate Invoice</button>
                <button class="btn btn-xs" data-toggle-ret="${esc(r.id)}">${r.status === 'Active' ? 'Pause' : 'Activate'}</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

function createBlankInvoice(preset = {}) {
  const firstClientId = store.state.clients[0]?.id || '';
  const inv = {
    id: `inv_${Date.now()}`,
    invoiceNumber: nextInvoiceNumber(),
    clientId: preset.clientId || firstClientId,
    projectId: preset.projectId || undefined,
    retainerId: preset.retainerId || undefined,
    issueDate: todayIso(),
    dueDate: todayIso(),
    status: 'Draft',
    items: preset.items || [{ id: `it_${Date.now()}`, description: 'Greenway Solutions — Consulting & Implementation', quantity: 1, unitPriceZar: 15000 }],
    notes: 'Please use invoice number as EFT payment reference. Thank you!',
  };
  store.update((s) => ({ ...s, invoices: [...s.invoices, inv] }));
  store.setUi({ financeTab: 'maker', selectedInvoiceId: inv.id });
  showToast(`Created invoice ${inv.invoiceNumber} (ZAR · No Tax)`);
}

export function bindFinance(root) {
  root.querySelectorAll('[data-fin-tab]').forEach((btn) => {
    btn.addEventListener('click', () => store.setUi({ financeTab: btn.getAttribute('data-fin-tab') }));
  });

  root.querySelector('#fin-create-inv')?.addEventListener('click', () => createBlankInvoice());

  root.querySelectorAll('[data-mark-paid]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-mark-paid');
      store.update((s) => ({
        ...s,
        invoices: s.invoices.map((i) => (i.id === id ? { ...i, status: 'Paid', paidDate: todayIso() } : i)),
      }));
      showToast('Invoice marked Paid — Income Analytics updated!');
    });
  });

  root.querySelectorAll('[data-edit-inv]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.setUi({ financeTab: 'maker', selectedInvoiceId: btn.getAttribute('data-edit-inv') });
    });
  });

  // Retainers Tab actions
  root.querySelector('#ret-add-btn')?.addEventListener('click', () => {
    openModal({
      title: 'Add Monthly Retainer',
      bodyHtml: `
        <form id="add-ret-form" class="form-grid">
          <div class="field span-2"><label>Client *</label>
            <select class="select" name="clientId" required>
              ${store.state.clients.map((c) => `<option value="${esc(c.id)}">${esc(c.company)}</option>`).join('')}
            </select>
          </div>
          <div class="field span-2"><label>Retainer Scope Title *</label><input class="input" name="title" required placeholder="e.g. Monthly Growth & Systems Care" /></div>
          <div class="field"><label>Monthly Fee (ZAR, No Tax) *</label><input class="input mono" type="number" name="monthlyFeeZar" value="8500" required /></div>
          <div class="field"><label>Billing Day (1-28)</label><input class="input mono" type="number" min="1" max="28" name="billingDay" value="1" /></div>
        </form>
      `,
      footerHtml: `<button class="btn" id="ar-cancel">Cancel</button><button class="btn btn-primary" id="ar-save">Save Retainer</button>`,
      onMount(modalRoot, close) {
        modalRoot.querySelector('#ar-cancel')?.addEventListener('click', close);
        modalRoot.querySelector('#ar-save')?.addEventListener('click', () => {
          const form = modalRoot.querySelector('#add-ret-form');
          if (!form.reportValidity()) return;
          const fd = new FormData(form);
          const ret = {
            id: `ret_${Date.now()}`,
            clientId: String(fd.get('clientId')),
            title: String(fd.get('title')).trim(),
            monthlyFeeZar: Number(fd.get('monthlyFeeZar')) || 0,
            billingDay: Number(fd.get('billingDay')) || 1,
            status: 'Active',
            startDate: todayIso(),
          };
          store.update((s) => ({ ...s, retainers: [ret, ...s.retainers] }));
          close();
          showToast('Monthly retainer added');
        });
      },
    });
  });

  root.querySelectorAll('[data-gen-ret-inv]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const retId = btn.getAttribute('data-gen-ret-inv');
      const r = store.state.retainers.find((x) => x.id === retId);
      if (!r) return;
      const monthLabel = new Date().toLocaleDateString('en-ZA', { month: 'short', year: 'numeric' });
      const ym = todayIso().slice(0, 7);
      store.update((s) => ({
        ...s,
        retainers: s.retainers.map((x) => (x.id === retId ? { ...x, lastInvoicedMonth: ym } : x)),
      }));
      createBlankInvoice({
        clientId: r.clientId,
        retainerId: r.id,
        items: [{ id: `it_${Date.now()}`, description: `Monthly Retainer (${monthLabel}) — ${r.title}`, quantity: 1, unitPriceZar: r.monthlyFeeZar }],
      });
    });
  });

  root.querySelectorAll('[data-toggle-ret]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-toggle-ret');
      store.update((s) => ({
        ...s,
        retainers: s.retainers.map((r) => (r.id === id ? { ...r, status: r.status === 'Active' ? 'Paused' : 'Active' } : r)),
      }));
    });
  });

  // Invoice Maker bindings
  const invId = store.ui.selectedInvoiceId || store.state.invoices[store.state.invoices.length - 1]?.id;
  if (!invId) return;

  const patchInv = (fn) => {
    store.update((s) => ({
      ...s,
      invoices: s.invoices.map((i) => (i.id === invId ? fn(i) : i)),
    }));
  };

  root.querySelector('#inv-switcher')?.addEventListener('change', (e) => {
    store.setUi({ selectedInvoiceId: e.target.value });
  });
  root.querySelector('#inv-num')?.addEventListener('change', (e) => patchInv((i) => ({ ...i, invoiceNumber: e.target.value })));
  root.querySelector('#inv-status')?.addEventListener('change', (e) => patchInv((i) => ({ ...i, status: e.target.value, paidDate: e.target.value === 'Paid' ? todayIso() : i.paidDate })));
  root.querySelector('#inv-client')?.addEventListener('change', (e) => patchInv((i) => ({ ...i, clientId: e.target.value })));
  root.querySelector('#inv-issue')?.addEventListener('change', (e) => patchInv((i) => ({ ...i, issueDate: e.target.value })));
  root.querySelector('#inv-due')?.addEventListener('change', (e) => patchInv((i) => ({ ...i, dueDate: e.target.value })));
  root.querySelector('#inv-notes')?.addEventListener('change', (e) => patchInv((i) => ({ ...i, notes: e.target.value })));

  root.querySelector('#inv-add-item')?.addEventListener('click', () => {
    patchInv((i) => ({
      ...i,
      items: [...(i.items || []), { id: `it_${Date.now()}`, description: 'Additional Deliverable', quantity: 1, unitPriceZar: 5000 }],
    }));
  });

  root.querySelectorAll('[data-item-desc]').forEach((inp) => {
    inp.addEventListener('change', () => {
      const idx = Number(inp.getAttribute('data-item-desc'));
      patchInv((i) => ({ ...i, items: i.items.map((it, k) => (k === idx ? { ...it, description: inp.value } : it)) }));
    });
  });
  root.querySelectorAll('[data-item-qty]').forEach((inp) => {
    inp.addEventListener('change', () => {
      const idx = Number(inp.getAttribute('data-item-qty'));
      patchInv((i) => ({ ...i, items: i.items.map((it, k) => (k === idx ? { ...it, quantity: Number(inp.value) || 1 } : it)) }));
    });
  });
  root.querySelectorAll('[data-item-price]').forEach((inp) => {
    inp.addEventListener('change', () => {
      const idx = Number(inp.getAttribute('data-item-price'));
      patchInv((i) => ({ ...i, items: i.items.map((it, k) => (k === idx ? { ...it, unitPriceZar: Number(inp.value) || 0 } : it)) }));
    });
  });
  root.querySelectorAll('[data-del-item]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-del-item'));
      patchInv((i) => ({ ...i, items: i.items.filter((_, k) => k !== idx) }));
    });
  });

  root.querySelector('#inv-delete')?.addEventListener('click', () => {
    store.update((s) => ({ ...s, invoices: s.invoices.filter((i) => i.id !== invId) }));
    store.setUi({ financeTab: 'invoices', selectedInvoiceId: null });
    showToast('Invoice deleted');
  });

  root.querySelector('#inv-print-pdf')?.addEventListener('click', () => {
    window.print();
  });
}
