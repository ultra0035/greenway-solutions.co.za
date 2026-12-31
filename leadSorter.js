// Lead Sorter Agent — V4: Google Maps CSV Importer (Instant Rich Extraction) + OpenAI GPT Vision Screenshots
// Replaces Profile URL Intake with direct Google Maps scraper CSV upload (Location, Rating, Reviews, Hours,
// Website / Google Ads / DIY Site flags, Review Quotes, Deduplication, Optional Niche/City Override & Optional GPT Polish).

import { esc, formatCompact, recommendOfferVariant, tierBadgeClass, tierSortRank, todayIso } from '../data.js';
import { extractLeadsFromBatch, findDuplicateContact, parseGoogleMapsCsv, scoreLead } from '../engine.js';
import { icon } from '../icons.js';
import { store, showToast, openModal } from '../store.js';

let isExtracting = false;
let isPolishingCsv = false;
let extractProgress = { done: 0, total: 0, modeLabel: 'OpenAI GPT Vision' };
let lastGptWarning = '';
let csvNicheOverride = '';
let csvCityOverride = '';
let csvBatchIdOverride = '';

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
        batchId: csvBatchIdOverride,
        existingContacts: existingPlusQueue,
      });
      if (!parsed.length) {
        showToast('No business rows detected in that CSV file — verify the file has rows.', true);
        return;
      }
      const clean = parsed.filter((l) => l.selected).length;
      const dups = parsed.filter((l) => l.isDuplicate).length;
      const tierX = parsed.filter((l) => l.tier === 'X').length;
      const dnc = parsed.filter((l) => l.isDncMatch).length;
      const tierA = parsed.filter((l) => l.tier === 'A').length;
      store.update((s) => ({
        ...s,
        leadSorterQueue: [...parsed, ...(s.leadSorterQueue || [])],
      }));
      showToast(`Imported ${parsed.length} leads (${tierA} Tier A · ${clean} selected · ${dups} dup · ${tierX} Tier X · ${dnc} DNC)!`);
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
  const rawQueue = store.state.leadSorterQueue || [];
  const queue = [...rawQueue].sort((a, b) => {
    const tDiff = tierSortRank(a.tier) - tierSortRank(b.tier);
    if (tDiff !== 0) return tDiff;
    const scoreA = a.dealerBuyScore ?? a.digitalGapScore ?? 0;
    const scoreB = b.dealerBuyScore ?? b.digitalGapScore ?? 0;
    if (scoreB !== scoreA) return scoreB - scoreA;
    return (Number(b.reviewCount) || 0) - (Number(a.reviewCount) || 0);
  });
  const contacts = store.state.contacts || [];
  const tab = store.ui.leadSorterTab === 'screenshots' ? 'screenshots' : 'csv';
  const cleanCount = queue.filter((q) => !q.isDuplicate && !q.isDncMatch && q.tier !== 'X').length;
  const dupCount = queue.filter((q) => q.isDuplicate).length;
  const tierACount = queue.filter((q) => q.tier === 'A').length;
  const tierBCount = queue.filter((q) => q.tier === 'B').length;
  const tierCCount = queue.filter((q) => q.tier === 'C').length;
  const tierXCount = queue.filter((q) => q.tier === 'X').length;
  const dncCount = queue.filter((q) => q.isDncMatch).length;
  const selectedCount = queue.filter((q) => q.selected).length;
  const noWebOrAds = queue.filter((q) => !q.website || (q.opportunityFlags || []).includes('Running Google Ads')).length;
  const gmSaved = contacts.filter((c) => c.platform === 'Google Maps').length;
  const socialSaved = contacts.filter((c) => c.platform === 'TikTok' || c.platform === 'Facebook').length;

  return `
    <div class="flex items-center justify-between flex-wrap gap-3 mb-4">
      <div>
        <h2 style="margin:0;font-size:21px;font-weight:750;letter-spacing:-0.025em">Lead Sorter Agent</h2>
        <p class="text-muted text-sm" style="margin:3px 0 0">Import raw or pre-scored Google Maps CSVs — auto-scores <strong>Tier A / B / C / X</strong>, excludes chains &amp; POPIA DNC matches, saves straight to <strong>Uncontacted</strong>.</p>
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
        <div class="kpi-meta">${cleanCount} eligible · ${dupCount} dup · ${dncCount} DNC</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Tier Breakdown</span><span class="badge badge-brand">A-First</span></div>
        <div class="kpi-value" style="font-size:20px"><span style="color:var(--sage)">A:${tierACount}</span> · <span style="color:var(--sky)">B:${tierBCount}</span> · C:${tierCCount}</div>
        <div class="kpi-meta">${tierXCount} Tier X chain(s) auto-excluded</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>No-Web / Ads Targets</span><span class="badge badge-amber">High Value</span></div>
        <div class="kpi-value">${noWebOrAds}</div>
        <div class="kpi-meta">Missing website or paying for Google Ads</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Saved CRM Leads</span><span class="badge">${contacts.length} total</span></div>
        <div class="kpi-value">${gmSaved} <span class="text-muted" style="font-size:13px">Maps</span> / ${socialSaved} <span class="text-muted" style="font-size:13px">Social</span></div>
        <div class="kpi-meta">Auto-deduplicated + DNC checked</div>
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
            <h3 class="card-title">Google Maps &amp; Local Search CSV Import</h3>
            <p class="card-subtitle">Supports Google Maps side-panel CSVs, <strong>Google Search Local Pack CSVs</strong> (<code>OSrXXb</code>), Outscraper exports &amp; pre-scored <code>score_leads.py</code> CSVs.</p>
          </div>
          <span class="badge badge-brand">Tier A/B/C/X · Chain Exclusion · DNC</span>
        </div>

        <div class="grid-3 mb-2" style="gap:10px">
          <div class="field">
            <label>Niche / Industry Override</label>
            <input class="input" id="ls-csv-niche" value="${esc(csvNicheOverride)}" placeholder="e.g. Tombstones, Truck Exporter, Courier" />
          </div>
          <div class="field">
            <label>City / Area Tag</label>
            <input class="input" id="ls-csv-city" value="${esc(csvCityOverride)}" placeholder="e.g. Soweto, Sandton, Boksburg" />
          </div>
          <div class="field">
            <label>Batch ID (Wave Tracking)</label>
            <input class="input mono" id="ls-csv-batch" value="${esc(csvBatchIdOverride)}" placeholder="e.g. W1-tombstones-soweto" />
          </div>
        </div>
        <div class="flex items-center gap-2 flex-wrap mb-3">
          <span class="text-xs font-bold uppercase text-muted" style="letter-spacing:0.05em">Quick Preset:</span>
          <button type="button" class="btn btn-xs" data-ls-preset-niche="Tombstones" data-ls-preset-batch="W1-tombstones">3. Tombstones</button>
          <button type="button" class="btn btn-xs" data-ls-preset-niche="Truck Exporter" data-ls-preset-batch="W1-dealers_trucks">2. Truck Exporter / DMS</button>
          <button type="button" class="btn btn-xs" data-ls-preset-niche="Used Car Dealer" data-ls-preset-batch="W1-dealers_used_car">2. Used Car Dealer / DMS</button>
          <button type="button" class="btn btn-xs" data-ls-preset-niche="Courier" data-ls-preset-batch="W1-courier_delivery">1. Courier / FMS</button>
          <button type="button" class="btn btn-xs" data-ls-preset-niche="Motorbike Rental" data-ls-preset-batch="W1-bike_scooter_rental">1. Bike Rental / FMS</button>
        </div>

        <div class="dropzone" id="ls-csv-dropzone">
          <div style="width:48px;height:48px;border-radius:12px;margin:0 auto 12px;display:grid;place-items:center;background:var(--brand-soft);border:1px solid var(--brand-border);color:var(--brand)">
            ${icon('upload', 22)}
          </div>
          <div style="font-size:15.5px;font-weight:700">Drop your Google Maps Scraper <code>.csv</code> file here</div>
          <div class="text-muted text-sm mt-2">
            Auto-scores Digital Gap (0–10) &amp; Dealer Buy Score (0–10), flags SA mobile numbers (06/07/08), excludes national chains (Tier X), and passes through pre-scored columns.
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
          <h3 class="card-title">Extracted Lead Queue (${queue.length}) — Sorted Tier A First</h3>
          <p class="card-subtitle">
            Tier X chains, duplicates &amp; POPIA DNC matches are auto-deselected (still visible below so you can manually override).
          </p>
        </div>
        <div class="flex items-center gap-2 flex-wrap">
          <button class="btn btn-sm" id="ls-select-clean" ${queue.length ? '' : 'disabled'}>Select Eligible (${cleanCount})</button>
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
                <th>Tier &amp; Score</th>
                <th>Business &amp; Niche</th>
                <th>Location &amp; Rating</th>
                <th>Phone &amp; Website</th>
                <th>Door &amp; Opening Hook</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${queue.slice(0, 150).map((lead) => {
                const tier = lead.tier || 'C';
                const hasDealer = lead.dealerBuyScore !== null && lead.dealerBuyScore !== undefined;
                const dimRow = lead.isDuplicate || lead.isDncMatch || tier === 'X';
                return `
                  <tr style="${dimRow ? 'opacity:0.65' : ''}">
                    <td><input type="checkbox" data-ls-check="${esc(lead.id)}" ${lead.selected ? 'checked' : ''} /></td>
                    <td>
                      <span class="badge ${tierBadgeClass(tier)} mono font-bold">Tier ${esc(tier)}</span>
                      <div class="mono text-xs text-muted mt-1">Gap ${lead.digitalGapScore ?? 0}/10</div>
                      ${hasDealer ? `<div class="mono text-xs" style="color:var(--sky)">Dlr ${lead.dealerBuyScore}/10</div>` : ''}
                      ${lead.stockCount ? `<div class="mono text-xs text-muted">${lead.stockCount} stock</div>` : ''}
                    </td>
                    <td>
                      <div class="font-semibold">${esc(lead.company)}</div>
                      <div class="text-xs text-muted">${esc(lead.industry)}${lead.nicheGroup ? ` · <span class="mono">${esc(lead.nicheGroup)}</span>` : ''}</div>
                    </td>
                    <td>
                      <div class="text-xs">${esc(lead.location || '—')}</div>
                      ${lead.rating > 0
                        ? `<div class="mono text-xs font-bold mt-1" style="color:var(--amber)">★ ${lead.rating.toFixed(1)} <span class="text-muted" style="font-weight:500">(${lead.reviewCount || 0})</span></div>`
                        : lead.followers > 0
                          ? `<div class="mono text-xs mt-1">${formatCompact(lead.followers)} fol</div>`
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
                    <td style="max-width:290px">
                      ${lead.door ? `<div class="badge badge-brand" style="font-size:9.5px;padding:1px 6px;margin-bottom:4px">${esc(lead.door)}</div>` : ''}
                      <div class="text-xs text-secondary" style="white-space:normal;line-height:1.4">
                        ${esc((lead.hook || lead.extractedInfo || '').slice(0, 125))}${(lead.hook || lead.extractedInfo || '').length > 125 ? '...' : ''}
                      </div>
                    </td>
                    <td>
                      ${lead.isDncMatch
                        ? `<span class="badge badge-red">DNC Opt-Out</span>`
                        : lead.isDuplicate
                          ? `<span class="badge badge-red">Duplicate</span>`
                          : tier === 'X'
                            ? `<span class="badge badge-red">${(lead.flags || []).includes('landline_no_website') ? 'Landline + No Web' : 'Chain (Tier X)'}</span>`
                            : `<span class="badge ${lead.heatScore === 'Hot' ? 'badge-brand' : lead.heatScore === 'Warm' ? 'badge-amber' : ''}">${esc(lead.heatScore)}</span>`}
                    </td>
                    <td>
                      <div class="flex gap-2">
                        <button class="btn btn-xs" data-ls-inspect="${esc(lead.id)}">Edit</button>
                        <button class="btn btn-xs btn-ghost" data-ls-remove="${esc(lead.id)}" style="color:var(--red)">✕</button>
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
          Queue is empty. Drop a Google Maps scraper <code>.csv</code> (raw or pre-scored) or social screenshots above.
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
        <div class="field"><label>Dealer Stock Count (Optional)</label><input class="input mono" type="number" min="0" name="stockCount" value="${lead.stockCount ?? ''}" placeholder="e.g. 32" /></div>
        <div class="field"><label>Entry Door / Offer Angle</label><input class="input" name="door" value="${esc(lead.door || '')}" /></div>
        <div class="field span-2"><label>Opening Hook (1st Message Angle)</label><textarea class="textarea" name="hook">${esc(lead.hook || '')}</textarea></div>
        <div class="field span-2"><label>Customer Review Quote</label><input class="input" name="reviewSnippet" value="${esc(lead.reviewSnippet || '')}" /></div>
        <div class="field span-2"><label>Scraped Insights / Notes</label><textarea class="textarea" name="extractedInfo">${esc(lead.extractedInfo || '')}</textarea></div>
      </form>
    `,
    footerHtml: `<button class="btn" id="ls-mod-cancel">Cancel</button><button class="btn btn-primary" id="ls-mod-save">Save Changes</button>`,
    onMount(modalRoot, close) {
      modalRoot.querySelector('#ls-mod-cancel')?.addEventListener('click', close);
      modalRoot.querySelector('#ls-mod-save')?.addEventListener('click', () => {
        const fd = new FormData(modalRoot.querySelector('#ls-edit-form'));
        const stockRaw = String(fd.get('stockCount') || '').trim();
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
          stockCount: stockRaw !== '' ? Number(stockRaw) : null,
          reviewSnippet: String(fd.get('reviewSnippet') || '').trim(),
          extractedInfo: String(fd.get('extractedInfo') || '').trim(),
        };
        const scored = scoreLead(updated);
        const manualDoor = String(fd.get('door') || '').trim();
        const manualHook = String(fd.get('hook') || '').trim();
        store.update((s) => ({
          ...s,
          leadSorterQueue: s.leadSorterQueue.map((q) => (q.id === leadId ? {
            ...updated,
            ...scored,
            door: manualDoor || scored.door,
            hook: manualHook || scored.hook,
            isExcludedTier: scored.tier === 'X',
          } : q)),
        }));
        close();
        showToast(`Updated ${updated.company} (Tier ${scored.tier})`);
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
  root.querySelector('#ls-csv-batch')?.addEventListener('input', (e) => {
    csvBatchIdOverride = e.target.value;
  });

  root.querySelectorAll('[data-ls-preset-niche]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const niche = btn.getAttribute('data-ls-preset-niche') || '';
      const batchPrefix = btn.getAttribute('data-ls-preset-batch') || '';
      const citySlug = csvCityOverride.trim().toLowerCase().replace(/[^a-z0-9]+/g, '');
      csvNicheOverride = niche;
      csvBatchIdOverride = citySlug ? `${batchPrefix}-${citySlug}` : batchPrefix;
      const nEl = root.querySelector('#ls-csv-niche');
      const bEl = root.querySelector('#ls-csv-batch');
      if (nEl) nEl.value = csvNicheOverride;
      if (bEl) bEl.value = csvBatchIdOverride;
      showToast(`Preset loaded: ${niche} (${csvBatchIdOverride})`);
    });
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
    store.update((s) => ({
      ...s,
      leadSorterQueue: s.leadSorterQueue.map((q) => ({
        ...q,
        selected: !q.isDuplicate && !q.isDncMatch && q.tier !== 'X',
      })),
    }));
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
    const defaultBatchId = String(csvBatchIdOverride || '').trim() || `batch_${today}_${slugNiche}`;

    const newContacts = chosen.map((q, idx) => {
      const rowBatch = q.batchId || defaultBatchId;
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
        tier: q.tier || '',
        digitalGapScore: Number(q.digitalGapScore) || 0,
        dealerBuyScore: q.dealerBuyScore ?? null,
        nicheGroup: q.nicheGroup || '',
        door: q.door || '',
        hook: q.hook || '',
        stockCount: q.stockCount ?? null,
        proposalRequestedAt: null,
        optedOut: false,
        saveDate: q.saveDate || today,
        stage: 'Uncontacted',
        stageChangedAt: nowIso,
        dealValueZar: 0,
        outboundCount: 0,
        leadOrigin: 'cold_outreach',
        batchId: rowBatch,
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
            text: `Lead Sorter saved ${newContacts.length} lead(s) in ${defaultBatchId} (Uncontacted).`,
          },
          ...(s.automationLog || []),
        ].slice(0, 40),
      }),
      { immediate: true }
    );
    showToast(`Saved ${newContacts.length} lead(s) in ${defaultBatchId}!`);
  });
}
