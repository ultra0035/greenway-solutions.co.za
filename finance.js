// Finance Hub — Client Pricing Quotes (NOT Invoices), ZAR Non-VAT Invoices & Monthly Retainers

import {
  esc,
  formatZar,
  formatDate,
  calculateProjectCommercials,
  calculateQuoteTotals,
  todayIso,
  addDaysIso,
} from '../data.js';
import { calculateInvoiceTotalZar, computeAnalytics } from '../engine.js';
import { GREENWAY_LOGO_FULL, icon } from '../icons.js';
import { store, showToast } from '../store.js';

function nextInvoiceNumber() {
  const prefix = store.state.company.invoicePrefix || 'GW-2026-';
  return `${prefix}${String((store.state.invoices || []).length + 1).padStart(3, '0')}`;
}

function nextQuoteNumber() {
  const prefix = store.state.company.quotePrefix || 'QT-2026-';
  return `${prefix}${String((store.state.quotes || []).length + 1).padStart(3, '0')}`;
}

const QUOTE_STATUSES = ['Pending', 'Sent', 'Accepted', 'Rejected', 'Draft', 'Expired'];
const INVOICE_STATUSES = ['Draft', 'Sent', 'Paid', 'Overdue'];

function quoteStatusBadge(status) {
  switch (status) {
    case 'Accepted':
      return 'badge-brand';
    case 'Pending':
      return 'badge-amber';
    case 'Sent':
      return 'badge-sky';
    case 'Rejected':
    case 'Declined':
    case 'Expired':
      return 'badge-red';
    default:
      return '';
  }
}

function printCleanPdf(docTitle) {
  const prevTitle = document.title;
  document.title = docTitle || 'Greenway-Solutions';
  const restore = () => {
    document.title = prevTitle;
    window.removeEventListener('afterprint', restore);
  };
  window.addEventListener('afterprint', restore);
  window.print();
  setTimeout(restore, 1500);
}

export function renderFinance() {
  const { state, ui } = store;
  const tab = ui.financeTab || 'invoices';
  const stats = computeAnalytics(state);
  const retainerProjects = state.projects.filter((p) => p.billingType === 'monthly_retainer');
  const quotes = state.quotes || [];

  return `
    <div class="flex items-center justify-between flex-wrap gap-3 mb-4 no-print">
      <div>
        <h2 style="margin:0;font-size:21px;font-weight:750;letter-spacing:-0.025em">Quotes, Invoices & Retainers</h2>
        <p class="text-muted text-sm" style="margin:3px 0 0">Strictly ZAR (R) · Non-VAT Vendor (under R1,000,000 SA turnover threshold — zero tax applied). Quotes never affect income until converted to an invoice.</p>
      </div>
      <div class="tabs">
        <button class="tab-btn ${tab === 'invoices' ? 'active' : ''}" data-fin-tab="invoices">Invoices (${state.invoices.length})</button>
        <button class="tab-btn ${tab === 'maker' ? 'active' : ''}" data-fin-tab="maker">Invoice Maker</button>
        <button class="tab-btn ${tab === 'quotes' ? 'active' : ''}" data-fin-tab="quotes">Quotes (${quotes.length})</button>
        <button class="tab-btn ${tab === 'quote-maker' ? 'active' : ''}" data-fin-tab="quote-maker">Quote Maker</button>
        <button class="tab-btn ${tab === 'retainers' ? 'active' : ''}" data-fin-tab="retainers">Retainers (${retainerProjects.length})</button>
      </div>
    </div>

    <div class="kpi-grid no-print">
      <div class="kpi-card">
        <div class="kpi-label"><span>Collected Income</span><span class="badge badge-brand">Paid</span></div>
        <div class="kpi-value">${formatZar(stats.collectedZar)}</div>
        <div class="kpi-meta">Paid invoices only · Pure ZAR</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Awaiting Payment</span><span class="badge badge-amber">Sent</span></div>
        <div class="kpi-value">${formatZar(stats.pendingZar)}</div>
        <div class="kpi-meta">Invoices sent to clients</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Overdue Balance</span><span class="badge badge-red">Action</span></div>
        <div class="kpi-value" style="color:${stats.overdueZar ? 'var(--red)' : 'inherit'}">${formatZar(stats.overdueZar)}</div>
        <div class="kpi-meta">${quotes.length} pricing quote(s) drafted</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Monthly Retainers (MRR)</span><span class="badge badge-sky">Recurring</span></div>
        <div class="kpi-value">${formatZar(stats.mrrZar)}<span class="text-xs text-muted">/mo</span></div>
        <div class="kpi-meta">${stats.vatThresholdPct}% of R1M VAT threshold</div>
      </div>
    </div>

    ${
      tab === 'invoices'
        ? renderInvoicesList()
        : tab === 'maker'
          ? renderInvoiceMaker()
          : tab === 'quotes'
            ? renderQuotesList()
            : tab === 'quote-maker'
              ? renderQuoteMaker()
              : renderRetainersTab(retainerProjects)
    }
  `;
}

/* ============================================================================
 * 1. INVOICES LEDGER & ZAR NON-VAT INVOICE MAKER
 * ========================================================================== */

