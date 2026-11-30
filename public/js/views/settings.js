// Settings, Greenway Solutions Brand & SA EFT Details, JSON Backup/Restore & Phase 2 Integrations Hub

import { esc, todayIso } from '../data.js';
import { icon } from '../icons.js';
import { store, showToast, copyText } from '../store.js';

export function renderSettings() {
  const { company, integrations, theme, contacts, projects, invoices } = store.state;
  const origin = window.location.origin.startsWith('http') ? window.location.origin : 'https://your-greenway-bos-domain.co.za';
  const totalRecords = (contacts?.length || 0) + (projects?.length || 0) + (invoices?.length || 0);

  return `
    <div class="flex items-center justify-between flex-wrap gap-3 mb-4">
      <div>
        <h2 style="margin:0;font-size:21px;font-weight:750;letter-spacing:-0.025em">Brand, Banking & Phase 2 Integrations</h2>
        <p class="text-muted text-sm" style="margin:3px 0 0">Customize Greenway Solutions invoice details, back up local data, and configure live Phase 2 API webhooks.</p>
      </div>
      <div class="flex gap-2">
        <button class="btn" id="set-toggle-theme">${theme === 'dark' ? icon('sun') : icon('moon')} Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode</button>
      </div>
    </div>

    <!-- Top KPI Metric Score Cards -->
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label"><span>Stored BOS Records</span><span class="badge badge-brand">Synced</span></div>
        <div class="kpi-value">${totalRecords}</div>
        <div class="kpi-meta">${contacts.length} contacts · ${projects.length} projects · ${invoices.length} invoices</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Listener Architecture</span><span class="badge badge-brand">Safe</span></div>
        <div class="kpi-value">Read-Only</div>
        <div class="kpi-meta">WhatsApp + Hostking IMAP · Zero auto-send</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Billing & Tax Mode</span><span class="badge">South Africa</span></div>
        <div class="kpi-value">ZAR · 0%</div>
        <div class="kpi-meta">Non-VAT Vendor (&lt; R1,000,000 threshold)</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Phase 2 APIs</span><span class="badge badge-sky">Vercel Ready</span></div>
        <div class="kpi-value">5 Routes</div>
        <div class="kpi-meta">WhatsApp, Hostking, Vision AI, Calendar, Health</div>
      </div>
    </div>

    <div class="grid-2 mb-4">
      <!-- Company & SA EFT Banking Details -->
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Greenway Solutions Brand & EFT Banking</h3>
            <p class="card-subtitle">Automatically populates your ZAR Non-VAT PDF invoices & Client Status Portals</p>
          </div>
        </div>
        <form id="set-company-form" class="form-grid">
          <div class="field"><label>Company Name</label><input class="input" name="name" value="${esc(company.name)}" /></div>
          <div class="field"><label>Tagline</label><input class="input" name="tagline" value="${esc(company.tagline)}" /></div>
          <div class="field"><label>Business Email (Hostking)</label><input class="input" name="email" value="${esc(company.email)}" /></div>
          <div class="field"><label>WhatsApp Business Phone</label><input class="input mono" name="phone" value="${esc(company.phone)}" /></div>
          <div class="field span-2"><label>Business Address</label><input class="input" name="address" value="${esc(company.address)}" /></div>
          <div class="field"><label>SA Bank Name</label><input class="input" name="bankName" value="${esc(company.bankName)}" /></div>
          <div class="field"><label>Account Holder</label><input class="input" name="accountHolder" value="${esc(company.accountHolder)}" /></div>
          <div class="field"><label>Account Number</label><input class="input mono" name="accountNumber" value="${esc(company.accountNumber)}" /></div>
          <div class="field"><label>Branch Code</label><input class="input mono" name="branchCode" value="${esc(company.branchCode)}" /></div>
          <div class="field"><label>Invoice Prefix</label><input class="input mono" name="invoicePrefix" value="${esc(company.invoicePrefix)}" /></div>
          <div class="field"><label>Account Type</label><input class="input" name="accountType" value="${esc(company.accountType)}" /></div>
          <div class="field span-2"><label>Non-VAT Footer Notice</label><input class="input" name="taxNotice" value="${esc(company.taxNotice)}" /></div>
        </form>
        <div class="flex justify-end mt-3">
          <button class="btn btn-primary" id="set-save-company">${icon('check')} Save Brand & EFT Details</button>
        </div>
      </div>

      <!-- Phase 2 Live API Readiness Hub -->
      <div class="flex-col gap-4">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Phase 2 Integration Endpoints (Pre-Wired)</h3>
              <p class="card-subtitle">Drop in your live keys when moving from Phase 1 local prototype to live production</p>
            </div>
            <span class="badge badge-brand">Read-Only Ready</span>
          </div>

          <div class="flex-col gap-3">
            <div style="padding:12px;border-radius:10px;background:var(--surface-elevated);border:1px solid var(--border)">
              <div class="flex items-center justify-between">
                <strong class="text-sm">1. Meta WhatsApp Business Cloud API (Read-Only Listener)</strong>
                <span class="badge badge-amber">Phase 2 Stub Ready</span>
              </div>
              <div class="text-xs text-muted mt-2">Webhook Callback URL:</div>
              <div class="flex gap-2 mt-2">
                <input class="input mono text-xs" readonly value="${esc(origin)}/api/webhooks/whatsapp" />
                <button class="btn btn-xs" data-copy-val="${esc(origin)}/api/webhooks/whatsapp">Copy</button>
              </div>
              <div class="text-xs text-muted mt-2">Verify Token: <code class="mono">${esc(integrations.whatsappVerifyToken)}</code></div>
            </div>

            <div style="padding:12px;border-radius:10px;background:var(--surface-elevated);border:1px solid var(--border)">
              <div class="flex items-center justify-between">
                <strong class="text-sm">2. Hostking Email (IMAP Read-Only Listener)</strong>
                <span class="badge badge-amber">Phase 2 Stub Ready</span>
              </div>
              <div class="text-xs text-muted mt-2">Endpoint: <code class="mono">/api/sync/email</code> · Host: <code class="mono">${esc(integrations.hostkingImapHost)}:${esc(integrations.hostkingImapPort)}</code></div>
            </div>

            <div style="padding:12px;border-radius:10px;background:var(--surface-elevated);border:1px solid var(--border)">
              <div class="flex items-center justify-between">
                <strong class="text-sm">3. Vision AI Lead Sorter (100-Screenshot OCR)</strong>
                <span class="badge badge-sky">Gemini / OpenAI Slot</span>
              </div>
              <div class="text-xs text-muted mt-2">Endpoint: <code class="mono">POST /api/agent/sort-leads</code> · Env: <code class="mono">GEMINI_API_KEY</code></div>
            </div>

            <div style="padding:12px;border-radius:10px;background:var(--surface-elevated);border:1px solid var(--border)">
              <div class="flex items-center justify-between">
                <strong class="text-sm">4. Google Calendar Two-Way Sync</strong>
                <span class="badge badge-sky">OAuth Ready</span>
              </div>
              <div class="text-xs text-muted mt-2">Endpoint: <code class="mono">/api/calendar/sync</code></div>
            </div>
          </div>
        </div>

        <!-- Local Data Backup / Restore / Reset -->
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Local Data Backup & Demo Reset</h3>
              <p class="card-subtitle">All edits auto-save locally. Export a JSON snapshot anytime.</p>
            </div>
          </div>
          <div class="flex flex-wrap gap-2">
            <button class="btn btn-sm" id="set-export-json">${icon('download')} Export Full BOS Backup (.json)</button>
            <button class="btn btn-sm" id="set-import-btn">${icon('upload')} Import Backup</button>
            <input type="file" id="set-import-file" accept=".json" style="display:none" />
            <button class="btn btn-sm btn-danger" id="set-reset-demo">Reset Demo Data</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

export function bindSettings(root) {
  root.querySelector('#set-toggle-theme')?.addEventListener('click', () => {
    store.update((s) => ({ ...s, theme: s.theme === 'dark' ? 'light' : 'dark' }));
  });

  root.querySelector('#set-save-company')?.addEventListener('click', () => {
    const fd = new FormData(root.querySelector('#set-company-form'));
    const nextCompany = { ...store.state.company };
    for (const [k, v] of fd.entries()) nextCompany[k] = String(v).trim();
    store.update((s) => ({ ...s, company: nextCompany }));
    showToast('Saved Greenway Solutions brand & EFT banking details');
  });

  root.querySelectorAll('[data-copy-val]').forEach((btn) => {
    btn.addEventListener('click', () => copyText(btn.getAttribute('data-copy-val'), 'Copied webhook URL'));
  });

  root.querySelector('#set-export-json')?.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(store.state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `greenway-bos-backup-${todayIso()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported Greenway BOS backup JSON');
  });

  const fileInput = root.querySelector('#set-import-file');
  root.querySelector('#set-import-btn')?.addEventListener('click', () => fileInput?.click());
  fileInput?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!Array.isArray(parsed.contacts)) throw new Error('Invalid BOS backup file');
        store.update(parsed);
        showToast('Imported BOS backup successfully!');
      } catch (err) {
        showToast(`Import failed: ${err.message}`);
      }
    };
    reader.readAsText(file);
  });

  root.querySelector('#set-reset-demo')?.addEventListener('click', () => {
    store.resetDemo();
    showToast('Restored clean Greenway Solutions demo workspace');
  });
}
