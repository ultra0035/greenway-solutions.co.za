// Lead Sorter Agent — 100+ TikTok/Facebook screenshot batch dropzone, URL scraper tab,
// live extraction progress, dedup flagging, side-by-side inspector, and 1-click Save to Contacts + Listener ON

import { esc, formatCompact, todayIso } from '../data.js';
import { extractLeadsFromBatch, scoreLead } from '../engine.js';
import { icon } from '../icons.js';
import { store, showToast, openModal } from '../store.js';

let isExtracting = false;
let extractProgress = { done: 0, total: 0 };

function readFileAsPreview(file) {
  return new Promise((resolve) => {
    if (!file.type.startsWith('image/') || file.size > 4_000_000) {
      return resolve(null);
    }
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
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

async function runExtractionBatch(rawInputs) {
  if (!rawInputs.length) return;
  isExtracting = true;
  extractProgress = { done: 0, total: rawInputs.length };
  store.emit();

  // Smooth chunked extraction animation so even 100 screenshots feel crisp & visible
  const chunkSize = Math.max(1, Math.ceil(rawInputs.length / 8));
  const collected = [];
  for (let i = 0; i < rawInputs.length; i += chunkSize) {
    const slice = rawInputs.slice(i, i + chunkSize);
    const extracted = extractLeadsFromBatch(slice, [...store.state.contacts, ...collected], i);
    collected.push(...extracted);
    extractProgress = { done: Math.min(rawInputs.length, i + slice.length), total: rawInputs.length };
    store.emit();
    await new Promise((r) => setTimeout(r, 95));
  }

  isExtracting = false;
  store.update((s) => ({
    ...s,
    leadSorterQueue: [...collected, ...(s.leadSorterQueue || [])],
  }));
  showToast(`Lead Sorter extracted ${collected.length} business profiles — ready for review`);
}

export function renderLeadSorter() {
  const queue = store.state.leadSorterQueue || [];
  const contacts = store.state.contacts || [];
  const tab = store.ui.leadSorterTab || 'screenshots';
  const cleanCount = queue.filter((q) => !q.isDuplicate).length;
  const dupCount = queue.filter((q) => q.isDuplicate).length;
  const hotCount = queue.filter((q) => q.heatScore === 'Hot').length;
  const selectedCount = queue.filter((q) => q.selected).length;
  const noWebQueue = queue.filter((q) => !q.website).length;
  const listeningCount = contacts.filter((c) => c.listeningEnabled).length;
  const ttSaved = contacts.filter((c) => c.platform === 'TikTok').length;
  const fbSaved = contacts.filter((c) => c.platform === 'Facebook').length;

  return `
    <div class="flex items-center justify-between flex-wrap gap-3 mb-4">
      <div>
        <h2 style="margin:0;font-size:21px;font-weight:750;letter-spacing:-0.025em">Lead Sorter Agent</h2>
        <p class="text-muted text-sm" style="margin:3px 0 0">Drop up to 100 TikTok & Facebook business profile screenshots — sorted into Contacts with Save Date & Read-Only Listener auto-enabled.</p>
      </div>
      <div class="tabs">
        <button class="tab-btn ${tab === 'screenshots' ? 'active' : ''}" data-ls-tab="screenshots">Screenshot Batch (100+)</button>
        <button class="tab-btn ${tab === 'scraper' ? 'active' : ''}" data-ls-tab="scraper">Profile URL Intake</button>
      </div>
    </div>

    <!-- Top KPI Metric Score Cards -->
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label"><span>Staged in Queue</span><span class="badge badge-brand">${cleanCount} clean</span></div>
        <div class="kpi-value">${queue.length}</div>
        <div class="kpi-meta">${dupCount} duplicate(s) auto-flagged</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Hot Opportunities</span><span class="badge badge-amber">High Signal</span></div>
        <div class="kpi-value">${hotCount}</div>
        <div class="kpi-meta">${noWebQueue} without a website in queue</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Total Saved Contacts</span><span class="badge badge-sky">CRM</span></div>
        <div class="kpi-value">${contacts.length}</div>
        <div class="kpi-meta">${ttSaved} TikTok · ${fbSaved} Facebook</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Active Listeners</span><span class="badge badge-brand">Read-Only</span></div>
        <div class="kpi-value">${listeningCount}</div>
        <div class="kpi-meta">Auto-armed when leads are saved</div>
      </div>
    </div>

    ${tab === 'screenshots' ? `
      <div class="card mb-4">
        <div class="dropzone" id="ls-dropzone">
          <input type="file" id="ls-file-input" accept="image/*" multiple style="display:none" />
          <div style="display:inline-flex;padding:11px;border-radius:12px;background:var(--brand-soft);color:var(--brand);margin-bottom:10px">
            ${icon('upload', 22)}
          </div>
          <div style="font-size:15.5px;font-weight:700">Drop TikTok / Facebook Business Profile Screenshots Here</div>
          <p class="text-muted text-sm" style="margin:5px auto 14px;max-width:560px">
            Upload 1 to 100+ screenshots at once. The agent extracts Name, Company, Industry, Phone, Email, Website, Likes, Followers, Bio signals & checks for duplicates automatically.
          </p>
          <div class="flex items-center justify-center flex-wrap gap-2">
            <button type="button" class="btn btn-primary" id="ls-choose-files">${icon('upload')} Select Screenshots</button>
            <button type="button" class="btn" id="ls-demo-12">${icon('sparkles')} Load 12 Sample Profiles</button>
            <button type="button" class="btn" id="ls-demo-100">${icon('zap')} Simulate 100-Screenshot Batch</button>
          </div>
        </div>

        ${isExtracting ? `
          <div class="mt-4" style="padding:12px 14px;border-radius:10px;background:var(--brand-soft);border:1px solid var(--brand-border)">
            <div class="flex items-center justify-between text-sm font-semibold mb-2">
              <span>⚡ Lead Sorter Agent extracting profile fields & deduplicating...</span>
              <span class="mono">${extractProgress.done} / ${extractProgress.total}</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width:${extractProgress.total ? Math.round((extractProgress.done / extractProgress.total) * 100) : 0}%"></div>
            </div>
          </div>
        ` : ''}
      </div>
    ` : `
      <div class="card mb-4">
        <div class="card-header">
          <div>
            <h3 class="card-title">TikTok / Facebook Business Profile URL Intake</h3>
            <p class="card-subtitle">Paste one profile URL or handle per line to extract into the exact same Staged Review Queue (live web scraping hooks into Phase 2).</p>
          </div>
          <span class="badge badge-sky">Phase 2 Live Scraper Ready</span>
        </div>
        <textarea class="textarea" id="ls-url-textarea" placeholder="https://www.tiktok.com/@kasiroast_za&#10;https://www.facebook.com/BolandBoreholeZA&#10;https://www.tiktok.com/@zarimodest_za"></textarea>
        <div class="flex justify-between items-center mt-3">
          <span class="text-xs text-muted">Supports TikTok & Facebook business pages only.</span>
          <button class="btn btn-primary" id="ls-run-urls">${icon('sparkles')} Extract Profile URLs</button>
        </div>
      </div>
    `}

    <div class="card">
      <div class="card-header flex-wrap">
        <div class="flex items-center gap-2 flex-wrap">
          <h3 class="card-title">Staged Review Queue</h3>
          <span class="badge">${queue.length} extracted</span>
          <span class="badge badge-brand">${cleanCount} clean</span>
          ${hotCount ? `<span class="badge badge-amber">${hotCount} Hot</span>` : ''}
          ${dupCount ? `<span class="badge badge-red">${dupCount} duplicates flagged</span>` : ''}
        </div>
        <div class="flex items-center gap-2 flex-wrap">
          <label class="flex items-center gap-2 text-xs text-secondary" style="cursor:pointer;padding:6px 10px;border-radius:8px;background:var(--bg-subtle);border:1px solid var(--border)">
            <input type="checkbox" id="ls-auto-listen" checked />
            <span>Auto-start Read-Only Listener & drop into 1st Outreach</span>
          </label>
          <button class="btn btn-sm" id="ls-clear-queue" ${queue.length ? '' : 'disabled'}>Clear Queue</button>
          <button class="btn btn-primary btn-sm" id="ls-approve-selected" ${selectedCount ? '' : 'disabled'}>
            ${icon('check')} Approve & Save (${selectedCount}) to Contacts
          </button>
        </div>
      </div>

      ${queue.length ? `
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th style="width:36px"><input type="checkbox" id="ls-toggle-all" ${selectedCount === queue.length ? 'checked' : ''} /></th>
                <th>Business & Contact</th>
                <th>Platform</th>
                <th>Industry</th>
                <th>Phone & Email</th>
                <th>Website</th>
                <th>Followers / Likes</th>
                <th>Lead Intel & Flags</th>
                <th>Save Date</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              ${queue.map((lead) => `
                <tr style="${lead.isDuplicate ? 'opacity:0.65' : ''}">
                  <td><input type="checkbox" class="ls-row-check" data-id="${esc(lead.id)}" ${lead.selected ? 'checked' : ''} /></td>
                  <td>
                    <div class="flex items-center gap-2">
                      <span class="font-semibold">${esc(lead.company)}</span>
                      <span class="badge ${lead.heatScore === 'Hot' ? 'badge-brand' : lead.heatScore === 'Warm' ? 'badge-amber' : ''}">${lead.heatScore}</span>
                      ${lead.isDuplicate ? `<span class="badge badge-red">Duplicate</span>` : ''}
                    </div>
                    <div class="text-xs text-muted">${esc(lead.name)} · ${esc(lead.handle || '')}</div>
                  </td>
                  <td><span class="badge ${lead.platform === 'TikTok' ? 'badge-sky' : ''}">${esc(lead.platform)}</span></td>
                  <td class="text-sm">${esc(lead.industry)}</td>
                  <td>
                    <div class="mono text-xs">${esc(lead.phone)}</div>
                    <div class="text-xs text-muted">${esc(lead.email)}</div>
                  </td>
                  <td class="text-xs">
                    ${lead.website ? `<a href="${esc(lead.website)}" target="_blank" style="color:var(--sage)">${esc(lead.website.replace(/^https?:\/\//, ''))}</a>` : `<span class="badge badge-amber">No Website</span>`}
                  </td>
                  <td class="mono text-xs">
                    <div>${formatCompact(lead.followers)} <span class="text-muted">fol</span></div>
                    <div class="text-muted">${formatCompact(lead.likes)} likes</div>
                  </td>
                  <td style="max-width:250px">
                    <div class="text-xs truncate" title="${esc(lead.extractedInfo)}">${esc(lead.extractedInfo)}</div>
                    <div class="flex flex-wrap gap-2 mt-2" style="gap:4px">
                      ${(lead.opportunityFlags || []).map((f) => `<span class="badge" style="font-size:10.5px">${esc(f)}</span>`).join('')}
                    </div>
                  </td>
                  <td class="mono text-xs text-muted">${esc(lead.saveDate)}</td>
                  <td>
                    <div class="flex gap-2">
                      <button class="btn btn-xs" data-ls-inspect="${esc(lead.id)}">Inspect / Edit</button>
                      <button class="btn btn-xs btn-ghost" data-ls-remove="${esc(lead.id)}" title="Remove">✕</button>
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : `
        <div style="text-align:center;padding:34px 16px" class="text-muted">
          No leads staged yet. Drop your TikTok or Facebook screenshots above — or click <strong>"Load 12 Sample Profiles"</strong> or <strong>"Simulate 100-Screenshot Batch"</strong> to test the full sorting pipeline.
        </div>
      `}
    </div>
  `;
}

function openInspectorModal(leadId) {
  const lead = (store.state.leadSorterQueue || []).find((l) => l.id === leadId);
  if (!lead) return;

  openModal({
    title: `Inspect & Edit Extracted Lead — ${esc(lead.company)}`,
    wide: true,
    bodyHtml: `
      <div class="grid-2" style="align-items:start">
        <div class="card card-tight" style="background:var(--bg-subtle)">
          <div class="flex items-center justify-between mb-3">
            <span class="badge ${lead.platform === 'TikTok' ? 'badge-sky' : ''}">${esc(lead.platform)} Screenshot</span>
            <span class="mono text-xs text-muted">Confidence ${lead.confidence || 94}%</span>
          </div>
          ${lead.previewDataUrl ? `
            <img src="${lead.previewDataUrl}" alt="${esc(lead.sourceScreenshotName)}" style="width:100%;max-height:360px;object-fit:contain;border-radius:8px;border:1px solid var(--border)" />
          ` : `
            <div style="padding:28px 18px;border-radius:10px;border:1px dashed var(--border-strong);background:var(--surface);text-align:center">
              <div class="badge badge-brand mb-3">${esc(lead.platform)} Business Profile</div>
              <div style="font-size:17px;font-weight:700">${esc(lead.company)}</div>
              <div class="text-muted text-sm">${esc(lead.handle || '')}</div>
              <div class="flex justify-between mt-4" style="max-width:220px;margin:14px auto;padding:10px;border-radius:8px;background:var(--bg-subtle)">
                <div><div class="mono font-bold">${formatCompact(lead.followers)}</div><div class="text-xs text-muted">Followers</div></div>
                <div><div class="mono font-bold">${formatCompact(lead.likes)}</div><div class="text-xs text-muted">Likes</div></div>
              </div>
              <div class="text-xs text-secondary" style="margin-top:10px">${esc(lead.extractedInfo)}</div>
              <div class="mono text-xs text-muted mt-3">Source: ${esc(lead.sourceScreenshotName || 'batch_capture.png')}</div>
            </div>
          `}
        </div>

        <form id="ls-edit-form" class="form-grid">
          <div class="field"><label>Contact Name</label><input class="input" name="name" value="${esc(lead.name)}" /></div>
          <div class="field"><label>Company</label><input class="input" name="company" value="${esc(lead.company)}" /></div>
          <div class="field"><label>Industry</label><input class="input" name="industry" value="${esc(lead.industry)}" /></div>
          <div class="field"><label>Platform</label>
            <select class="select" name="platform">
              <option ${lead.platform === 'TikTok' ? 'selected' : ''}>TikTok</option>
              <option ${lead.platform === 'Facebook' ? 'selected' : ''}>Facebook</option>
            </select>
          </div>
          <div class="field"><label>Phone (WhatsApp)</label><input class="input mono" name="phone" value="${esc(lead.phone)}" /></div>
          <div class="field"><label>Email</label><input class="input" name="email" value="${esc(lead.email)}" /></div>
          <div class="field span-2"><label>Website Link</label><input class="input" name="website" value="${esc(lead.website)}" placeholder="Leave blank if no website (auto-flagged as opportunity)" /></div>
          <div class="field"><label>Followers</label><input class="input mono" type="number" name="followers" value="${lead.followers}" /></div>
          <div class="field"><label>Likes</label><input class="input mono" type="number" name="likes" value="${lead.likes}" /></div>
          <div class="field"><label>Est. Deal Value (ZAR)</label><input class="input mono" type="number" name="dealValueZar" value="${lead.dealValueZar || 25000}" /></div>
          <div class="field"><label>Save Date</label><input class="input mono" type="date" name="saveDate" value="${esc(lead.saveDate)}" /></div>
          <div class="field span-2"><label>Important Extracted Lead Info</label><textarea class="textarea" name="extractedInfo">${esc(lead.extractedInfo)}</textarea></div>
        </form>
      </div>
    `,
    footerHtml: `
      <button class="btn" id="ls-modal-cancel">Cancel</button>
      <button class="btn btn-primary" id="ls-modal-save">Save Changes</button>
    `,
    onMount(modalRoot, close) {
      modalRoot.querySelector('#ls-modal-cancel')?.addEventListener('click', close);
      modalRoot.querySelector('#ls-modal-save')?.addEventListener('click', () => {
        const fd = new FormData(modalRoot.querySelector('#ls-edit-form'));
        const updatedFields = {
          name: String(fd.get('name') || '').trim(),
          company: String(fd.get('company') || '').trim(),
          industry: String(fd.get('industry') || '').trim(),
          platform: String(fd.get('platform') || 'TikTok'),
          phone: String(fd.get('phone') || '').trim(),
          email: String(fd.get('email') || '').trim(),
          website: String(fd.get('website') || '').trim(),
          followers: Number(fd.get('followers')) || 0,
          likes: Number(fd.get('likes')) || 0,
          dealValueZar: Number(fd.get('dealValueZar')) || 25000,
          saveDate: String(fd.get('saveDate') || todayIso()),
          extractedInfo: String(fd.get('extractedInfo') || '').trim(),
        };
        const scored = scoreLead(updatedFields);
        store.update((s) => ({
          ...s,
          leadSorterQueue: s.leadSorterQueue.map((item) =>
            item.id === leadId ? { ...item, ...updatedFields, ...scored } : item
          ),
        }));
        close();
        showToast(`Updated ${updatedFields.company}`);
      });
    },
  });
}

export function bindLeadSorter(root) {
  root.querySelectorAll('[data-ls-tab]').forEach((btn) => {
    btn.addEventListener('click', () => store.setUi({ leadSorterTab: btn.getAttribute('data-ls-tab') }));
  });

  const fileInput = root.querySelector('#ls-file-input');
  const dropzone = root.querySelector('#ls-dropzone');

  const handleFiles = async (fileList) => {
    const files = Array.from(fileList || []).slice(0, 150);
    if (!files.length) return;
    const inputs = await Promise.all(
      files.map(async (f, idx) => ({
        fileName: f.name,
        customFileHint: cleanCompanyHint(f.name),
        // Store visual previews for up to first 24 images in memory to keep browser snappy
        previewDataUrl: idx < 24 ? await readFileAsPreview(f) : null,
      }))
    );
    await runExtractionBatch(inputs);
  };

  root.querySelector('#ls-choose-files')?.addEventListener('click', (e) => {
    e.stopPropagation();
    fileInput?.click();
  });

  dropzone?.addEventListener('click', (e) => {
    if (e.target.closest('button')) return;
    fileInput?.click();
  });

  fileInput?.addEventListener('change', (e) => handleFiles(e.target.files));

  dropzone?.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('dragover');
  });
  dropzone?.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
  dropzone?.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    handleFiles(e.dataTransfer.files);
  });

  root.querySelector('#ls-demo-12')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const batch = Array.from({ length: 12 }, (_, i) => ({
      fileName: `business_profile_${String(i + 1).padStart(2, '0')}.png`,
    }));
    runExtractionBatch(batch);
  });

  root.querySelector('#ls-demo-100')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const batch = Array.from({ length: 100 }, (_, i) => ({
      fileName: `${i % 2 === 0 ? 'tiktok' : 'facebook'}_lead_${String(i + 1).padStart(3, '0')}.png`,
    }));
    runExtractionBatch(batch);
  });

  root.querySelector('#ls-run-urls')?.addEventListener('click', () => {
    const raw = root.querySelector('#ls-url-textarea')?.value || '';
    const lines = raw.split('\n').map((l) => l.trim()).filter(Boolean);
    if (!lines.length) {
      showToast('Paste at least one TikTok or Facebook profile URL');
      return;
    }
    const inputs = lines.map((line, i) => ({
      fileName: line.includes('facebook') ? `facebook_url_${i + 1}` : `tiktok_url_${i + 1}`,
      customFileHint: '',
    }));
    runExtractionBatch(inputs);
  });

  root.querySelector('#ls-toggle-all')?.addEventListener('change', (e) => {
    const checked = e.target.checked;
    store.update((s) => ({
      ...s,
      leadSorterQueue: s.leadSorterQueue.map((item) => ({ ...item, selected: checked })),
    }));
  });

  root.querySelectorAll('.ls-row-check').forEach((chk) => {
    chk.addEventListener('change', () => {
      const id = chk.getAttribute('data-id');
      store.update((s) => ({
        ...s,
        leadSorterQueue: s.leadSorterQueue.map((item) =>
          item.id === id ? { ...item, selected: chk.checked } : item
        ),
      }));
    });
  });

  root.querySelectorAll('[data-ls-inspect]').forEach((btn) => {
    btn.addEventListener('click', () => openInspectorModal(btn.getAttribute('data-ls-inspect')));
  });

  root.querySelectorAll('[data-ls-remove]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-ls-remove');
      store.update((s) => ({
        ...s,
        leadSorterQueue: s.leadSorterQueue.filter((item) => item.id !== id),
      }));
    });
  });

  root.querySelector('#ls-clear-queue')?.addEventListener('click', () => {
    store.update((s) => ({ ...s, leadSorterQueue: [] }));
    showToast('Cleared staged queue');
  });

  root.querySelector('#ls-approve-selected')?.addEventListener('click', () => {
    const autoListen = Boolean(root.querySelector('#ls-auto-listen')?.checked);
    const chosen = (store.state.leadSorterQueue || []).filter((item) => item.selected);
    if (!chosen.length) return;

    const saveDate = todayIso();
    const newContacts = chosen.map((lead, idx) => ({
      id: `c_${Date.now()}_${idx}`,
      name: lead.name,
      company: lead.company,
      industry: lead.industry,
      phone: lead.phone,
      email: lead.email,
      website: lead.website,
      platform: lead.platform,
      handle: lead.handle,
      likes: lead.likes,
      followers: lead.followers,
      extractedInfo: lead.extractedInfo,
      opportunityFlags: lead.opportunityFlags || [],
      heatScore: lead.heatScore || 'Warm',
      saveDate: lead.saveDate || saveDate,
      listeningEnabled: autoListen,
      listeningChannels: { whatsapp: true, email: true },
      stage: '1st Outreach',
      dealValueZar: 0,
      outboundCount: 0,
      unreadCount: 0,
      unreadWhatsapp: 0,
      unreadEmail: 0,
      sourceScreenshotName: lead.sourceScreenshotName,
      notes: lead.extractedInfo,
    }));

    const logEntry = {
      id: `al_${Date.now()}`,
      timestamp: new Date().toISOString(),
      text: `Lead Sorter saved ${newContacts.length} contact(s) on ${saveDate}${autoListen ? ' · Read-Only Listener ON' : ''}.`,
    };

    store.update((s) => ({
      ...s,
      contacts: [...newContacts, ...s.contacts],
      leadSorterQueue: s.leadSorterQueue.filter((item) => !item.selected),
      automationLog: [logEntry, ...(s.automationLog || [])].slice(0, 30),
    }));

    showToast(`Saved ${newContacts.length} leads to Contacts${autoListen ? ' & started Listener Watch!' : '!'}`);
  });
}