function renderInvoicesList() {
  const { invoices, clients } = store.state;
  const sorted = [...invoices].sort((a, b) => (b.issueDate || '').localeCompare(a.issueDate || ''));

  return `
    <div class="card">
      <div class="card-header">
        <div>
          <h3 class="card-title">All Invoices & Payment Ledger</h3>
          <p class="card-subtitle">Update status, preview/save clean PDFs, or delete invoices (deletes sync directly to Supabase).</p>
        </div>
        <div class="flex gap-2 flex-wrap">
          <button class="btn btn-sm" id="fin-create-quote">${icon('plus')} New Client Quote</button>
          <button class="btn btn-primary btn-sm" id="fin-create-inv">${icon('plus')} Create New Invoice</button>
        </div>
      </div>
      ${sorted.length ? `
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
                    <td><div class="font-semibold">${esc(client?.company || 'Client')}</div><div class="text-xs text-muted">${esc(client?.name || '')}</div></td>
                    <td class="text-xs text-secondary" style="max-width:240px">${esc(inv.items?.[0]?.description || 'Services')}</td>
                    <td class="mono text-xs">${formatDate(inv.issueDate)}</td>
                    <td class="mono text-xs">${formatDate(inv.dueDate)}</td>
                    <td class="mono font-bold">${formatZar(total)}</td>
                    <td>
                      <select class="select" data-row-inv-status="${esc(inv.id)}" style="width:105px;padding:4px 7px;font-size:11.5px">
                        ${INVOICE_STATUSES.map((st) => `<option value="${st}" ${inv.status === st ? 'selected' : ''}>${st}</option>`).join('')}
                      </select>
                    </td>
                    <td>
                      <div class="flex gap-2">
                        ${inv.status !== 'Paid' ? `<button class="btn btn-xs btn-primary" data-mark-paid="${esc(inv.id)}">Mark Paid</button>` : ''}
                        <button class="btn btn-xs" data-edit-inv="${esc(inv.id)}">PDF / Edit</button>
                        <button class="btn btn-xs btn-danger" data-del-inv-row="${esc(inv.id)}">Delete</button>
                      </div>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      ` : `
        <div style="text-align:center;padding:34px 16px" class="text-muted text-sm">
          No invoices created yet. Create a client first, convert an accepted Quote, or generate an invoice straight from a project payment stage or monthly retainer.
        </div>
      `}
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
    return `
      <div class="card" style="text-align:center;padding:38px 20px">
        <div class="text-muted text-sm mb-3">${clients.length ? 'No invoices drafted yet.' : 'Add a client in Clients & Projects first, or convert an accepted Quote into an invoice.'}</div>
        <button class="btn btn-primary" id="${clients.length ? 'fin-create-inv' : 'fin-go-clients'}">${clients.length ? 'Create First ZAR Invoice' : 'Go to Clients & Projects →'}</button>
      </div>
    `;
  }
  const client = clients.find((c) => c.id === inv.clientId) || clients[0];
  const totalZar = calculateInvoiceTotalZar(inv);

  return `
    <div class="grid-main-side" style="align-items:start">
      <div class="card no-print">
        <div class="card-header">
          <div><h3 class="card-title">ZAR Invoice Editor</h3><p class="card-subtitle">Non-VAT Vendor · Live print-ready A4 preview</p></div>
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
              <input class="input mono" type="number" data-item-qty="${idx}" value="${item.quantity}" style="width:64px" />
              <input class="input mono" type="number" data-item-price="${idx}" value="${item.unitPriceZar}" style="width:110px" />
              <button class="btn btn-xs btn-ghost" data-del-item="${idx}">✕</button>
            </div>
          `).join('')}
        </div>

        <div class="field mb-4">
          <label>Invoice Notes</label>
          <textarea class="textarea" id="inv-notes">${esc(inv.notes || '')}</textarea>
        </div>

        <div class="flex justify-between items-center flex-wrap gap-2">
          <button class="btn btn-danger btn-sm" id="inv-delete" data-inv-id="${esc(inv.id)}">Delete Invoice</button>
          <button class="btn btn-primary" id="inv-print-pdf">${icon('printer')} Print / Save PDF</button>
        </div>
      </div>

      <div class="invoice-sheet" id="printable-invoice">
        <div class="flex justify-between items-start gap-4" style="border-bottom:2px solid #0f1f18;padding-bottom:18px">
          <div>
            <div>${GREENWAY_LOGO_FULL}</div>
            <div style="font-size:11.5px;color:#4b6156;margin-top:8px;line-height:1.5">
              ${esc(company.address)}<br />
              ${esc(company.email)} ${company.phone ? `· ${esc(company.phone)}` : ''}
            </div>
          </div>
          <div style="text-align:right">
            <div style="font-size:24px;font-weight:800;color:#059669">INVOICE</div>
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
            <div style="font-size:10.5px;text-transform:uppercase;letter-spacing:0.08em;color:#4b6156;font-weight:700">Status</div>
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
            Bank: <strong>${esc(company.bankName || 'Set in Settings')}</strong><br />
            Account Holder: <strong>${esc(company.accountHolder)}</strong><br />
            Account Number: <strong class="mono">${esc(company.accountNumber || '—')}</strong><br />
            Branch Code: <strong class="mono">${esc(company.branchCode || '—')}</strong> (${esc(company.accountType)})<br />
            Reference: <strong class="mono">${esc(inv.invoiceNumber)}</strong>
          </div>

          <div style="min-width:210px">
            <div class="flex justify-between" style="padding:6px 0;font-size:12.5px;color:#4b6156"><span>Subtotal</span><span class="mono">${formatZar(totalZar)}</span></div>
            <div class="flex justify-between" style="padding:6px 0;font-size:12px;color:#4b6156"><span>VAT / Tax</span><span class="mono">R 0 (Non-VAT)</span></div>
            <div class="flex justify-between" style="padding:10px 0 4px;border-top:2px solid #0f1f18;font-size:16px;font-weight:800;color:#0f1f18">
              <span>Total Due (ZAR)</span><span class="mono" style="color:#059669">${formatZar(totalZar)}</span>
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

/* ============================================================================
 * 2. CLIENT QUOTES / PRICING PROPOSALS (NOT AN INVOICE)
 * ========================================================================== */

function renderQuotesList() {
  const quotes = store.state.quotes || [];
  const sorted = [...quotes].sort((a, b) => (b.issueDate || '').localeCompare(a.issueDate || ''));

  return `
    <div class="card">
      <div class="card-header">
        <div>
          <h3 class="card-title">Client Pricing Quotes & Proposals</h3>
          <p class="card-subtitle">Send clear ZAR pricing estimates (Admin/Onboarding, Setup, Staged Project, or Monthly Retainer) — clearly marked <strong>NOT an Invoice</strong>. Convert to an Invoice in 1 click once accepted.</p>
        </div>
        <button class="btn btn-primary btn-sm" id="fin-create-quote">${icon('plus')} Create New Quote</button>
      </div>
      ${sorted.length ? `
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Quote #</th>
                <th>Prepared For</th>
                <th>Proposal / Scope</th>
                <th>Valid Until</th>
                <th>Quoted Pricing (ZAR)</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${sorted.map((qt) => {
                const totals = calculateQuoteTotals(qt);
                return `
                  <tr>
                    <td class="mono font-bold">${esc(qt.quoteNumber)}</td>
                    <td>
                      <div class="font-semibold">${esc(qt.recipientCompany || 'Prospect')}</div>
                      <div class="text-xs text-muted">${esc(qt.recipientName || '')}</div>
                    </td>
                    <td class="text-xs text-secondary" style="max-width:240px">${esc(qt.title || 'Project Pricing Quotation')}</td>
                    <td class="mono text-xs">${formatDate(qt.validUntil)}</td>
                    <td class="mono font-bold">
                      ${totals.onceOffZar ? `<div>${formatZar(totals.onceOffZar)} <span class="text-xs text-muted">once-off</span></div>` : ''}
                      ${totals.monthlyZar ? `<div style="color:var(--sage)">${formatZar(totals.monthlyZar)}<span class="text-xs text-muted">/mo</span></div>` : ''}
                      ${!totals.onceOffZar && !totals.monthlyZar ? 'R 0' : ''}
                    </td>
                    <td>
                      <select class="select" data-row-quote-status="${esc(qt.id)}" style="width:110px;padding:4px 7px;font-size:11.5px">
                        ${QUOTE_STATUSES.map((st) => `<option value="${st}" ${qt.status === st ? 'selected' : ''}>${st}</option>`).join('')}
                      </select>
                    </td>
                    <td>
                      <div class="flex gap-2">
                        <button class="btn btn-xs" data-edit-quote="${esc(qt.id)}">PDF / Edit</button>
                        <button class="btn btn-xs btn-primary" data-convert-quote="${esc(qt.id)}">Convert → Invoice</button>
                        <button class="btn btn-xs btn-danger" data-del-quote-row="${esc(qt.id)}">Delete</button>
                      </div>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      ` : `
        <div style="text-align:center;padding:34px 16px" class="text-muted text-sm">
          No client quotes created yet. Click <strong>Create New Quote</strong> to send a branded ZAR pricing estimate to any lead or client.
        </div>
      `}
    </div>
  `;
}

function renderQuoteMaker() {
  const { quotes = [], clients, contacts, company } = store.state;
  const activeId = store.ui.selectedQuoteId && quotes.some((q) => q.id === store.ui.selectedQuoteId)
    ? store.ui.selectedQuoteId
    : quotes[quotes.length - 1]?.id;
  const qt = quotes.find((q) => q.id === activeId);

  if (!qt) {
    return `
      <div class="card" style="text-align:center;padding:38px 20px">
        <div class="text-muted text-sm mb-3">No quotes drafted yet. Create a pricing quote for any Lead (Contacts CRM), Client, or custom prospect.</div>
        <button class="btn btn-primary" id="fin-create-quote">${icon('plus')} Create First Client Quote</button>
      </div>
    `;
  }

  const totals = calculateQuoteTotals(qt);
  const selectedLinkVal = qt.clientId
    ? `client:${qt.clientId}`
    : qt.contactId
      ? `contact:${qt.contactId}`
      : 'custom';

  return `
    <div class="grid-main-side" style="align-items:start">
      <div class="card no-print">
        <div class="card-header">
          <div>
            <h3 class="card-title">Client Quote Editor</h3>
            <p class="card-subtitle">Pricing Proposal · Clearly marked <strong>NOT an Invoice</strong></p>
          </div>
          <div class="flex gap-2">
            <select class="select" id="qt-switcher" style="width:150px;padding:5px 8px;font-size:12px">
              ${quotes.map((x) => `<option value="${esc(x.id)}" ${x.id === qt.id ? 'selected' : ''}>${esc(x.quoteNumber)}</option>`).join('')}
            </select>
            <button class="btn btn-sm btn-primary" id="fin-create-quote">${icon('plus')} New</button>
          </div>
        </div>

        <div class="form-grid mb-4">
          <div class="field"><label>Quote Number</label><input class="input mono" id="qt-num" value="${esc(qt.quoteNumber)}" /></div>
          <div class="field"><label>Quote Status</label>
            <select class="select" id="qt-status">
              ${QUOTE_STATUSES.map((st) => `<option value="${st}" ${qt.status === st ? 'selected' : ''}>${st}</option>`).join('')}
            </select>
          </div>

          <div class="field span-2">
            <label>Auto-Fill From Contact / Lead or Client</label>
            <select class="select" id="qt-recipient-link">
              <option value="custom" ${selectedLinkVal === 'custom' ? 'selected' : ''}>Custom / Manual Recipient</option>
              ${contacts.length ? `<optgroup label="Leads (Contacts CRM)">${contacts.map((c) => `<option value="contact:${esc(c.id)}" ${selectedLinkVal === `contact:${c.id}` ? 'selected' : ''}>${esc(c.company)} — ${esc(c.name)} (${esc(c.stage)})</option>`).join('')}</optgroup>` : ''}
              ${clients.length ? `<optgroup label="Existing Clients">${clients.map((c) => `<option value="client:${esc(c.id)}" ${selectedLinkVal === `client:${c.id}` ? 'selected' : ''}>${esc(c.company)} — ${esc(c.name)}</option>`).join('')}</optgroup>` : ''}
            </select>
          </div>

          <div class="field"><label>Client / Prospect Company</label><input class="input" id="qt-rec-company" value="${esc(qt.recipientCompany || '')}" placeholder="Business name" /></div>
          <div class="field"><label>Contact Person</label><input class="input" id="qt-rec-name" value="${esc(qt.recipientName || '')}" placeholder="Full name" /></div>
          <div class="field"><label>Email</label><input class="input" id="qt-rec-email" value="${esc(qt.recipientEmail || '')}" placeholder="client@company.co.za" /></div>
          <div class="field"><label>Phone / WhatsApp</label><input class="input mono" id="qt-rec-phone" value="${esc(qt.recipientPhone || '')}" placeholder="+27 ..." /></div>

          <div class="field span-2"><label>Quote Title / Proposal Summary</label><input class="input" id="qt-title" value="${esc(qt.title || '')}" placeholder="e.g. Website Build, Admin Setup & Monthly Growth Retainer" /></div>
          <div class="field"><label>Quote Date</label><input class="input mono" type="date" id="qt-issue" value="${esc(qt.issueDate)}" /></div>
          <div class="field"><label>Valid Until</label><input class="input mono" type="date" id="qt-valid" value="${esc(qt.validUntil)}" /></div>
        </div>

        <div class="mb-3" style="padding:10px 12px;border-radius:10px;background:var(--surface-elevated);border:1px solid var(--border)">
          <div class="text-xs font-bold uppercase text-muted mb-2" style="letter-spacing:0.06em">1-Click Offer Templates — FMS · DMS · Tombstones · #4 Upsell (Non-VAT · Edit Freely)</div>
          <div class="flex flex-wrap gap-2">
            <button class="btn btn-xs" data-qt-offer="fms_pilot">1. FMS Pilot (R5k)</button>
            <button class="btn btn-xs" data-qt-offer="dms_sprint">2. DMS Sprint + Showroom (R3.5k)</button>
            <button class="btn btn-xs" data-qt-offer="tombstone_essential">3. Tombstones Essential (R7.5k)</button>
            <button class="btn btn-xs" data-qt-offer="tombstone_growth">3. Tombstones Growth + QR (R12.5k)</button>
            <button class="btn btn-xs" data-qt-offer="upsell_launch_pack">4. Launch QR + Flyer + Social (R2.2k)</button>
            <button class="btn btn-xs" data-qt-offer="upsell_care">4. Upsell Starter (R1.5k/mo)</button>
            <button class="btn btn-xs" data-qt-offer="upsell_growth">4. Upsell Growth (R4k/mo)</button>
            <button class="btn btn-xs" data-qt-offer="upsell_authority">4. Upsell Authority (R6.5k/mo)</button>
          </div>
          <div class="text-xs text-muted mt-2">💡 <strong>Discount &amp; Handover Rule:</strong> Never give a free discount — trade any discount for a 3-month upsell pack, video testimonial, case study, or faster payment. Always attach #4 Upsell Pack at handover!</div>
        </div>

        <div class="flex items-center justify-between flex-wrap gap-2 mb-2">
          <label class="text-xs font-bold uppercase text-muted" style="letter-spacing:0.06em">Quoted Pricing Breakdown (ZAR · No Tax)</label>
          <button class="btn btn-xs" id="qt-add-item">${icon('plus', 12)} Custom Item</button>
        </div>

        <div class="flex flex-wrap gap-2 mb-3">
          <button class="btn btn-xs" data-qt-preset="admin">+ Admin / Onboarding Fee</button>
          <button class="btn btn-xs" data-qt-preset="setup">+ Software Setup Fee</button>
          <button class="btn btn-xs" data-qt-preset="project">+ Project Build / Stage</button>
          <button class="btn btn-xs" data-qt-preset="retainer">+ Monthly Retainer</button>
        </div>

        <div class="flex-col gap-2 mb-4">
          ${(qt.items || []).map((item, idx) => `
            <div class="flex gap-2 items-center flex-wrap" style="padding:8px;border-radius:8px;background:var(--bg-subtle);border:1px solid var(--border)">
              <input class="input" data-qitem-desc="${idx}" value="${esc(item.description)}" placeholder="Item / deliverable description" style="flex:1;min-width:160px" />
              <select class="select" data-qitem-cycle="${idx}" style="width:104px;padding:6px 8px;font-size:12px">
                <option value="once_off" ${item.billingCycle !== 'monthly' ? 'selected' : ''}>Once-Off</option>
                <option value="monthly" ${item.billingCycle === 'monthly' ? 'selected' : ''}>Monthly</option>
              </select>
              <input class="input mono" type="number" data-qitem-qty="${idx}" value="${item.quantity}" style="width:58px" title="Quantity" />
              <input class="input mono" type="number" data-qitem-price="${idx}" value="${item.unitPriceZar}" style="width:105px" title="Unit Price (ZAR)" />
              <button class="btn btn-xs btn-ghost" data-del-qitem="${idx}">✕</button>
            </div>
          `).join('')}
        </div>

        <div class="field mb-3">
          <label>Quote Terms & Payment Structure</label>
          <textarea class="textarea" id="qt-terms" style="min-height:68px">${esc(qt.terms || '')}</textarea>
        </div>

        <div class="field mb-4">
          <label>Additional Notes / Scope Deliverables</label>
          <textarea class="textarea" id="qt-notes" style="min-height:64px">${esc(qt.notes || '')}</textarea>
        </div>

        <div class="flex justify-between items-center flex-wrap gap-2">
          <button class="btn btn-danger btn-sm" id="qt-delete" data-qt-id="${esc(qt.id)}">Delete Quote</button>
          <div class="flex gap-2 flex-wrap">
            <button class="btn btn-sm" data-convert-quote="${esc(qt.id)}">Convert → Invoice</button>
            <button class="btn btn-primary" id="qt-print-pdf">${icon('printer')} Print / Save Quote PDF</button>
          </div>
        </div>
      </div>

      <!-- Printable A4 QUOTATION Sheet (Distinct from Invoice) -->
      <div class="invoice-sheet" id="printable-quote">
        <div class="flex justify-between items-start gap-4" style="border-bottom:2px solid #0f1f18;padding-bottom:18px">
          <div>
            <div>${GREENWAY_LOGO_FULL}</div>
            <div style="font-size:11.5px;color:#4b6156;margin-top:8px;line-height:1.5">
              ${esc(company.address)}<br />
              ${esc(company.email)} ${company.phone ? `· ${esc(company.phone)}` : ''}
            </div>
          </div>
          <div style="text-align:right">
            <div style="font-size:24px;font-weight:800;color:#0284c7;letter-spacing:0.02em">QUOTATION</div>
            <div style="display:inline-block;margin-top:3px;padding:2px 8px;border-radius:999px;background:#e0f2fe;color:#0369a1;font-size:10px;font-weight:700;letter-spacing:0.05em">
              PRICING ESTIMATE · NOT AN INVOICE
            </div>
            <div class="mono" style="font-size:13px;font-weight:700;margin-top:6px">${esc(qt.quoteNumber)}</div>
            <div style="font-size:11.5px;color:#4b6156;margin-top:4px">
              Date: <strong class="mono">${formatDate(qt.issueDate)}</strong><br />
              Valid Until: <strong class="mono">${formatDate(qt.validUntil)}</strong>
            </div>
          </div>
        </div>

        <div class="flex justify-between gap-4" style="margin-top:18px">
          <div>
            <div style="font-size:10.5px;text-transform:uppercase;letter-spacing:0.08em;color:#4b6156;font-weight:700">Prepared For</div>
            <div style="font-size:14.5px;font-weight:700;margin-top:3px">${esc(qt.recipientCompany || 'Prospective Client')}</div>
            <div style="font-size:12px;color:#4b6156">
              ${esc(qt.recipientName || '')}${qt.recipientName && (qt.recipientEmail || qt.recipientPhone) ? '<br />' : ''}
              ${esc(qt.recipientEmail || '')}${qt.recipientEmail && qt.recipientPhone ? '<br />' : ''}
              ${esc(qt.recipientPhone || '')}
            </div>
          </div>
          <div style="text-align:right;max-width:260px">
            <div style="font-size:10.5px;text-transform:uppercase;letter-spacing:0.08em;color:#4b6156;font-weight:700">Proposal / Scope</div>
            <div style="font-size:13px;font-weight:700;margin-top:4px;color:#0f1f18">${esc(qt.title || 'Project Pricing Quotation')}</div>
            <div style="margin-top:6px;display:inline-block;padding:2px 10px;border-radius:999px;font-size:11px;font-weight:700;background:${qt.status === 'Accepted' ? '#d1fae5' : '#e0f2fe'};color:${qt.status === 'Accepted' ? '#065f46' : '#0369a1'}">
              ${esc(qt.status.toUpperCase())}
            </div>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th>Description / Deliverable</th>
              <th style="text-align:center;width:85px">Billing</th>
              <th style="text-align:right;width:55px">Qty</th>
              <th style="text-align:right;width:110px">Rate (ZAR)</th>
              <th style="text-align:right;width:120px">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            ${(qt.items || []).map((item) => `
              <tr>
                <td>${esc(item.description)}</td>
                <td style="text-align:center;font-size:11px;color:${item.billingCycle === 'monthly' ? '#059669' : '#4b6156'};font-weight:600">
                  ${item.billingCycle === 'monthly' ? 'Monthly' : 'Once-Off'}
                </td>
                <td class="mono" style="text-align:right">${item.quantity}</td>
                <td class="mono" style="text-align:right">${formatZar(item.unitPriceZar)}</td>
                <td class="mono" style="text-align:right;font-weight:600">
                  ${formatZar((Number(item.quantity) || 0) * (Number(item.unitPriceZar) || 0))}${item.billingCycle === 'monthly' ? '/mo' : ''}
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>

        <div class="flex justify-between items-start gap-4" style="margin-top:22px">
          <div style="background:#f4f8fb;border:1px solid #d5e4ee;border-radius:8px;padding:12px 14px;font-size:11.5px;line-height:1.55;max-width:320px">
            <div style="font-weight:700;color:#0f1f18;margin-bottom:4px">Quotation Terms &amp; Validity</div>
            <div style="color:#374b42;white-space:pre-line">${esc(qt.terms || 'This is a pricing quotation and NOT a tax invoice.')}</div>
            ${qt.notes ? `<div style="margin-top:8px;padding-top:8px;border-top:1px solid #d5e4ee;color:#4b6156;white-space:pre-line">${esc(qt.notes)}</div>` : ''}
          </div>

          <div style="min-width:225px">
            ${totals.onceOffZar > 0 || totals.monthlyZar === 0 ? `
              <div class="flex justify-between" style="padding:6px 0;font-size:12.5px;color:#4b6156">
                <span>Once-Off Fees</span>
                <span class="mono" style="font-weight:600">${formatZar(totals.onceOffZar)}</span>
              </div>
            ` : ''}
            ${totals.monthlyZar > 0 ? `
              <div class="flex justify-between" style="padding:6px 0;font-size:12.5px;color:#059669">
                <span>Monthly Retainer</span>
                <span class="mono" style="font-weight:700">${formatZar(totals.monthlyZar)}/mo</span>
              </div>
            ` : ''}
            <div class="flex justify-between" style="padding:6px 0;font-size:12px;color:#4b6156">
              <span>VAT / Tax</span>
              <span class="mono">R 0 (Non-VAT)</span>
            </div>
            <div class="flex justify-between" style="padding:10px 0 4px;border-top:2px solid #0f1f18;font-size:15.5px;font-weight:800;color:#0f1f18">
              <span>${totals.onceOffZar > 0 ? 'Initial Investment' : 'Monthly Investment'}</span>
              <span class="mono" style="color:#0284c7">${formatZar(totals.onceOffZar > 0 ? totals.onceOffZar : totals.monthlyZar)}${totals.onceOffZar === 0 && totals.monthlyZar > 0 ? '/mo' : ''}</span>
            </div>
            ${totals.onceOffZar > 0 && totals.monthlyZar > 0 ? `
              <div class="flex justify-between" style="padding:4px 0;font-size:12px;font-weight:700;color:#059669">
                <span>+ Ongoing Monthly</span>
                <span class="mono">${formatZar(totals.monthlyZar)}/mo</span>
              </div>
            ` : ''}
          </div>
        </div>

        <div style="margin-top:24px;padding-top:14px;border-top:1px dashed #cbd5e1;display:grid;grid-template-columns:1fr 1fr;gap:20px;font-size:11px;color:#4b6156">
          <div>
            <div style="font-weight:700;color:#0f1f18;margin-bottom:18px">Client Acceptance (Optional Approval)</div>
            <div style="border-bottom:1px solid #94a3b8;margin-bottom:4px"></div>
            <div>Name &amp; Signature</div>
          </div>
          <div>
            <div style="font-weight:700;color:#0f1f18;margin-bottom:18px">Date Accepted</div>
            <div style="border-bottom:1px solid #94a3b8;margin-bottom:4px"></div>
            <div>An official ZAR Invoice will be issued upon acceptance.</div>
          </div>
        </div>

        <div style="margin-top:18px;padding-top:10px;border-top:1px solid #e4eae6;font-size:10.5px;color:#5a6f64;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap">
          <span><strong>Quotation Only — Not a Tax Invoice</strong> · Valid until ${formatDate(qt.validUntil)}</span>
          <span>${esc(company.taxNotice)}</span>
        </div>
      </div>
    </div>
  `;
}

/* ============================================================================
 * 3. MONTHLY RETAINERS TAB
 * ========================================================================== */

function renderRetainersTab(retainerProjects) {
  const { clients } = store.state;
  return `
    <div class="card">
      <div class="card-header">
        <div>
          <h3 class="card-title">Monthly Retainers</h3>
          <p class="card-subtitle">Automatically synced from your Monthly Retainer projects in Clients & Projects (Admin, Software Setup & Monthly Fee).</p>
        </div>
        <button class="btn btn-primary btn-sm" id="fin-go-clients">${icon('plus')} New Retainer Project</button>
      </div>
      ${retainerProjects.length ? `
        <div class="grid-3">
          ${retainerProjects.map((p) => {
            const cl = clients.find((c) => c.id === p.clientId);
            const com = calculateProjectCommercials(p);
            const status = p.retainerStatus || 'Active';
            return `
              <div class="card card-tight" style="background:var(--surface-elevated)">
                <div class="flex items-center justify-between gap-2">
                  <span class="badge ${status === 'Active' ? 'badge-brand' : 'badge-amber'}">${esc(status)}</span>
                  <span class="text-xs text-muted">Bills day <strong class="mono">${p.billingDay || 1}</strong></span>
                </div>
                <div class="font-bold mt-3" style="font-size:15px">${esc(cl?.company || 'Client')}</div>
                <div class="text-xs text-secondary mt-2">${esc(p.name)}</div>
                <div class="mono font-bold mt-3" style="font-size:22px;color:var(--sage)">${formatZar(com.monthlyFee)}<span class="text-xs text-muted">/mo</span></div>
                <div class="text-xs text-muted mt-2">Admin: ${formatZar(com.adminFee)} · Setup: ${formatZar(com.setupFee)}</div>
                <div class="flex gap-2 mt-3 flex-wrap" style="padding-top:10px;border-top:1px solid var(--border)">
                  <button class="btn btn-xs btn-primary" data-gen-ret-inv="${esc(p.id)}">${icon('receipt', 12)} Invoice Month</button>
                  <button class="btn btn-xs" data-toggle-ret="${esc(p.id)}">${status === 'Active' ? 'Pause' : 'Activate'}</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      ` : `
        <div style="text-align:center;padding:34px 16px" class="text-muted text-sm">
          No monthly retainers yet. Create a project with <strong>Engagement Type: Monthly Retainer</strong> inside Clients & Projects.
        </div>
      `}
    </div>
  `;
}

/* ============================================================================
 * CREATORS & CONVERTERS
 * ========================================================================== */

function createBlankInvoice(preset = {}) {
  const firstClientId = store.state.clients[0]?.id;
  if (!preset.clientId && !firstClientId) {
    showToast('Add a client in Clients & Projects first (or convert an accepted Quote)');
    store.navigate('clients');
    return;
  }
  const inv = {
    id: `inv_${Date.now()}`,
    invoiceNumber: nextInvoiceNumber(),
    clientId: preset.clientId || firstClientId,
    projectId: preset.projectId || undefined,
    isRetainerInvoice: Boolean(preset.isRetainerInvoice),
    issueDate: todayIso(),
    dueDate: todayIso(),
    status: 'Draft',
    items: preset.items || [{ id: `it_${Date.now()}`, description: 'Greenway Solutions — Services', quantity: 1, unitPriceZar: 0 }],
    notes: preset.notes || 'Please use invoice number as EFT payment reference. Thank you!',
  };
  store.update((s) => ({ ...s, invoices: [...s.invoices, inv] }));
  store.setUi({ financeTab: 'maker', selectedInvoiceId: inv.id });
  showToast(`Created invoice ${inv.invoiceNumber} (ZAR · No Tax)`);
  return inv;
}

function createBlankQuote(preset = {}) {
  const firstClient = store.state.clients[0];
  const firstContact = store.state.contacts[0];
  const defaultRec = firstClient
    ? { clientId: firstClient.id, contactId: firstClient.contactId || null, recipientCompany: firstClient.company, recipientName: firstClient.name, recipientEmail: firstClient.email, recipientPhone: firstClient.phone }
    : firstContact
      ? { clientId: null, contactId: firstContact.id, recipientCompany: firstContact.company, recipientName: firstContact.name, recipientEmail: firstContact.email, recipientPhone: firstContact.phone }
      : { clientId: null, contactId: null, recipientCompany: '', recipientName: '', recipientEmail: '', recipientPhone: '' };

  const qt = {
    id: `qt_${Date.now()}`,
    quoteNumber: nextQuoteNumber(),
    contactId: preset.contactId ?? defaultRec.contactId,
    clientId: preset.clientId ?? defaultRec.clientId,
    recipientCompany: preset.recipientCompany ?? defaultRec.recipientCompany,
    recipientName: preset.recipientName ?? defaultRec.recipientName,
    recipientEmail: preset.recipientEmail ?? defaultRec.recipientEmail,
    recipientPhone: preset.recipientPhone ?? defaultRec.recipientPhone,
    title: preset.title || 'Project Pricing Quotation',
    billingModel: 'once_off',
    issueDate: todayIso(),
    validUntil: addDaysIso(14),
    status: 'Pending',
    items: preset.items || [
      { id: `qit_${Date.now()}_1`, description: 'Admin & Onboarding Fee', billingCycle: 'once_off', quantity: 1, unitPriceZar: 0 },
      { id: `qit_${Date.now()}_2`, description: 'Project Build / Implementation', billingCycle: 'once_off', quantity: 1, unitPriceZar: 0 },
    ],
    terms: 'This document is a pricing quotation and NOT a tax invoice.\nPricing is valid for 14 days from the issue date.\nWork commences upon acceptance and onboarding/deposit payment.',
    notes: '',
    convertedInvoiceId: null,
  };
  store.update((s) => ({ ...s, quotes: [...(s.quotes || []), qt] }));
  store.setUi({ financeTab: 'quote-maker', selectedQuoteId: qt.id });
  showToast(`Created client quote ${qt.quoteNumber} (Not an Invoice)`);
}

function convertQuoteToInvoice(quoteId) {
  const qt = (store.state.quotes || []).find((q) => q.id === quoteId);
  if (!qt) return;

  let clientId = qt.clientId;
  let newClient = null;
  if (!clientId || !store.state.clients.some((c) => c.id === clientId)) {
    // Check if client already exists by company/contactId
    const existing = store.state.clients.find(
      (c) => (qt.contactId && c.contactId === qt.contactId) || (qt.recipientCompany && c.company.toLowerCase() === qt.recipientCompany.toLowerCase())
    );
    if (existing) {
      clientId = existing.id;
    } else {
      clientId = `cl_${Date.now()}`;
      newClient = {
        id: clientId,
        contactId: qt.contactId || undefined,
        name: qt.recipientName || qt.recipientCompany || 'Client',
        company: qt.recipientCompany || qt.recipientName || 'Client',
        email: qt.recipientEmail || '',
        phone: qt.recipientPhone || '',
        industry: 'General',
        since: todayIso(),
        notes: `Converted from quote ${qt.quoteNumber}`,
      };
    }
  }

  const invId = `inv_${Date.now()}`;
  const invNumber = nextInvoiceNumber();
  const inv = {
    id: invId,
    invoiceNumber: invNumber,
    clientId,
    isRetainerInvoice: (qt.items || []).every((i) => i.billingCycle === 'monthly') && (qt.items || []).length > 0,
    issueDate: todayIso(),
    dueDate: addDaysIso(7),
    status: 'Draft',
    items: (qt.items || []).map((it, idx) => ({
      id: `it_${Date.now()}_${idx}`,
      description: `${it.description}${it.billingCycle === 'monthly' ? ' (Monthly Retainer)' : ''}`,
      quantity: Number(it.quantity) || 1,
      unitPriceZar: Number(it.unitPriceZar) || 0,
    })),
    notes: `Converted from Quotation ${qt.quoteNumber}. Please use invoice number as EFT payment reference.`,
  };

  store.update((s) => ({
    ...s,
    clients: newClient ? [...s.clients, newClient] : s.clients,
    invoices: [...s.invoices, inv],
    quotes: (s.quotes || []).map((q) =>
      q.id === quoteId ? { ...q, clientId, status: 'Accepted', convertedInvoiceId: invId } : q
    ),
  }));
  store.setUi({ financeTab: 'maker', selectedInvoiceId: invId });
  showToast(`Quote ${qt.quoteNumber} converted → Invoice ${invNumber}!`);
}

/* ============================================================================
 * EVENT BINDINGS
 * ========================================================================== */

export function bindFinance(root) {
  root.querySelectorAll('[data-fin-tab]').forEach((btn) => {
    btn.addEventListener('click', () => store.setUi({ financeTab: btn.getAttribute('data-fin-tab') }));
  });
  root.querySelector('#fin-go-clients')?.addEventListener('click', () => store.navigate('clients'));
  root.querySelector('#fin-create-inv')?.addEventListener('click', () => createBlankInvoice());
  root.querySelector('#fin-create-quote')?.addEventListener('click', () => createBlankQuote());

  // Invoices Ledger Actions
  root.querySelectorAll('[data-row-inv-status]').forEach((sel) => {
    sel.addEventListener('change', () => {
      const id = sel.getAttribute('data-row-inv-status');
      const status = sel.value;
      store.update((s) => ({
        ...s,
        invoices: s.invoices.map((i) => (i.id === id ? { ...i, status, paidDate: status === 'Paid' ? todayIso() : i.paidDate } : i)),
      }));
      showToast(`Invoice status updated to ${status}`);
    });
  });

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
    btn.addEventListener('click', () => store.setUi({ financeTab: 'maker', selectedInvoiceId: btn.getAttribute('data-edit-inv') }));
  });

  const deleteInvoiceById = (id, returnToList = false) => {
    if (!id) return;
    if (store.ui.selectedInvoiceId === id) store.ui.selectedInvoiceId = null;
    if (returnToList) store.ui.financeTab = 'invoices';
    store.update(
      (s) => ({
        ...s,
        invoices: (s.invoices || []).filter((i) => i.id !== id),
        quotes: (s.quotes || []).map((q) => (q.convertedInvoiceId === id ? { ...q, convertedInvoiceId: null } : q)),
      }),
      { immediate: true }
    );
    showToast('Invoice deleted & synced to Supabase');
  };

  const deleteQuoteById = (id, returnToList = false) => {
    if (!id) return;
    if (store.ui.selectedQuoteId === id) store.ui.selectedQuoteId = null;
    if (returnToList) store.ui.financeTab = 'quotes';
    store.update(
      (s) => ({
        ...s,
        quotes: (s.quotes || []).filter((q) => q.id !== id),
      }),
      { immediate: true }
    );
    showToast('Quote deleted & synced to Supabase');
  };

  root.querySelectorAll('[data-del-inv-row]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      deleteInvoiceById(btn.getAttribute('data-del-inv-row'), false);
    });
  });

  // Quotes Ledger Actions
  root.querySelectorAll('[data-row-quote-status]').forEach((sel) => {
    sel.addEventListener('change', () => {
      const id = sel.getAttribute('data-row-quote-status');
      const status = sel.value;
      const nowIso = new Date().toISOString();
      store.update((s) => {
        const target = (s.quotes || []).find((q) => q.id === id);
        const linkedContactId = target?.contactId || (target?.clientId ? s.clients.find((cl) => cl.id === target.clientId)?.contactId : null);
        return {
          ...s,
          quotes: (s.quotes || []).map((q) => (q.id === id ? { ...q, status } : q)),
          contacts: status === 'Sent' && linkedContactId
            ? s.contacts.map((c) => (c.id === linkedContactId && !c.offerAt ? { ...c, offerAt: nowIso } : c))
            : s.contacts,
        };
      });
      showToast(status === 'Sent' ? 'Quote marked Sent (Dial 1 SLA stamped)' : `Quote marked ${status}`);
    });
  });

  root.querySelectorAll('[data-edit-quote]').forEach((btn) => {
    btn.addEventListener('click', () => store.setUi({ financeTab: 'quote-maker', selectedQuoteId: btn.getAttribute('data-edit-quote') }));
  });
  root.querySelectorAll('[data-convert-quote]').forEach((btn) => {
    btn.addEventListener('click', () => convertQuoteToInvoice(btn.getAttribute('data-convert-quote')));
  });
  root.querySelectorAll('[data-del-quote-row]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      deleteQuoteById(btn.getAttribute('data-del-quote-row'), false);
    });
  });

  // Retainers Actions
  root.querySelectorAll('[data-gen-ret-inv]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pid = btn.getAttribute('data-gen-ret-inv');
      const p = store.state.projects.find((x) => x.id === pid);
      if (!p) return;
      const monthLabel = new Date().toLocaleDateString('en-ZA', { month: 'short', year: 'numeric' });
      store.update((s) => ({
        ...s,
        projects: s.projects.map((x) => (x.id === pid ? { ...x, lastInvoicedMonth: todayIso().slice(0, 7) } : x)),
      }));
      createBlankInvoice({
        clientId: p.clientId,
        projectId: p.id,
        isRetainerInvoice: true,
        items: [{ id: `it_${Date.now()}`, description: `Monthly Retainer (${monthLabel}) — ${p.name}`, quantity: 1, unitPriceZar: p.monthlyFeeZar || 0 }],
      });
    });
  });

  root.querySelectorAll('[data-toggle-ret]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pid = btn.getAttribute('data-toggle-ret');
      store.update((s) => ({
        ...s,
        projects: s.projects.map((p) => (p.id === pid ? { ...p, retainerStatus: (p.retainerStatus || 'Active') === 'Active' ? 'Paused' : 'Active' } : p)),
      }));
    });
  });

  // Invoice Maker Bindings — match exact displayed invoice (never stale selectedInvoiceId!)
  const allInvoices = store.state.invoices || [];
  const invId = store.ui.selectedInvoiceId && allInvoices.some((i) => i.id === store.ui.selectedInvoiceId)
    ? store.ui.selectedInvoiceId
    : allInvoices[allInvoices.length - 1]?.id;
  if (invId && root.querySelector('#inv-num')) {
    const activeInv = allInvoices.find((i) => i.id === invId);
    const patchInv = (fn) => {
      store.update((s) => ({ ...s, invoices: s.invoices.map((i) => (i.id === invId ? fn(i) : i)) }));
    };

    root.querySelector('#inv-switcher')?.addEventListener('change', (e) => store.setUi({ selectedInvoiceId: e.target.value }));
    root.querySelector('#inv-num')?.addEventListener('change', (e) => patchInv((i) => ({ ...i, invoiceNumber: e.target.value })));
    root.querySelector('#inv-status')?.addEventListener('change', (e) => patchInv((i) => ({ ...i, status: e.target.value, paidDate: e.target.value === 'Paid' ? todayIso() : i.paidDate })));
    root.querySelector('#inv-client')?.addEventListener('change', (e) => patchInv((i) => ({ ...i, clientId: e.target.value })));
    root.querySelector('#inv-issue')?.addEventListener('change', (e) => patchInv((i) => ({ ...i, issueDate: e.target.value })));
    root.querySelector('#inv-due')?.addEventListener('change', (e) => patchInv((i) => ({ ...i, dueDate: e.target.value })));
    root.querySelector('#inv-notes')?.addEventListener('change', (e) => patchInv((i) => ({ ...i, notes: e.target.value })));
    root.querySelector('#inv-add-item')?.addEventListener('click', () => {
      patchInv((i) => ({ ...i, items: [...(i.items || []), { id: `it_${Date.now()}`, description: 'Line Item', quantity: 1, unitPriceZar: 0 }] }));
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
    root.querySelector('#inv-delete')?.addEventListener('click', (e) => {
      const targetId = e.currentTarget.getAttribute('data-inv-id') || invId;
      deleteInvoiceById(targetId, true);
    });
    root.querySelector('#inv-print-pdf')?.addEventListener('click', () => printCleanPdf(activeInv?.invoiceNumber || 'Invoice'));
  }

  // Quote Maker Bindings — match exact displayed quote (never stale selectedQuoteId!)
  const quotes = store.state.quotes || [];
  const qtId = store.ui.selectedQuoteId && quotes.some((q) => q.id === store.ui.selectedQuoteId)
    ? store.ui.selectedQuoteId
    : quotes[quotes.length - 1]?.id;
  if (qtId && root.querySelector('#qt-num')) {
    const activeQt = quotes.find((q) => q.id === qtId);
    const patchQt = (fn) => {
      store.update((s) => ({
        ...s,
        quotes: (s.quotes || []).map((q) => (q.id === qtId ? fn(q) : q)),
      }));
    };

    root.querySelector('#qt-switcher')?.addEventListener('change', (e) => store.setUi({ selectedQuoteId: e.target.value }));
    root.querySelector('#qt-num')?.addEventListener('change', (e) => patchQt((q) => ({ ...q, quoteNumber: e.target.value })));
    root.querySelector('#qt-status')?.addEventListener('change', (e) => {
      const status = e.target.value;
      const nowIso = new Date().toISOString();
      store.update((s) => {
        const target = (s.quotes || []).find((q) => q.id === qtId);
        const linkedContactId = target?.contactId || (target?.clientId ? s.clients.find((cl) => cl.id === target.clientId)?.contactId : null);
        return {
          ...s,
          quotes: (s.quotes || []).map((q) => (q.id === qtId ? { ...q, status } : q)),
          contacts: status === 'Sent' && linkedContactId
            ? s.contacts.map((c) => (c.id === linkedContactId && !c.offerAt ? { ...c, offerAt: nowIso } : c))
            : s.contacts,
        };
      });
      if (status === 'Sent') showToast('Quote marked Sent — Dial 1 SLA stamped');
    });
    root.querySelector('#qt-recipient-link')?.addEventListener('change', (e) => {
      const val = e.target.value;
      if (val.startsWith('contact:')) {
        const cid = val.slice('contact:'.length);
        const c = store.state.contacts.find((x) => x.id === cid);
        if (c) {
          patchQt((q) => ({
            ...q,
            contactId: c.id,
            clientId: null,
            recipientCompany: c.company || '',
            recipientName: c.name || '',
            recipientEmail: c.email || '',
            recipientPhone: c.phone || '',
          }));
        }
      } else if (val.startsWith('client:')) {
        const clid = val.slice('client:'.length);
        const cl = store.state.clients.find((x) => x.id === clid);
        if (cl) {
          patchQt((q) => ({
            ...q,
            clientId: cl.id,
            contactId: cl.contactId || null,
            recipientCompany: cl.company || '',
            recipientName: cl.name || '',
            recipientEmail: cl.email || '',
            recipientPhone: cl.phone || '',
          }));
        }
      } else {
        patchQt((q) => ({ ...q, contactId: null, clientId: null }));
      }
    });

    root.querySelector('#qt-rec-company')?.addEventListener('change', (e) => patchQt((q) => ({ ...q, recipientCompany: e.target.value })));
    root.querySelector('#qt-rec-name')?.addEventListener('change', (e) => patchQt((q) => ({ ...q, recipientName: e.target.value })));
    root.querySelector('#qt-rec-email')?.addEventListener('change', (e) => patchQt((q) => ({ ...q, recipientEmail: e.target.value })));
    root.querySelector('#qt-rec-phone')?.addEventListener('change', (e) => patchQt((q) => ({ ...q, recipientPhone: e.target.value })));
    root.querySelector('#qt-title')?.addEventListener('change', (e) => patchQt((q) => ({ ...q, title: e.target.value })));
    root.querySelector('#qt-issue')?.addEventListener('change', (e) => patchQt((q) => ({ ...q, issueDate: e.target.value })));
    root.querySelector('#qt-valid')?.addEventListener('change', (e) => patchQt((q) => ({ ...q, validUntil: e.target.value })));
    root.querySelector('#qt-terms')?.addEventListener('change', (e) => patchQt((q) => ({ ...q, terms: e.target.value })));
    root.querySelector('#qt-notes')?.addEventListener('change', (e) => patchQt((q) => ({ ...q, notes: e.target.value })));

    const OFFER_TEMPLATES = {
      fms_pilot: {
        title: '1. FMS (Fleet Control) — 30-Day Paid Pilot (5–10 Vehicles)',
        items: [
          { description: 'FMS 30-Day Pilot (5–10 Vehicles · Credited in Full Toward Full Build)', billingCycle: 'once_off', quantity: 1, unitPriceZar: 5000 },
          { description: 'Post-Pilot Monthly Support & Hosting (Up to 25 Vehicles · Edit: R3,000 for 26–100 / R6,000+ for 100+)', billingCycle: 'monthly', quantity: 1, unitPriceZar: 1500 },
        ],
        terms: 'This document is a pricing quotation and NOT a tax invoice (Non-VAT registered vendor — under R1M threshold).\nPilot fee (R5,000) is credited in full toward the full FMS build if you proceed.\nFull build is staged 50% deposit / 25% mid-build / 25% handover.',
        notes: 'Includes Vehicle & Driver Register, Document & Disc Expiry Alerts, Maintenance Log, Handovers, Driver Payments/Arrears, Fines Log & Manager Dashboard. Optional driver-portal QR stickers available.',
      },
      dms_sprint: {
        title: '2. DMS (Dealership Management System) — 1-Week Paid Discovery Sprint',
        items: [
          { description: 'DMS 1-Week Discovery Sprint (Workflow Map, Clickable Prototype & Fixed Build Quote · Credited to Build)', billingCycle: 'once_off', quantity: 1, unitPriceZar: 3500 },
          { description: 'Optional Full DMS / Export Showroom Estimate (Edit After Scoping — From R17,000+ Staged 50/25/25)', billingCycle: 'once_off', quantity: 1, unitPriceZar: 0 },
        ],
        terms: 'This document is a pricing quotation and NOT a tax invoice (Non-VAT registered vendor).\nDiscovery Sprint fee (R3,500) is 100% upfront and credited in full toward the build if you proceed.\nFull build milestones are staged 50% / 25% / 25% with optional monthly Growth & Marketing Upsell Pack.',
        notes: 'Built for independent car, motorbike & commercial truck dealers/exporters. Fixes scattered WhatsApp/AutoTrader/website enquiries with exact listing source tagging and windshield QR spec stickers.',
      },
      tombstone_essential: {
        title: '3. Tombstones Website — Essential Mobile Catalogue & WhatsApp Quotes',
        items: [
          { description: 'Admin, Domain & Google Maps Setup Fee', billingCycle: 'once_off', quantity: 1, unitPriceZar: 1500 },
          { description: 'Essential Tombstones Website (Mobile Catalogue: Single/Double/Custom Granite, WhatsApp Quote CTAs & Local SEO Basics)', billingCycle: 'once_off', quantity: 1, unitPriceZar: 6000 },
        ],
        terms: 'This document is a pricing quotation and NOT a tax invoice (Non-VAT registered vendor).\nValid for 14 days. Staged payment: 50% deposit / 25% mid-build / 25% handover.\nTimeline: 1–2 weeks from kickoff.',
        notes: 'Designed for families browsing and sharing headstones on WhatsApp. Includes Google Maps tune-up and tap-to-WhatsApp quote buttons.',
      },
      tombstone_growth: {
        title: '3. Tombstones Website — Growth Catalogue + Memorial QR Tributes & Leads Dashboard',
        items: [
          { description: 'Admin, Analytics & Onboarding Fee (PostHog + Search Console + GBP)', billingCycle: 'once_off', quantity: 1, unitPriceZar: 2000 },
          { description: 'Growth Tombstones Website (Filterable Granite Catalogue, WhatsApp Quote Flow, Admin Dashboard)', billingCycle: 'once_off', quantity: 1, unitPriceZar: 8000 },
          { description: 'Memorial Plaque QR Code Setup (Digital Family Tribute / Stone Spec QR Pages)', billingCycle: 'once_off', quantity: 1, unitPriceZar: 2500 },
        ],
        terms: 'This document is a pricing quotation and NOT a tax invoice (Non-VAT registered vendor).\nValid for 14 days. Staged payment: 50% deposit / 25% mid-build / 25% handover.\nTimeline: 2–3 weeks from kickoff.',
        notes: 'All agreed "and beyond" deliverables are written into scope upfront. Pair with #4 Launch QR + Flyer Pack (R2,200) or monthly Growth Upsell Pack at handover.',
      },
      upsell_launch_pack: {
        title: '4. Upsell Add-On — Launch Marketing Pack (QR Codes + Showroom Flyer + Social Plan)',
        items: [
          { description: 'Print-Ready Showroom / Funeral Parlour Flyer Design (PDF + WhatsApp Status Size)', billingCycle: 'once_off', quantity: 1, unitPriceZar: 900 },
          { description: 'Custom Scannable QR Code Pack (Plaques, Windshields, Fleet Vehicles or Counter Stand — Tracked Links)', billingCycle: 'once_off', quantity: 1, unitPriceZar: 700 },
          { description: '30-Day Social Media Strategy & Post Decisions (Facebook / TikTok / WhatsApp Status)', billingCycle: 'once_off', quantity: 1, unitPriceZar: 600 },
        ],
        terms: 'This document is a pricing quotation and NOT a tax invoice (Non-VAT registered vendor).\nOnce-off launch pack payable 100% upfront (printing costs quoted separately if required).',
        notes: 'Turns your new website or system into real-world showroom, funeral-parlour, windshield, or fleet enquiries from day one.',
      },
      upsell_care: {
        title: '4. Growth & Marketing Upsell Pack — Starter Care (Monthly)',
        items: [
          { description: 'Starter Monthly Retainer (SEO Basics, Search Console, Analytics, QR Link Hosting, 1-Page Report & 1 Fix/mo)', billingCycle: 'monthly', quantity: 1, unitPriceZar: 1500 },
        ],
        terms: 'This document is a pricing quotation and NOT a tax invoice (Non-VAT registered vendor).\nMonthly retainer billed in advance via EFT on the 1st. No lock-in — 30 days notice.',
        notes: 'Includes a clear 1-page monthly report: what was done, enquiries/QR scans tracked, and next month priority.',
      },
      upsell_growth: {
        title: '4. Growth & Marketing Upsell Pack — Growth (SEO + Analytics + Flyers + QR + Social)',
        items: [
          { description: 'Growth Monthly Retainer (Local SEO + GBP Management, Conversion Tracking, QR Campaign Updates, Monthly Promo Flyer & 2 Social Content Decisions)', billingCycle: 'monthly', quantity: 1, unitPriceZar: 4000 },
        ],
        terms: 'This document is a pricing quotation and NOT a tax invoice (Non-VAT registered vendor).\nMonthly retainer billed in advance via EFT on the 1st. 30 days notice.\nTrade any setup discount strictly for a 3-month term or recorded video testimonial.',
        notes: 'Recommended Day-0 handover upsell for FMS, DMS & Tombstones clients. Includes monthly 1-page report.',
      },
      upsell_authority: {
        title: '4. Growth & Marketing Upsell Pack — Authority / Exporter Lead-Gen (Monthly)',
        items: [
          { description: 'Authority Monthly Retainer (Regional/Export SEO, Full Tracking, Link/Listing Fixes, Monthly Flyer/QR Refresh, Social Strategy Call & Conversion Tests)', billingCycle: 'monthly', quantity: 1, unitPriceZar: 6500 },
        ],
        terms: 'This document is a pricing quotation and NOT a tax invoice (Non-VAT registered vendor).\nMonthly retainer billed in advance via EFT on the 1st (editable up to R8,500/mo for multi-country export/performance campaigns). Optional R350/qualified lead performance bonus agreed separately.',
        notes: 'Built for high-ticket DMS dealers, cross-border commercial truck exporters (e.g. UK→Zim/SADC), and large fleet operators.',
      },
    };

    root.querySelectorAll('[data-qt-offer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-qt-offer');
        const tpl = OFFER_TEMPLATES[key];
        if (!tpl) return;
        const ts = Date.now();
        patchQt((q) => ({
          ...q,
          title: tpl.title,
          items: tpl.items.map((it, idx) => ({ id: `qit_${ts}_${idx}`, ...it })),
          terms: tpl.terms,
          notes: tpl.notes,
        }));
        showToast(`Loaded "${tpl.title}" template — adjust any ZAR amount as needed!`);
      });
    });

    const PRESETS = {
      admin: { description: 'Admin & Client Onboarding Fee', billingCycle: 'once_off', quantity: 1, unitPriceZar: 0 },
      setup: { description: 'Software & Systems Setup Fee', billingCycle: 'once_off', quantity: 1, unitPriceZar: 0 },
      project: { description: 'Project Build Fee (Staged Delivery)', billingCycle: 'once_off', quantity: 1, unitPriceZar: 0 },
      retainer: { description: 'Monthly Retainer & Support Fee', billingCycle: 'monthly', quantity: 1, unitPriceZar: 0 },
    };

    root.querySelectorAll('[data-qt-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-qt-preset');
        const p = PRESETS[key];
        if (!p) return;
        patchQt((q) => ({
          ...q,
          items: [...(q.items || []), { id: `qit_${Date.now()}`, ...p }],
        }));
      });
    });

    root.querySelector('#qt-add-item')?.addEventListener('click', () => {
      patchQt((q) => ({
        ...q,
        items: [...(q.items || []), { id: `qit_${Date.now()}`, description: 'Custom Service / Deliverable', billingCycle: 'once_off', quantity: 1, unitPriceZar: 0 }],
      }));
    });

    root.querySelectorAll('[data-qitem-desc]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const idx = Number(inp.getAttribute('data-qitem-desc'));
        patchQt((q) => ({ ...q, items: q.items.map((it, k) => (k === idx ? { ...it, description: inp.value } : it)) }));
      });
    });
    root.querySelectorAll('[data-qitem-cycle]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const idx = Number(sel.getAttribute('data-qitem-cycle'));
        patchQt((q) => ({ ...q, items: q.items.map((it, k) => (k === idx ? { ...it, billingCycle: sel.value } : it)) }));
      });
    });
    root.querySelectorAll('[data-qitem-qty]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const idx = Number(inp.getAttribute('data-qitem-qty'));
        patchQt((q) => ({ ...q, items: q.items.map((it, k) => (k === idx ? { ...it, quantity: Number(inp.value) || 1 } : it)) }));
      });
    });
    root.querySelectorAll('[data-qitem-price]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const idx = Number(inp.getAttribute('data-qitem-price'));
        patchQt((q) => ({ ...q, items: q.items.map((it, k) => (k === idx ? { ...it, unitPriceZar: Number(inp.value) || 0 } : it)) }));
      });
    });
    root.querySelectorAll('[data-del-qitem]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-del-qitem'));
        patchQt((q) => ({ ...q, items: q.items.filter((_, k) => k !== idx) }));
      });
    });

    root.querySelector('#qt-delete')?.addEventListener('click', (e) => {
      const targetId = e.currentTarget.getAttribute('data-qt-id') || qtId;
      deleteQuoteById(targetId, true);
    });
    root.querySelector('#qt-print-pdf')?.addEventListener('click', () => printCleanPdf(activeQt?.quoteNumber || 'Quotation'));
  }
}
