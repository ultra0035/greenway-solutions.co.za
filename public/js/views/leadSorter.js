// Lead Sorter Agent — V4: Google Maps CSV Importer (Instant Rich Extraction) + OpenAI GPT Vision Screenshots
// Replaces Profile URL Intake with direct Google Maps scraper CSV upload (Location, Rating, Reviews, Hours,
// Website / Google Ads / DIY Site flags, Review Quotes, Deduplication, Optional Niche/City Override & Optional GPT Polish).

import { esc, formatCompact, recommendOfferVariant, todayIso } from '../data.js';
import { extractLeadsFromBatch, findDuplicateContact, parseGoogleMapsCsv, scoreLead } from '../engine.js';
import { icon } from '../icons.js';
import { store, showToast, openModal } from '../store.js';

let isExtracting = false;
let isPolishingCsv = false;
let extractProgress = { done: 0, total: 0, modeLabel: 'OpenAI GPT Vision' };
let lastGptWarning = '';
let csvNicheOverride = '';
let csvCityOverride = '';

function compressScreenshotToDataUrl(file, maxDim = 1024, quality = 0.82) {
  return new Promise((resolve) => {
    if (!file.type.startsWith('image/')) return resolve(null);
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        try {
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', quality));
        } catch {
          resolve(String(reader.result));
        }
      };
      img.onerror = () => resolve(String(reader.result));
      img.src = String(reader.result);
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

function cleanCompanyHint(filename) {
  const base = filename.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
  if (/^(img|screenshot|screen shot|image|photo|whatsapp|tiktok|facebook|fb|tt)\s*\d*$/i.test(base)) {
    return '';
  }
  return base.replace(/\b\w/g, (c) => c.toUpperCase());
}

function handleCsvUpload(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const text = String(reader.result || '');
      const existingPlusQueue = [...(store.state.contacts || []), ...(store.state.leadSorterQueue || [])];
      const parsed = parseGoogleMapsCsv(text, {
        nicheOverride: csvNicheOverride,
        cityOverride: csvCityOverride,
        existingContacts: existingPlusQueue,
      });
      if (!parsed.length) {
        showToast('No business rows detected in that CSV file — verify the file has rows.', true);
        return;
      }
      const clean = parsed.filter((l) => !l.isDuplicate).length;
      const dups = parsed.length - clean;
      store.update((s) => ({
        ...s,
        leadSorterQueue: [...parsed, ...(s.leadSorterQueue || [])],
      }));
      showToast(`Imported ${parsed.length} leads from CSV (${clean} clean, ${dups} duplicate${dups === 1 ? '' : 's'} flagged)!`);
    } catch (err) {
      showToast(`CSV parse error: ${err.message}`, true);
    }
  };
  reader.readAsText(file);
}

async function runGptPolishSelected() {
  const queue = store.state.leadSorterQueue || [];
  const targets = queue.filter((q) => q.selected && !q.isDuplicate).slice(0, 20);
  if (!targets.length) {
    showToast('Select at least 1 clean lead to polish with GPT.');
    return;
  }
  isPolishingCsv = true;
  lastGptWarning = '';
  store.emit();

  try {
    const res = await fetch('/api/agent/sort-leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'polish-csv', leads: targets }),
    });
    const payload = await res.json().catch(() => ({}));
    if (res.ok && Array.isArray(payload.hooks) && payload.hooks.length) {
      const hookMap = new Map(payload.hooks.map((h) => [h.id, h.extractedInfo]));
      store.update((s) => ({
        ...s,
        leadSorterQueue: (s.leadSorterQueue || []).map((q) =>
          hookMap.has(q.id)
            ? { ...q, extractedInfo: String(hookMap.get(q.id)).trim(), extractedBy: `CSV + GPT (${payload.model || 'gpt-4o-mini'})` }
            : q
        ),
      }));
      showToast(`OpenAI GPT polished personalized hooks for ${hookMap.size} lead(s)!`);
    } else {
      lastGptWarning = payload.error || 'Could not polish hooks with GPT (check OPENAI_API_KEY in Vercel).';
      showToast(lastGptWarning, true);
    }
  } catch (err) {
    lastGptWarning = `GPT polish failed: ${err.message}`;
    showToast(lastGptWarning, true);
  } finally {
    isPolishingCsv = false;
    store.emit();
  }
}

