// Production Settings — Supabase Database Connection (Full-Table Sync + Live Diagnostics), Brand, SA EFT Banking & Backups

import { esc, todayIso, formatTimeShort } from '../data.js';
import { testSupabaseConnection, loadWorkspaceFromSupabase, V6_MIGRATION_SQL } from '../supabaseClient.js';
import { icon } from '../icons.js';
import { store, copyText, showToast } from '../store.js';

export function renderSettings() {
  const { company, supabase, theme, contacts, projects, invoices, quotes = [] } = store.state;
  const { syncState, syncError, syncWarning, syncSummary } = store.ui;
  const totalRecords = (contacts?.length || 0) + (projects?.length || 0) + (invoices?.length || 0) + (quotes?.length || 0);
  const sbConnected = Boolean(supabase?.url && supabase?.anonKey && supabase?.connected && !syncError);
  const hasError = Boolean(syncError || supabase?.lastError);
  const errText = syncError || supabase?.lastError || '';
  const summaryText = syncSummary || supabase?.lastSyncSummary || '';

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
        <div class="kpi-label"><span>Database Status</span><span class="badge ${hasError ? 'badge-red' : sbConnected ? 'badge-brand' : 'badge-amber'}">${hasError ? 'Sync Error' : sbConnected ? 'Supabase Live' : 'Local Only'}</span></div>
        <div class="kpi-value" style="font-size:20px;color:${hasError ? 'var(--red)' : 'inherit'}">${hasError ? 'Action Needed' : sbConnected ? 'Connected' : 'Ready'}</div>
        <div class="kpi-meta">${hasError ? 'See error details below' : supabase?.lastSyncedAt ? `Last synced ${formatTimeShort(supabase.lastSyncedAt)}` : 'Paste Supabase URL & Client Key below'}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Stored Records</span><span class="badge">Production</span></div>
        <div class="kpi-value">${totalRecords}</div>
        <div class="kpi-meta">${contacts.length} leads · ${projects.length} projects · ${quotes.length} quotes · ${invoices.length} invoices</div>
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
              <p class="card-subtitle">Syncs both your workspace snapshot AND every table (<code>contacts</code>, <code>clients</code>, <code>projects</code>, <code>quotes</code>, <code>invoices</code>).</p>
            </div>
            <span class="badge ${hasError ? 'badge-red' : sbConnected ? 'badge-brand' : 'badge-sky'}">${syncState === 'syncing' ? 'Syncing...' : hasError ? 'Error' : sbConnected ? 'Synced' : 'PostgreSQL'}</span>
          </div>
          <form id="set-sb-form" class="form-grid">
            <div class="field span-2">
              <label>Supabase Project URL</label>
              <input class="input mono" name="url" value="${esc(supabase?.url || '')}" placeholder="https://lvzziohorsrmbicgsksq.supabase.co" />
            </div>
            <div class="field span-2">
              <label>Supabase Client Key (Publishable <code>sb_publishable_...</code> or Legacy <code>anon</code>)</label>
              <input class="input mono" type="password" name="anonKey" value="${esc(supabase?.anonKey || '')}" placeholder="sb_publishable_... or eyJhbGciOi..." />
            </div>
          </form>
          <div class="flex flex-wrap gap-2 mt-3">
            <button class="btn btn-primary btn-sm" id="sb-connect-btn">${icon('check')} Test, Save & Sync All Tables</button>
            <button class="btn btn-sm" id="sb-push-btn">${icon('upload')} Push All Data Now</button>
            <button class="btn btn-sm" id="sb-pull-btn">${icon('download')} Pull From Supabase</button>
            <button class="btn btn-sm" id="sb-copy-v6-sql">Copy V6 Execution SQL</button>
            <button class="btn btn-sm" id="sb-copy-v5-sql">Copy V5 Funnel SQL</button>
          </div>

          ${hasError ? `
            <div class="mt-3" style="padding:11px 12px;border-radius:8px;background:var(--red-soft);border:1px solid var(--red);color:var(--fg);font-size:12px;line-height:1.5">
              <strong style="color:var(--red)">Supabase Sync Error:</strong><br />
              <span class="mono" style="word-break:break-word">${esc(errText)}</span>
            </div>
          ` : summaryText ? `
            <div class="mt-3" style="padding:10px 12px;border-radius:8px;background:var(--brand-soft);border:1px solid var(--brand);color:var(--fg);font-size:12px;line-height:1.5">
              <strong style="color:var(--brand)">✓ Live Sync Verified:</strong> ${esc(summaryText)}
              ${supabase?.lastSyncedAt ? `<span class="text-muted"> (${formatTimeShort(supabase.lastSyncedAt)})</span>` : ''}
            </div>
          ` : ''}

          ${syncWarning ? `
            <div class="mt-2" style="padding:9px 12px;border-radius:8px;background:var(--amber-soft);border:1px solid var(--amber);color:var(--fg);font-size:12px;line-height:1.45">
              <strong style="color:var(--amber)">Note:</strong> ${esc(syncWarning)}
            </div>
          ` : ''}

          <div class="text-xs text-muted mt-3" style="padding:10px;border-radius:8px;background:var(--bg-subtle);border:1px solid var(--border);line-height:1.55">
            <strong>Auto-Sync Across Mobile, Tablet &amp; Desktop (Recommended):</strong><br />
            Add <code class="mono">SUPABASE_URL</code> and <code class="mono">SUPABASE_ANON_KEY</code> inside <strong>Vercel → Settings → Environment Variables</strong> and redeploy — every phone/tablet/laptop will automatically load your live Supabase database with zero login/pasting needed.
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
            <button class="btn btn-sm btn-danger" id="set-clear-logs">Clear Activity Logs</button>
            <button class="btn btn-sm btn-danger" id="set-clear-all">Clear All Workspace Data</button>
          </div>
        </div>
      </div>

      <!-- Greenway Solutions Brand & SA EFT Banking Details -->
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Greenway Solutions Brand & SA EFT Banking</h3>
            <p class="card-subtitle">Auto-populates your Client Quotes, ZAR Non-VAT PDF invoices & Client Status Portals</p>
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
          <div class="field"><label>Quote Prefix</label><input class="input mono" name="quotePrefix" value="${esc(company.quotePrefix || 'QT-2026-')}" /></div>
          <div class="field span-2"><label>Account Type</label><input class="input" name="accountType" value="${esc(company.accountType)}" /></div>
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
    const btn = root.querySelector('#sb-connect-btn');
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Testing & Syncing...';
    }
    const test = await testSupabaseConnection(url, anonKey);
    if (!test.ok) {
      store.state = {
        ...store.state,
        supabase: { url, anonKey, connected: false, lastError: test.message, lastSyncedAt: null, lastSyncSummary: '' },
      };
      store.ui.syncState = 'error';
      store.ui.syncError = test.message;
      store.persistLocalOnly();
      store.emit();
      showToast(test.message, true);
      return;
    }

    // Smart pull-first connect: loads remote database automatically on mobile/new devices,
    // and only pushes when this device has data and Supabase is empty.
    const sync = await store.connectAndSync(url, anonKey);
    if (sync.ok) {
      showToast(`Connected! ${sync.summary || 'Synced cleanly with Supabase'}`);
    } else {
      showToast(`Connected, but sync error: ${sync.error}`, true);
    }
  });

  root.querySelector('#sb-pull-btn')?.addEventListener('click', async () => {
    const fd = new FormData(root.querySelector('#set-sb-form'));
    const url = String(fd.get('url') || store.state.supabase?.url || '').trim();
    const anonKey = String(fd.get('anonKey') || store.state.supabase?.anonKey || '').trim();
    if (!url || !anonKey) {
      showToast('Enter your Supabase URL & Client Key first', true);
      return;
    }
    const res = await loadWorkspaceFromSupabase(url, anonKey);
    if (!res.ok) {
      store.ui.syncState = 'error';
      store.ui.syncError = res.error;
      store.emit();
      showToast(`Pull failed: ${res.error}`, true);
      return;
    }
    if (res.state) {
      store.state = {
        ...store.state,
        ...res.state,
        quotes: Array.isArray(res.state.quotes) ? res.state.quotes : [],
        supabase: {
          ...store.state.supabase,
          url,
          anonKey,
          connected: true,
          lastError: '',
          lastSyncSummary: `Pulled from Supabase (${res.source === 'tables' ? 'SQL tables' : 'live sync'}): ${res.state.contacts?.length || 0} contacts, ${res.state.clients?.length || 0} clients, ${res.state.projects?.length || 0} projects`,
          lastSyncedAt: new Date().toISOString(),
        },
      };
      store.ui.syncState = 'synced';
      store.ui.syncError = '';
      store.ui.syncSummary = store.state.supabase.lastSyncSummary;
      store.persistLocalOnly();
      store.emit();
      showToast(store.state.supabase.lastSyncSummary);
    } else {
      showToast('No records found in Supabase yet — click "Push All Data Now" from your main device first.');
    }
  });

  root.querySelector('#sb-push-btn')?.addEventListener('click', async () => {
    const fd = new FormData(root.querySelector('#set-sb-form'));
    const url = String(fd.get('url') || '').trim();
    const anonKey = String(fd.get('anonKey') || '').trim();
    if (!url || !anonKey) {
      showToast('Enter your Supabase URL & Client Key first', true);
      return;
    }
    store.state = {
      ...store.state,
      supabase: { ...store.state.supabase, url, anonKey },
    };
    const res = await store.syncNow({ quiet: true });
    if (res.ok) {
      showToast(res.summary || 'Synced all tables to Supabase!');
    } else {
      showToast(`Push failed: ${res.error}`, true);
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
        showToast(`Import failed: ${err.message}`, true);
      }
    };
    reader.readAsText(file);
  });

  root.querySelector('#set-clear-logs')?.addEventListener('click', () => {
    store.update((s) => ({ ...s, automationLog: [] }));
    showToast('All activity logs cleared (syncing to Supabase)');
  });

  root.querySelector('#sb-copy-v6-sql')?.addEventListener('click', () => {
    copyText(V6_MIGRATION_SQL, 'Copied V6 Execution SQL — paste into Supabase SQL Editor & click Run!');
  });

  root.querySelector('#sb-copy-v5-sql')?.addEventListener('click', () => {
    const sql = `-- Greenway V5 Funnel Tracking Upgrade (Safe Idempotent Migration)
alter table public.contacts add column if not exists lead_origin text not null default 'cold_outreach';
alter table public.contacts add column if not exists batch_id text not null default '';
alter table public.contacts add column if not exists batch_date date;
alter table public.contacts add column if not exists offer_variant text not null default '';
alter table public.contacts add column if not exists first_contacted_at timestamptz;
alter table public.contacts add column if not exists first_reply_at timestamptz;
alter table public.contacts add column if not exists meeting_at timestamptz;
alter table public.contacts add column if not exists offer_at timestamptz;
alter table public.contacts add column if not exists won_at timestamptz;
alter table public.contacts add column if not exists lost_at timestamptz;
alter table public.contacts add column if not exists lost_reason text not null default '';
alter table public.contacts drop constraint if exists contacts_lead_origin_check;
alter table public.contacts add constraint contacts_lead_origin_check check (lead_origin in ('cold_outreach', 'inbound_website', 'referral', 'existing_client'));`;
    copyText(sql, 'Copied V5 Funnel SQL — paste into Supabase SQL Editor & click Run!');
  });

  root.querySelector('#set-clear-all')?.addEventListener('click', () => {
    store.clearWorkspace();
    showToast('Workspace & Supabase tables cleared to a clean production slate');
  });
}
