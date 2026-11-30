// Production Settings — Supabase Database Connection, Greenway Brand & SA EFT Banking, JSON Backup/Restore

import { esc, todayIso, formatTimeShort } from '../data.js';
import { testSupabaseConnection, loadWorkspaceFromSupabase, saveWorkspaceToSupabase } from '../supabaseClient.js';
import { icon } from '../icons.js';
import { store, showToast } from '../store.js';

export function renderSettings() {
  const { company, supabase, theme, contacts, projects, invoices } = store.state;
  const totalRecords = (contacts?.length || 0) + (projects?.length || 0) + (invoices?.length || 0);
  const sbConnected = Boolean(supabase?.url && supabase?.anonKey && supabase?.connected);

  return `
    <div class="flex items-center justify-between flex-wrap gap-3 mb-4">
      <div>
        <h2 style="margin:0;font-size:21px;font-weight:750;letter-spacing:-0.025em">Supabase Database, Brand & Banking</h2>
        <p class="text-muted text-sm" style="margin:3px 0 0">Connect your live Supabase PostgreSQL database, customize Greenway Solutions SA EFT details & back up data.</p>
      </div>
      <button class="btn" id="set-toggle-theme">${theme === 'dark' ? icon('sun') : icon('moon')} Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode</button>
    </div>

    <!-- Top KPI Metric Score Cards -->
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label"><span>Database Status</span><span class="badge ${sbConnected ? 'badge-brand' : 'badge-amber'}">${sbConnected ? 'Supabase Live' : 'Local Only'}</span></div>
        <div class="kpi-value" style="font-size:20px">${sbConnected ? 'Connected' : 'Ready'}</div>
        <div class="kpi-meta">${supabase?.lastSyncedAt ? `Last synced ${formatTimeShort(supabase.lastSyncedAt)}` : 'Paste Supabase URL & Anon Key below'}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Stored Records</span><span class="badge">Production</span></div>
        <div class="kpi-value">${totalRecords}</div>
        <div class="kpi-meta">${contacts.length} leads · ${projects.length} projects · ${invoices.length} invoices</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Outreach Mode</span><span class="badge badge-brand">Zero APIs</span></div>
        <div class="kpi-value" style="font-size:20px">Manual + 4d</div>
        <div class="kpi-meta">Manual reply log + 4-day Unsent follow-ups</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Billing & Tax Mode</span><span class="badge">South Africa</span></div>
        <div class="kpi-value" style="font-size:20px">ZAR · 0%</div>
        <div class="kpi-meta">Non-VAT Vendor (&lt; R1,000,000)</div>
      </div>
    </div>

    <div class="grid-2 mb-4">
      <!-- Supabase Live Database Connection -->
      <div class="flex-col gap-4">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Supabase Production Database</h3>
              <p class="card-subtitle">Run <code>supabase/schema.sql</code> in Supabase SQL Editor, then paste your Project URL & Anon Key.</p>
            </div>
            <span class="badge ${sbConnected ? 'badge-brand' : 'badge-sky'}">${sbConnected ? 'Synced' : 'PostgreSQL'}</span>
          </div>
          <form id="set-sb-form" class="form-grid">
            <div class="field span-2">
              <label>Supabase Project URL</label>
              <input class="input mono" name="url" value="${esc(supabase?.url || '')}" placeholder="https://your-project-id.supabase.co" />
            </div>
            <div class="field span-2">
              <label>Supabase Anon Public Key</label>
              <input class="input mono" type="password" name="anonKey" value="${esc(supabase?.anonKey || '')}" placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6..." />
            </div>
          </form>
          <div class="flex flex-wrap gap-2 mt-3">
            <button class="btn btn-primary btn-sm" id="sb-connect-btn">${icon('check')} Test & Save Connection</button>
            <button class="btn btn-sm" id="sb-pull-btn">${icon('download')} Pull From Supabase</button>
            <button class="btn btn-sm" id="sb-push-btn">${icon('upload')} Push To Supabase</button>
          </div>
          <div class="text-xs text-muted mt-3" style="padding:10px;border-radius:8px;background:var(--bg-subtle);border:1px solid var(--border)">
            <strong>Setup Steps:</strong><br />
            1. Open your Supabase dashboard → <strong>SQL Editor</strong> → New Query.<br />
            2. Paste <code>supabase/schema.sql</code> from your repo and click <strong>Run</strong>.<br />
            3. Go to <strong>Project Settings → API</strong>, copy Project URL &amp; anon key, paste above and click <strong>Test &amp; Save</strong>.
          </div>
        </div>

        <!-- OpenAI GPT Vision & 3-Reply Copilot Status -->
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">OpenAI GPT Vision &amp; 3-Reply Copilot</h3>
              <p class="card-subtitle">Powers 100-screenshot Lead Sorter OCR (<code>/api/agent/sort-leads</code>) &amp; 3 AI Replies (<code>/api/agent/generate-replies</code>).</p>
            </div>
            <span class="badge" id="openai-status-badge">Checking...</span>
          </div>
          <div class="text-xs text-secondary" style="padding:10px;border-radius:8px;background:var(--bg-subtle);border:1px solid var(--border);line-height:1.6">
            <strong>Secure Vercel Setup (key stays server-side, never in browser):</strong><br />
            1. Open <strong>Vercel → greenway-solutions.co.za → Settings → Environment Variables</strong>.<br />
            2. Add <code class="mono">OPENAI_API_KEY</code> = your OpenAI secret key (<code>sk-...</code>).<br />
            3. Optional: add <code class="mono">OPENAI_MODEL</code> = <code class="mono">gpt-4o-mini</code> (default, ultra-low cost) or <code class="mono">gpt-4o</code>.<br />
            4. Click <strong>Redeploy</strong> on Vercel.
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Backup, Restore & Clean Slate</h3>
              <p class="card-subtitle">Export or import a full JSON snapshot anytime.</p>
            </div>
          </div>
          <div class="flex flex-wrap gap-2">
            <button class="btn btn-sm" id="set-export-json">${icon('download')} Export Backup (.json)</button>
            <button class="btn btn-sm" id="set-import-btn">${icon('upload')} Import Backup</button>
            <input type="file" id="set-import-file" accept=".json" style="display:none" />
            <button class="btn btn-sm btn-danger" id="set-clear-all">Clear All Workspace Data</button>
          </div>
        </div>
      </div>

      <!-- Greenway Solutions Brand & SA EFT Banking Details -->
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Greenway Solutions Brand & SA EFT Banking</h3>
            <p class="card-subtitle">Auto-populates your ZAR Non-VAT PDF invoices & Client Status Portals</p>
          </div>
        </div>
        <form id="set-company-form" class="form-grid">
          <div class="field"><label>Company Name</label><input class="input" name="name" value="${esc(company.name)}" /></div>
          <div class="field"><label>Tagline</label><input class="input" name="tagline" value="${esc(company.tagline)}" /></div>
          <div class="field"><label>Business Email</label><input class="input" name="email" value="${esc(company.email)}" placeholder="founder@greenway-solutions.co.za" /></div>
          <div class="field"><label>Phone / WhatsApp</label><input class="input mono" name="phone" value="${esc(company.phone)}" placeholder="+27 82 000 0000" /></div>
          <div class="field span-2"><label>Business Address</label><input class="input" name="address" value="${esc(company.address)}" /></div>
          <div class="field"><label>SA Bank Name</label><input class="input" name="bankName" value="${esc(company.bankName)}" placeholder="e.g. FNB / Capitec Business / Standard Bank" /></div>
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
    </div>
  `;
}

