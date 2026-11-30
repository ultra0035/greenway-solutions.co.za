// Lead Sorter Agent — Real OpenAI GPT Vision Batch OCR for TikTok / Facebook Business Profile Screenshots
// Compresses screenshots client-side via Canvas -> sends batches to POST /api/agent/sort-leads (OpenAI GPT Vision)
// Deduplicates against Contacts, scores leads (Hot/Warm/Cold + No Website flags), and saves with Save Date.

import { esc, formatCompact, todayIso } from '../data.js';
import { extractLeadsFromBatch, findDuplicateContact, scoreLead } from '../engine.js';
import { icon } from '../icons.js';
import { store, showToast, openModal } from '../store.js';

let isExtracting = false;
let extractProgress = { done: 0, total: 0, modeLabel: 'OpenAI GPT Vision' };
let lastGptWarning = '';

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

async function runGptVisionBatch(files) {
  if (!files.length) return;
  isExtracting = true;
  lastGptWarning = '';
  extractProgress = { done: 0, total: files.length, modeLabel: 'Compressing & sending to OpenAI GPT Vision' };
  store.emit();

  const existingPlusBatch = [...(store.state.contacts || [])];
  const collected = [];
  const saveDate = todayIso();
  const batchSize = 3; // 3 screenshots per parallel Vercel invocation (fast & safely under 4.5MB body limit)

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
                dealValueZar: 0,
                isDuplicate: Boolean(dup),
                duplicateOfId: dup ? dup.id : null,
                selected: !dup,
                extractedBy: `OpenAI ${payload.model || 'GPT Vision'}`,
              };
              collected.push(item);
              existingPlusBatch.push(item);
            } else {
              // Individual image error fallback — still stage screenshot for manual edit
              const fallback = extractLeadsFromBatch(
                [{ fileName: src.fileName, customFileHint: src.customFileHint || src.fileName, previewDataUrl: src.dataUrl }],
                existingPlusBatch,
                i + idx
              )[0];
              fallback.extractedInfo = `GPT Vision note: ${entry.error || 'Could not read image'} — click Inspect / Edit.`;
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
      // Graceful fallback when OPENAI_API_KEY is not configured yet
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
  const tab = store.ui.leadSorterTab || 'screenshots';
  const cleanCount = queue.filter((q) => !q.isDuplicate).length;
  const dupCount = queue.filter((q) => q.isDuplicate).length;
  const hotCount = queue.filter((q) => q.heatScore === 'Hot').length;
  const selectedCount = queue.filter((q) => q.selected).length;
  const noWebQueue = queue.filter((q) => !q.website).length;
  const ttSaved = contacts.filter((c) => c.platform === 'TikTok').length;
  const fbSaved = contacts.filter((c) => c.platform === 'Facebook').length;

  return `
    <div class="flex items-center justify-between flex-wrap gap-3 mb-4">
      <div>
        <h2 style="margin:0;font-size:21px;font-weight:750;letter-spacing:-0.025em">Lead Sorter Agent (OpenAI GPT Vision)</h2>
        <p class="text-muted text-sm" style="margin:3px 0 0">Drop up to 100 TikTok & Facebook business profile screenshots — GPT Vision extracts every field, flags duplicates & saves with Save Date.</p>
      </div>
      <div class="tabs">
        <button class="tab-btn ${tab === 'screenshots' ? 'active' : ''}" data-ls-tab="screenshots">GPT Vision Screenshots (100+)</button>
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
        <div class="kpi-label"><span>Vision AI Engine</span><span class="badge badge-brand">OpenAI GPT</span></div>
        <div class="kpi-value" style="font-size:19px">GPT Vision</div>
        <div class="kpi-meta">Reads screenshots via /api/agent/sort-leads</div>
      </div>
    </div>

    ${lastGptWarning ? `
      <div class="card card-tight mb-4" style="background:var(--amber-soft);border-color:rgba(245,158,11,0.38)">
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <div class="text-xs">
            <strong style="color:var(--amber)">OpenAI GPT Setup Needed:</strong> ${esc(lastGptWarning)}
          </div>
          <button class="btn btn-xs" data-go="settings">View Setup in Settings →</button>
        </div>
      </div>
    ` : ''}

    ${tab === 'screenshots' ? `
      <div class="card mb-4">
        <div class="dropzone" id="ls-dropzone">
          <input type="file" id="ls-file-input" accept="image/*" multiple style="display:none" />
          <div style="display:inline-flex;padding:11px;border-radius:12px;background:var(--brand-soft);color:var(--brand);margin-bottom:10px">
            ${icon('upload', 22)}
          </div>
          <div style="font-size:15.5px;font-weight:700">Drop TikTok / Facebook Business Profile Screenshots Here</div>
          <p class="text-muted text-sm" style="margin:5px auto 14px;max-width:580px">
            Upload 1 to 100+ screenshots at once. Screenshots are auto-compressed and analyzed by <strong>OpenAI GPT Vision</strong> to extract Name, Company, Industry, Phone, Email, Website, Likes, Followers & key signals.
          </p>
          <div class="flex items-center justify-center flex-wrap gap-2">
            <button type="button" class="btn btn-primary" id="ls-choose-files">${icon('upload')} Select Screenshots for GPT Vision</button>
          </div>
        </div>

        ${isExtracting ? `
          <div class="mt-4" style="padding:12px 14px;border-radius:10px;background:var(--brand-soft);border:1px solid var(--brand-border)">
            <div class="flex items-center justify-between text-sm font-semibold mb-2">
              <span>⚡ ${esc(extractProgress.modeLabel)}...</span>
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
            <p class="card-subtitle">Paste one profile URL or handle per line to stage into the review table below.</p>
          </div>
        </div>
        <textarea class="textarea" id="ls-url-textarea" placeholder="https://www.tiktok.com/@business_handle&#10;https://www.facebook.com/BusinessPage"></textarea>
        <div class="flex justify-between items-center mt-3">
          <span class="text-xs text-muted">Supports TikTok & Facebook business profiles.</span>
          <button class="btn btn-primary" id="ls-run-urls">${icon('sparkles')} Stage Profile URLs</button>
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
                    <div class="flex items-center gap-2 flex-wrap">
                      <span class="font-semibold">${esc(lead.company)}</span>
                      <span class="badge ${lead.heatScore === 'Hot' ? 'badge-brand' : lead.heatScore === 'Warm' ? 'badge-amber' : ''}">${lead.heatScore}</span>
                      ${lead.extractedBy ? `<span class="badge badge-sky" style="font-size:10px">GPT</span>` : ''}
                      ${lead.isDuplicate ? `<span class="badge badge-red">Duplicate</span>` : ''}
                    </div>
                    <div class="text-xs text-muted">${esc(lead.name || 'No owner name')} ${lead.handle ? `· ${esc(lead.handle)}` : ''}</div>
                  </td>
                  <td><span class="badge ${lead.platform === 'TikTok' ? 'badge-sky' : ''}">${esc(lead.platform)}</span></td>
                  <td class="text-sm">${esc(lead.industry)}</td>
                  <td>
                    <div class="mono text-xs">${esc(lead.phone || '—')}</div>
                    <div class="text-xs text-muted">${esc(lead.email || '—')}</div>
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
                    <div class="flex flex-wrap mt-2" style="gap:4px">
                      ${(lead.opportunityFlags || []).map((f) => `<span class="badge" style="font-size:10.5px">${esc(f)}</span>`).join('')}
                    </div>
                  </td>
                  <td class="mono text-xs text-muted">${esc(lead.saveDate)}</td>
                  <td>
                    <div class="flex gap-2">
                      <button class="btn btn-xs" data-ls-inspect="${esc(lead.id)}">Inspect / Edit</button>
                      <button class="btn btn-xs btn-ghost" data-ls-remove="${esc(lead.id)}">✕</button>
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : `
        <div style="text-align:center;padding:34px 16px" class="text-muted text-sm">
          No screenshots staged yet. Drop your TikTok or Facebook business profile screenshots above — OpenAI GPT Vision will extract and sort every lead automatically.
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
            <span class="mono text-xs text-muted">Confidence ${lead.confidence || 90}%</span>
          </div>
          ${lead.previewDataUrl ? `
            <img src="${lead.previewDataUrl}" alt="${esc(lead.sourceScreenshotName)}" style="width:100%;max-height:380px;object-fit:contain;border-radius:8px;border:1px solid var(--border)" />
          ` : `
            <div style="padding:28px 18px;border-radius:10px;border:1px dashed var(--border-strong);background:var(--surface);text-align:center">
              <div class="badge badge-brand mb-3">${esc(lead.platform)} Business Profile</div>
              <div style="font-size:17px;font-weight:700">${esc(lead.company)}</div>
              <div class="text-muted text-sm">${esc(lead.handle || '')}</div>
              <div class="mono text-xs text-muted mt-3">Source: ${esc(lead.sourceScreenshotName || 'upload.jpg')}</div>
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
          <div class="field span-2"><label>Website Link</label><input class="input" name="website" value="${esc(lead.website)}" placeholder="Leave blank if no website" /></div>
          <div class="field"><label>Followers</label><input class="input mono" type="number" name="followers" value="${lead.followers}" /></div>
          <div class="field"><label>Likes</label><input class="input mono" type="number" name="likes" value="${lead.likes}" /></div>
          <div class="field span-2"><label>Save Date</label><input class="input mono" type="date" name="saveDate" value="${esc(lead.saveDate)}" /></div>
          <div class="field span-2"><label>Extracted Lead Info</label><textarea class="textarea" name="extractedInfo">${esc(lead.extractedInfo)}</textarea></div>
        </form>
      </div>
    `,
    footerHtml: `<button class="btn" id="ls-modal-cancel">Cancel</button><button class="btn btn-primary" id="ls-modal-save">Save Changes</button>`,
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
  root.querySelectorAll('[data-go]').forEach((btn) => {
    btn.addEventListener('click', () => store.navigate(btn.getAttribute('data-go')));
  });

  root.querySelectorAll('[data-ls-tab]').forEach((btn) => {
    btn.addEventListener('click', () => store.setUi({ leadSorterTab: btn.getAttribute('data-ls-tab') }));
  });

  const fileInput = root.querySelector('#ls-file-input');
  const dropzone = root.querySelector('#ls-dropzone');

  const handleFiles = async (fileList) => {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/')).slice(0, 120);
    if (!files.length) {
      showToast('Select PNG, JPG, or WEBP screenshot images');
      return;
    }
    await runGptVisionBatch(files);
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
  dropzone?.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('dragover'); });
  dropzone?.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
  dropzone?.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    handleFiles(e.dataTransfer.files);
  });

  root.querySelector('#ls-run-urls')?.addEventListener('click', () => {
    const raw = root.querySelector('#ls-url-textarea')?.value || '';
    const lines = raw.split('\n').map((l) => l.trim()).filter(Boolean);
    if (!lines.length) {
      showToast('Paste at least one TikTok or Facebook profile URL');
      return;
    }
    const staged = lines.map((line, idx) => {
      const isFb = line.toLowerCase().includes('facebook');
      const handle = line.split('/').filter(Boolean).pop() || line;
      const draft = {
        id: `ext_${Date.now()}_${idx}`,
        sourceScreenshotName: line,
        platform: isFb ? 'Facebook' : 'TikTok',
        handle,
        name: '',
        company: handle.replace(/^@/, '').replace(/[_-]+/g, ' '),
        industry: 'General',
        phone: '',
        email: '',
        website: '',
        likes: 0,
        followers: 0,
        extractedInfo: `Profile URL queued: ${line}`,
        saveDate: todayIso(),
        confidence: 70,
        dealValueZar: 0,
      };
      const scored = scoreLead(draft);
      const dup = findDuplicateContact(draft, store.state.contacts);
      return { ...draft, ...scored, isDuplicate: Boolean(dup), selected: !dup };
    });
    store.update((s) => ({ ...s, leadSorterQueue: [...staged, ...(s.leadSorterQueue || [])] }));
    showToast(`Staged ${staged.length} profile URL(s)`);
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
        leadSorterQueue: s.leadSorterQueue.map((item) => (item.id === id ? { ...item, selected: chk.checked } : item)),
      }));
    });
  });

  root.querySelectorAll('[data-ls-inspect]').forEach((btn) => {
    btn.addEventListener('click', () => openInspectorModal(btn.getAttribute('data-ls-inspect')));
  });

  root.querySelectorAll('[data-ls-remove]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-ls-remove');
      store.update((s) => ({ ...s, leadSorterQueue: s.leadSorterQueue.filter((item) => item.id !== id) }));
    });
  });

  root.querySelector('#ls-clear-queue')?.addEventListener('click', () => {
    store.update((s) => ({ ...s, leadSorterQueue: [] }));
    showToast('Cleared staged queue');
  });

  root.querySelector('#ls-approve-selected')?.addEventListener('click', () => {
    const chosen = (store.state.leadSorterQueue || []).filter((item) => item.selected);
    if (!chosen.length) return;
    const saveDate = todayIso();
    const newContacts = chosen.map((lead, idx) => ({
      id: `c_${Date.now()}_${idx}`,
      name: lead.name || lead.company,
      company: lead.company,
      industry: lead.industry || 'General',
      phone: lead.phone || '',
      email: lead.email || '',
      website: lead.website || '',
      platform: lead.platform,
      handle: lead.handle || '',
      likes: lead.likes || 0,
      followers: lead.followers || 0,
      extractedInfo: lead.extractedInfo || '',
      opportunityFlags: lead.opportunityFlags || [],
      heatScore: lead.heatScore || 'Warm',
      saveDate: lead.saveDate || saveDate,
      stage: '1st Outreach',
      dealValueZar: 0,
      outboundCount: 0,
      sourceScreenshotName: lead.sourceScreenshotName,
      notes: lead.extractedInfo || '',
    }));

    store.update((s) => ({
      ...s,
      contacts: [...newContacts, ...s.contacts],
      leadSorterQueue: s.leadSorterQueue.filter((item) => !item.selected),
      automationLog: [
        { id: `al_${Date.now()}`, timestamp: new Date().toISOString(), text: `Lead Sorter saved ${newContacts.length} contact(s) on ${saveDate}.` },
        ...(s.automationLog || []),
      ].slice(0, 40),
    }));
    showToast(`Saved ${newContacts.length} lead(s) to Contacts!`);
  });
}