async function runGptVisionBatch(files) {
  if (!files.length) return;
  isExtracting = true;
  lastGptWarning = '';
  extractProgress = { done: 0, total: files.length, modeLabel: 'Compressing & sending to OpenAI GPT Vision' };
  store.emit();

  const existingPlusBatch = [...(store.state.contacts || []), ...(store.state.leadSorterQueue || [])];
  const collected = [];
  const saveDate = todayIso();
  const batchSize = 3;

  for (let i = 0; i < files.length; i += batchSize) {
    const slice = files.slice(i, i + batchSize);
    const prepared = await Promise.all(
      slice.map(async (f) => ({
        fileName: f.name,
        customFileHint: cleanCompanyHint(f.name),
        dataUrl: await compressScreenshotToDataUrl(f),
      }))
    );

    const validImages = prepared.filter((p) => p.dataUrl);
    let handledByGpt = false;

    if (validImages.length) {
      try {
        const res = await fetch('/api/agent/sort-leads', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            images: validImages.map((v) => ({ fileName: v.fileName, dataUrl: v.dataUrl })),
          }),
        });
        const payload = await res.json().catch(() => ({}));

        if (res.ok && Array.isArray(payload.results)) {
          handledByGpt = true;
          payload.results.forEach((entry, idx) => {
            const src = validImages[idx];
            if (entry.ok && entry.lead) {
              const raw = entry.lead;
              const scored = scoreLead(raw);
              const dup = findDuplicateContact(raw, existingPlusBatch);
              const item = {
                id: `ext_${Date.now()}_${i + idx}_${Math.random().toString(36).slice(2, 6)}`,
                ...raw,
                ...scored,
                previewDataUrl: (i + idx) < 24 ? src.dataUrl : null,
                saveDate,
                stage: 'Uncontacted',
                dealValueZar: 0,
                isDuplicate: Boolean(dup),
                duplicateOfId: dup ? dup.id : null,
                selected: !dup,
                extractedBy: `OpenAI ${payload.model || 'GPT Vision'}`,
              };
              collected.push(item);
              existingPlusBatch.push(item);
            } else {
              const fallback = extractLeadsFromBatch(
                [{ fileName: src.fileName, customFileHint: src.customFileHint || src.fileName, previewDataUrl: src.dataUrl }],
                existingPlusBatch,
                i + idx
              )[0];
              fallback.extractedInfo = `GPT Vision note: ${entry.error || 'Could not read image'} — click Edit.`;
              collected.push(fallback);
            }
          });
        } else if (res.status === 503 && payload.configured === false) {
          lastGptWarning = payload.error || 'OPENAI_API_KEY is not set in Vercel Environment Variables yet.';
        } else if (!res.ok) {
          lastGptWarning = payload.error || `GPT Vision endpoint returned HTTP ${res.status}.`;
        }
      } catch (err) {
        lastGptWarning = `Could not reach /api/agent/sort-leads (${err.message}). Staged locally for manual review.`;
      }
    }

    if (!handledByGpt) {
      const fallbackBatch = extractLeadsFromBatch(
        prepared.map((p, idx) => ({
          fileName: p.fileName,
          customFileHint: p.customFileHint || p.fileName,
          previewDataUrl: (i + idx) < 24 ? p.dataUrl : null,
        })),
        existingPlusBatch,
        i
      );
      collected.push(...fallbackBatch);
      existingPlusBatch.push(...fallbackBatch);
    }

    extractProgress = {
      done: Math.min(files.length, i + slice.length),
      total: files.length,
      modeLabel: handledByGpt ? 'OpenAI GPT Vision extracting profiles' : 'Staging screenshots locally',
    };
    store.emit();
  }

  isExtracting = false;
  store.update((s) => ({
    ...s,
    leadSorterQueue: [...collected, ...(s.leadSorterQueue || [])],
  }));
  showToast(
    lastGptWarning
      ? `Staged ${collected.length} screenshot(s) — add OPENAI_API_KEY in Vercel for live GPT Vision OCR`
      : `OpenAI GPT Vision extracted ${collected.length} business profile(s)!`
  );
}