export function bindSettings(root) {
  const badge = root.querySelector('#openai-status-badge');
  if (badge) {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => {
        if (d?.openaiConfigured) {
          badge.className = 'badge badge-brand';
          badge.textContent = `Connected (${d.openaiModel || 'gpt-4o-mini'})`;
        } else {
          badge.className = 'badge badge-amber';
          badge.textContent = 'Add OPENAI_API_KEY in Vercel';
        }
      })
      .catch(() => {
        badge.textContent = 'Offline / Local';
      });
  }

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

  root.querySelector('#sb-connect-btn')?.addEventListener('click', async () => {
    const fd = new FormData(root.querySelector('#set-sb-form'));
    const url = String(fd.get('url') || '').trim();
    const anonKey = String(fd.get('anonKey') || '').trim();
    const res = await testSupabaseConnection(url, anonKey);
    store.update((s) => ({
      ...s,
      supabase: { url, anonKey, connected: res.ok, lastSyncedAt: res.ok ? new Date().toISOString() : null },
    }));
    showToast(res.message);
  });

  root.querySelector('#sb-pull-btn')?.addEventListener('click', async () => {
    const sb = store.state.supabase;
    if (!sb?.url || !sb?.anonKey) {
      showToast('Enter and save your Supabase URL & Anon Key first');
      return;
    }
    const remote = await loadWorkspaceFromSupabase(sb.url, sb.anonKey);
    if (remote) {
      store.update((s) => ({ ...remote, supabase: { ...s.supabase, connected: true, lastSyncedAt: new Date().toISOString() } }));
      showToast('Pulled latest workspace from Supabase!');
    } else {
      showToast('No remote snapshot found yet — push your workspace first.');
    }
  });

  root.querySelector('#sb-push-btn')?.addEventListener('click', async () => {
    const sb = store.state.supabase;
    if (!sb?.url || !sb?.anonKey) {
      showToast('Enter and save your Supabase URL & Anon Key first');
      return;
    }
    const res = await saveWorkspaceToSupabase(sb.url, sb.anonKey, store.state);
    if (res.ok) {
      store.update((s) => ({ ...s, supabase: { ...s.supabase, connected: true, lastSyncedAt: new Date().toISOString() } }));
      showToast('Synced workspace to Supabase!');
    } else {
      showToast('Sync failed — verify URL, Anon Key & that schema.sql was executed.');
    }
  });

  root.querySelector('#set-export-json')?.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(store.state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `greenway-bos-backup-${todayIso()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported BOS JSON backup');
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
        showToast('Imported backup successfully!');
      } catch (err) {
        showToast(`Import failed: ${err.message}`);
      }
    };
    reader.readAsText(file);
  });

  root.querySelector('#set-clear-all')?.addEventListener('click', () => {
    store.clearWorkspace();
    showToast('Workspace cleared to a clean production slate');
  });
}