export function renderLeadSorter() {
  const queue = store.state.leadSorterQueue || [];
  const contacts = store.state.contacts || [];
  const tab = store.ui.leadSorterTab === 'screenshots' ? 'screenshots' : 'csv';
  const cleanCount = queue.filter((q) => !q.isDuplicate).length;
  const dupCount = queue.filter((q) => q.isDuplicate).length;
  const hotCount = queue.filter((q) => q.heatScore === 'Hot').length;
  const selectedCount = queue.filter((q) => q.selected).length;
  const noWebOrAds = queue.filter((q) => !q.website || (q.opportunityFlags || []).includes('Running Google Ads')).length;
  const gmSaved = contacts.filter((c) => c.platform === 'Google Maps').length;
  const socialSaved = contacts.filter((c) => c.platform === 'TikTok' || c.platform === 'Facebook').length;

  return `
    <div class="flex items-center justify-between flex-wrap gap-3 mb-4">
      <div>
        <h2 style="margin:0;font-size:21px;font-weight:750;letter-spacing:-0.025em">Lead Sorter Agent</h2>
        <p class="text-muted text-sm" style="margin:3px 0 0">Import Google Maps scraper CSVs (with Location, Reviews, Ratings & Hooks) or drop TikTok/Facebook screenshots — saves straight to <strong>Uncontacted</strong>.</p>
      </div>
      <div class="tabs">
        <button class="tab-btn ${tab === 'csv' ? 'active' : ''}" data-ls-tab="csv">Google Maps CSV Import</button>
        <button class="tab-btn ${tab === 'screenshots' ? 'active' : ''}" data-ls-tab="screenshots">Screenshots (TikTok / FB)</button>
      </div>
    </div>

    <!-- Top KPI Metric Score Cards -->
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label"><span>Staged in Queue</span><span class="badge badge-sky">${selectedCount} selected</span></div>
        <div class="kpi-value">${queue.length}</div>
        <div class="kpi-meta">${cleanCount} clean · ${dupCount} duplicates flagged</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Hot Leads Spotted</span><span class="badge badge-brand">Priority</span></div>
        <div class="kpi-value">${hotCount}</div>
        <div class="kpi-meta">High intent (Ads / No Site / High Reviews)</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>No-Web / Ads Targets</span><span class="badge badge-amber">High Value</span></div>
        <div class="kpi-value">${noWebOrAds}</div>
        <div class="kpi-meta">Missing website or paying for Google Ads</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Saved CRM Leads</span><span class="badge">${contacts.length} total</span></div>
        <div class="kpi-value">${gmSaved} <span class="text-muted" style="font-size:13px">Maps</span> / ${socialSaved} <span class="text-muted" style="font-size:13px">Social</span></div>
        <div class="kpi-meta">Auto-deduplicated on every import</div>
      </div>
    </div>

    ${lastGptWarning ? `
      <div class="card card-tight mb-4" style="border-color:var(--amber);background:var(--amber-soft)">
        <div class="text-sm font-semibold" style="color:var(--amber)">OpenAI GPT Status</div>
        <div class="text-xs mt-2">${esc(lastGptWarning)}</div>
      </div>
    ` : ''}

    ${tab === 'csv' ? `
      <div class="card mb-4">
        <div class="card-header flex-wrap">
          <div>
            <h3 class="card-title">Google Maps Scraper CSV Import</h3>
            <p class="card-subtitle">Supports Instant Data Scraper Google Maps CSVs (e.g. <code>google_(1).csv</code>) and standard business CSV exports. Instant free local parsing + auto-dedupe.</p>
          </div>
          <span class="badge badge-brand">Extracts Location · Rating · Reviews · Hooks</span>
        </div>

        <div class="form-grid mb-3">
          <div class="field">
            <label>Optional Niche / Industry Override (keeps Niche Stats clean)</label>
            <input class="input" id="ls-csv-niche" value="${esc(csvNicheOverride)}" placeholder="e.g. Plumber, Laundromat, Dog Groomer (leave blank to auto-detect)" />
          </div>
          <div class="field">
            <label>Optional City / Area Tag</label>
            <input class="input" id="ls-csv-city" value="${esc(csvCityOverride)}" placeholder="e.g. Sandton, Randburg, Cape Town (optional)" />
          </div>
        </div>

        <div class="dropzone" id="ls-csv-dropzone">
          <div style="width:48px;height:48px;border-radius:12px;margin:0 auto 12px;display:grid;place-items:center;background:var(--brand-soft);border:1px solid var(--brand-border);color:var(--brand)">
            ${icon('upload', 22)}
          </div>
          <div style="font-size:15.5px;font-weight:700">Drop your Google Maps Scraper <code>.csv</code> file here</div>
          <div class="text-muted text-sm mt-2">
            Automatically parses Business Name, Niche, Street Address/Location, Star Rating, Review Count, Opening Hours, SA Phone (+27), Website, Google Ads links &amp; real Customer Review Quotes.
          </div>
          <div class="flex justify-center gap-2 mt-4 flex-wrap" style="justify-content:center">
            <button class="btn btn-primary" id="ls-csv-pick-btn">${icon('upload')} Select Google Maps CSV File</button>
          </div>
          <input type="file" id="ls-csv-input" accept=".csv,text/csv" style="display:none" />
        </div>
      </div>
    ` : `
      <div class="card mb-4">
        <div class="dropzone" id="ls-dropzone">
          <div style="width:48px;height:48px;border-radius:12px;margin:0 auto 12px;display:grid;place-items:center;background:var(--brand-soft);border:1px solid var(--brand-border);color:var(--brand)">
            ${icon('sparkles', 22)}
          </div>
          <div style="font-size:15.5px;font-weight:700">Drop TikTok, Facebook or Google Maps profile screenshots here</div>
          <div class="text-muted text-sm mt-2">
            OpenAI GPT Vision extracts Business Name, Niche, Phone, Email, Website, Location, Rating, Reviews, Followers &amp; Likes automatically.
          </div>
          <div class="flex justify-center gap-2 mt-4 flex-wrap" style="justify-content:center">
            <button class="btn btn-primary" id="ls-pick-files" ${isExtracting ? 'disabled' : ''}>${icon('upload')} ${isExtracting ? 'GPT Vision Extracting...' : 'Select Screenshots (PNG/JPG)'}</button>
          </div>
          <input type="file" id="ls-file-input" accept="image/*" multiple style="display:none" />
        </div>

        ${isExtracting ? `
          <div class="mt-4">
            <div class="flex justify-between text-xs mb-2">
              <span class="font-semibold">${esc(extractProgress.modeLabel)}...</span>
              <span class="mono">${extractProgress.done} / ${extractProgress.total}</span>
            </div>
            <div class="progress-track"><div class="progress-fill" style="width:${Math.round((extractProgress.done / Math.max(1, extractProgress.total)) * 100)}%"></div></div>
          </div>
        ` : ''}
      </div>
    `}

    <!-- Extracted Review & Approval Table -->
    <div class="card">
      <div class="card-header flex-wrap">
        <div>
          <h3 class="card-title">Extracted Lead Queue (${queue.length})</h3>
          <p class="card-subtitle">
            Review scraped Location, Reviews &amp; Opportunity Flags before saving to Contacts CRM as <strong>Uncontacted</strong>.
          </p>
        </div>
        <div class="flex items-center gap-2 flex-wrap">
          <button class="btn btn-sm" id="ls-select-clean" ${queue.length ? '' : 'disabled'}>Select Clean (${cleanCount})</button>
          <button class="btn btn-sm" id="ls-polish-gpt" ${selectedCount && !isPolishingCsv ? '' : 'disabled'}>${icon('sparkles', 13)} ${isPolishingCsv ? 'GPT Polishing...' : 'Ask GPT to Polish Hooks'}</button>
          <button class="btn btn-sm" id="ls-clear-queue" ${queue.length ? '' : 'disabled'}>Clear Queue</button>
          <button class="btn btn-primary btn-sm" id="ls-approve-selected" ${selectedCount ? '' : 'disabled'}>
            ${icon('check')} Save Selected as Uncontacted (${selectedCount})
          </button>
        </div>
      </div>

      ${queue.length ? `
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th style="width:36px"><input type="checkbox" id="ls-toggle-all" ${selectedCount === queue.length && queue.length ? 'checked' : ''} /></th>
                <th>Business & Niche</th>
                <th>Location & Hours</th>
                <th>Rating & Reviews</th>
                <th>Phone & Website</th>
                <th>Interesting Hooks & Review</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${queue.slice(0, 150).map((lead) => `
                <tr style="${lead.isDuplicate ? 'opacity:0.65' : ''}">
                  <td><input type="checkbox" data-ls-check="${esc(lead.id)}" ${lead.selected ? 'checked' : ''} /></td>
                  <td>
                    <div class="font-semibold">${esc(lead.company)}</div>
                    <div class="text-xs text-muted">${esc(lead.industry)} · <span class="badge ${lead.platform === 'Google Maps' ? 'badge-brand' : 'badge-sky'}" style="font-size:10px;padding:1px 6px">${esc(lead.platform)}</span></div>
                  </td>
                  <td>
                    <div class="text-xs">${esc(lead.location || '—')}</div>
                    ${lead.businessHours ? `<div class="text-xs text-muted">${esc(lead.businessHours)}</div>` : ''}
                  </td>
                  <td>
                    ${lead.rating > 0
                      ? `<div class="mono text-xs font-bold" style="color:var(--amber)">★ ${lead.rating.toFixed(1)} <span class="text-muted" style="font-weight:500">(${lead.reviewCount || 0})</span></div>`
                      : lead.followers > 0
                        ? `<div class="mono text-xs">${formatCompact(lead.followers)} fol</div>`
                        : `<span class="text-xs text-muted">No rating</span>`}
                  </td>
                  <td>
                    <div class="mono text-xs">${esc(lead.phone || '—')}</div>
                    <div class="text-xs mt-1">
                      ${lead.website
                        ? `<a href="${esc(lead.website)}" target="_blank" style="color:var(--sage)">${esc(lead.website.replace(/^https?:\/\//, '').slice(0, 26))}</a>`
                        : (lead.opportunityFlags || []).includes('Running Google Ads')
                          ? `<span class="badge badge-sky" style="font-size:10px">Running Ads</span>`
                          : `<span class="badge badge-amber" style="font-size:10px">No Website</span>`}
                    </div>
                  </td>
                  <td style="max-width:280px">
                    <div class="flex flex-wrap gap-1" style="gap:4px;margin-bottom:4px">
                      ${(lead.opportunityFlags || []).slice(0, 3).map((f) => `<span class="badge ${f === 'Running Google Ads' ? 'badge-sky' : f === 'No Website' || f.startsWith('DIY') ? 'badge-amber' : ''}" style="font-size:9.5px;padding:1px 6px">${esc(f)}</span>`).join('')}
                    </div>
                    <div class="text-xs text-secondary" style="white-space:normal;line-height:1.4">
                      ${lead.reviewSnippet ? `<em>"${esc(lead.reviewSnippet.slice(0, 95))}${lead.reviewSnippet.length > 95 ? '...' : ''}"</em>` : esc((lead.extractedInfo || '').slice(0, 110))}
                    </div>
                  </td>
                  <td>
                    ${lead.isDuplicate
                      ? `<span class="badge badge-red">Duplicate</span>`
                      : `<span class="badge ${lead.heatScore === 'Hot' ? 'badge-brand' : lead.heatScore === 'Warm' ? 'badge-amber' : ''}">${esc(lead.heatScore)}</span>`}
                  </td>
                  <td>
                    <div class="flex gap-2">
                      <button class="btn btn-xs" data-ls-inspect="${esc(lead.id)}">Edit</button>
                      <button class="btn btn-xs btn-ghost" data-ls-remove="${esc(lead.id)}" style="color:var(--red)">✕</button>
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : `
        <div style="text-align:center;padding:34px 16px" class="text-muted text-sm">
          Queue is empty. Drop a Google Maps scraper <code>.csv</code> file or social screenshots above to extract rich leads.
        </div>
      `}
    </div>
  `;
}

function openInspectModal(leadId) {
  const lead = (store.state.leadSorterQueue || []).find((q) => q.id === leadId);
  if (!lead) return;

  openModal({
    title: `Inspect & Edit Lead — ${esc(lead.company)}`,
    wide: true,
    bodyHtml: `
      <form id="ls-edit-form" class="form-grid">
        <div class="field"><label>Business / Company</label><input class="input" name="company" value="${esc(lead.company)}" /></div>
        <div class="field"><label>Contact Person (optional)</label><input class="input" name="name" value="${esc(lead.name)}" /></div>
        <div class="field"><label>Industry / Niche</label><input class="input" name="industry" value="${esc(lead.industry)}" /></div>
        <div class="field"><label>Location / Address</label><input class="input" name="location" value="${esc(lead.location || '')}" /></div>
        <div class="field"><label>Phone / WhatsApp</label><input class="input mono" name="phone" value="${esc(lead.phone)}" /></div>
        <div class="field"><label>Email</label><input class="input" name="email" value="${esc(lead.email)}" /></div>
        <div class="field"><label>Website</label><input class="input" name="website" value="${esc(lead.website)}" /></div>
        <div class="field"><label>Business Hours</label><input class="input" name="businessHours" value="${esc(lead.businessHours || '')}" /></div>
        <div class="field"><label>Star Rating (0–5)</label><input class="input mono" type="number" step="0.1" min="0" max="5" name="rating" value="${lead.rating || 0}" /></div>
        <div class="field"><label>Review Count</label><input class="input mono" type="number" name="reviewCount" value="${lead.reviewCount || 0}" /></div>
        <div class="field span-2"><label>Customer Review Quote</label><input class="input" name="reviewSnippet" value="${esc(lead.reviewSnippet || '')}" /></div>
        <div class="field span-2"><label>Scraped Insights / Outreach Hook</label><textarea class="textarea" name="extractedInfo">${esc(lead.extractedInfo || '')}</textarea></div>
      </form>
    `,
    footerHtml: `<button class="btn" id="ls-mod-cancel">Cancel</button><button class="btn btn-primary" id="ls-mod-save">Save Changes</button>`,
    onMount(modalRoot, close) {
      modalRoot.querySelector('#ls-mod-cancel')?.addEventListener('click', close);
      modalRoot.querySelector('#ls-mod-save')?.addEventListener('click', () => {
        const fd = new FormData(modalRoot.querySelector('#ls-edit-form'));
        const updated = {
          ...lead,
          company: String(fd.get('company') || '').trim(),
          name: String(fd.get('name') || '').trim(),
          industry: String(fd.get('industry') || 'General').trim(),
          location: String(fd.get('location') || '').trim(),
          phone: String(fd.get('phone') || '').trim(),
          email: String(fd.get('email') || '').trim(),
          website: String(fd.get('website') || '').trim(),
          businessHours: String(fd.get('businessHours') || '').trim(),
          rating: Number(fd.get('rating')) || 0,
          reviewCount: Number(fd.get('reviewCount')) || 0,
          reviewSnippet: String(fd.get('reviewSnippet') || '').trim(),
          extractedInfo: String(fd.get('extractedInfo') || '').trim(),
        };
        const scored = scoreLead(updated);
        store.update((s) => ({
          ...s,
          leadSorterQueue: s.leadSorterQueue.map((q) => (q.id === leadId ? { ...updated, ...scored } : q)),
        }));
        close();
        showToast(`Updated ${updated.company}`);
      });
    },
  });
}

export function bindLeadSorter(root) {
  root.querySelectorAll('[data-ls-tab]').forEach((btn) => {
    btn.addEventListener('click', () => store.setUi({ leadSorterTab: btn.getAttribute('data-ls-tab') }));
  });

  root.querySelector('#ls-csv-niche')?.addEventListener('input', (e) => {
    csvNicheOverride = e.target.value;
  });
  root.querySelector('#ls-csv-city')?.addEventListener('input', (e) => {
    csvCityOverride = e.target.value;
  });

  const csvInput = root.querySelector('#ls-csv-input');
  const csvDrop = root.querySelector('#ls-csv-dropzone');
  root.querySelector('#ls-csv-pick-btn')?.addEventListener('click', () => csvInput?.click());
  csvInput?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) handleCsvUpload(file);
  });
  csvDrop?.addEventListener('dragover', (e) => {
    e.preventDefault();
    csvDrop.classList.add('dragover');
  });
  csvDrop?.addEventListener('dragleave', () => csvDrop.classList.remove('dragover'));
  csvDrop?.addEventListener('drop', (e) => {
    e.preventDefault();
    csvDrop.classList.remove('dragover');
    const file = Array.from(e.dataTransfer.files || []).find((f) => /\.csv$/i.test(f.name) || f.type.includes('csv'));
    if (file) handleCsvUpload(file);
    else showToast('Please drop a .csv file exported from your Google Maps scraper.', true);
  });

  // Screenshot uploader
  const fileInput = root.querySelector('#ls-file-input');
  const dropzone = root.querySelector('#ls-dropzone');
  root.querySelector('#ls-pick-files')?.addEventListener('click', () => fileInput?.click());
  fileInput?.addEventListener('change', (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length) runGptVisionBatch(files);
  });
  dropzone?.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('dragover');
  });
  dropzone?.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
  dropzone?.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    const files = Array.from(e.dataTransfer.files || []).filter((f) => f.type.startsWith('image/'));
    if (files.length) runGptVisionBatch(files);
  });

  // Queue controls
  root.querySelector('#ls-toggle-all')?.addEventListener('change', (e) => {
    const checked = e.target.checked;
    store.update((s) => ({ ...s, leadSorterQueue: s.leadSorterQueue.map((q) => ({ ...q, selected: checked })) }));
  });

  root.querySelectorAll('[data-ls-check]').forEach((cb) => {
    cb.addEventListener('change', () => {
      const id = cb.getAttribute('data-ls-check');
      store.update((s) => ({
        ...s,
        leadSorterQueue: s.leadSorterQueue.map((q) => (q.id === id ? { ...q, selected: cb.checked } : q)),
      }));
    });
  });

  root.querySelector('#ls-select-clean')?.addEventListener('click', () => {
    store.update((s) => ({ ...s, leadSorterQueue: s.leadSorterQueue.map((q) => ({ ...q, selected: !q.isDuplicate })) }));
  });

  root.querySelector('#ls-polish-gpt')?.addEventListener('click', runGptPolishSelected);

  root.querySelectorAll('[data-ls-inspect]').forEach((btn) => {
    btn.addEventListener('click', () => openInspectModal(btn.getAttribute('data-ls-inspect')));
  });

  root.querySelectorAll('[data-ls-remove]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-ls-remove');
      store.update((s) => ({ ...s, leadSorterQueue: s.leadSorterQueue.filter((q) => q.id !== id) }));
    });
  });

  root.querySelector('#ls-clear-queue')?.addEventListener('click', () => {
    store.update((s) => ({ ...s, leadSorterQueue: [] }));
    showToast('Cleared Lead Sorter queue');
  });

  root.querySelector('#ls-approve-selected')?.addEventListener('click', () => {
    const chosen = (store.state.leadSorterQueue || []).filter((q) => q.selected);
    if (!chosen.length) return;
    const nowIso = new Date().toISOString();
    const today = todayIso();
    const slugNiche = String(csvNicheOverride || chosen[0]?.industry || 'batch')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 22) || 'batch';
    const batchId = `batch_${today}_${slugNiche}`;

    const newContacts = chosen.map((q, idx) => {
      const base = {
        id: `c_ls_${Date.now()}_${idx}`,
        name: q.name || q.company,
        company: q.company,
        industry: q.industry || 'General',
        phone: q.phone || '',
        secondaryPhone: '',
        email: q.email || '',
        website: q.website || '',
        platform: q.platform || 'Google Maps',
        handle: q.handle || '',
        tiktokHandle: q.platform === 'TikTok' ? (q.handle || '') : '',
        facebookHandle: q.platform === 'Facebook' ? (q.handle || '') : '',
        location: q.location || '',
        rating: Number(q.rating) || 0,
        reviewCount: Number(q.reviewCount) || 0,
        businessHours: q.businessHours || '',
        googleMapsUrl: q.googleMapsUrl || '',
        reviewSnippet: q.reviewSnippet || '',
        likes: Number(q.likes) || 0,
        followers: Number(q.followers) || 0,
        extractedInfo: q.extractedInfo || '',
        opportunityFlags: q.opportunityFlags || [],
        heatScore: q.heatScore || 'Warm',
        saveDate: q.saveDate || today,
        stage: 'Uncontacted',
        stageChangedAt: nowIso,
        dealValueZar: 0,
        outboundCount: 0,
        leadOrigin: 'cold_outreach',
        batchId,
        batchDate: today,
        offerVariant: '',
        firstContactedAt: null,
        firstReplyAt: null,
        meetingAt: null,
        offerAt: null,
        wonAt: null,
        lostAt: null,
        lostReason: '',
        notes: q.extractedInfo || '',
      };
      base.offerVariant = recommendOfferVariant(base);
      return base;
    });

    const chosenIds = new Set(chosen.map((q) => q.id));
    store.update(
      (s) => ({
        ...s,
        contacts: [...newContacts, ...s.contacts],
        leadSorterQueue: s.leadSorterQueue.filter((q) => !chosenIds.has(q.id)),
        automationLog: [
          {
            id: `al_${Date.now()}`,
            timestamp: nowIso,
            text: `Lead Sorter saved ${newContacts.length} lead(s) in ${batchId} (Uncontacted).`,
          },
          ...(s.automationLog || []),
        ].slice(0, 40),
      }),
      { immediate: true }
    );
    showToast(`Saved ${newContacts.length} lead(s) in ${batchId}!`);
  });
}
