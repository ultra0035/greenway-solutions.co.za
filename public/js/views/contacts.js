// Contacts CRM Directory — Full Add / Edit Contact (Secondary Phone, Email, TikTok & Facebook Handles) + Delete Synced to Supabase

import { esc, formatCompact, formatZar, daysSince, stageBadgeClass, PIPELINE_STAGES, todayIso } from '../data.js';
import { scoreLead } from '../engine.js';
import { icon } from '../icons.js';
import { store, showToast, openModal } from '../store.js';

let searchQ = '';
let platformFilter = 'All';
let stageFilter = 'All';

function deleteContactById(id) {
  const c = store.state.contacts.find((x) => x.id === id);
  store.update(
    (s) => ({
      ...s,
      contacts: s.contacts.filter((x) => x.id !== id),
      messages: s.messages.filter((m) => m.contactId !== id),
      meetings: s.meetings.filter((mt) => mt.contactId !== id),
    }),
    { immediate: true }
  );
  showToast(`Deleted ${c?.company || 'contact'} & synced to Supabase`);
}

export function renderContacts() {
  const all = store.state.contacts || [];
  const unsentIds = new Set(store.state.messages.filter((m) => m.status === 'unsent').map((m) => m.contactId));
  const filtered = all.filter((c) => {
    if (platformFilter !== 'All' && c.platform !== platformFilter) return false;
    if (stageFilter !== 'All' && c.stage !== stageFilter) return false;
    if (searchQ.trim()) {
      const q = searchQ.toLowerCase();
      const hay = `${c.name} ${c.company} ${c.industry} ${c.phone} ${c.secondaryPhone || ''} ${c.email} ${c.handle || ''} ${c.tiktokHandle || ''} ${c.facebookHandle || ''} ${c.extractedInfo || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const ttCount = all.filter((c) => c.platform === 'TikTok' || (c.tiktokHandle && c.tiktokHandle.trim())).length;
  const fbCount = all.filter((c) => c.platform === 'Facebook' || (c.facebookHandle && c.facebookHandle.trim())).length;
  const noWebCount = all.filter((c) => !c.website || !c.website.trim()).length;
  const hotCount = all.filter((c) => c.heatScore === 'Hot').length;

  return `
    <div class="flex items-center justify-between flex-wrap gap-3 mb-4">
      <div>
        <h2 style="margin:0;font-size:21px;font-weight:750;letter-spacing:-0.025em">Contacts CRM</h2>
        <p class="text-muted text-sm" style="margin:3px 0 0">${all.length} saved lead(s) · Click <strong>Edit</strong> on any contact to add a second number, email, TikTok or Facebook account.</p>
      </div>
      <div class="flex gap-2 flex-wrap">
        <button class="btn" id="contacts-export-csv" ${all.length ? '' : 'disabled'}>${icon('download')} Export CSV</button>
        <button class="btn btn-primary" id="contacts-add-btn">${icon('plus')} Add Contact</button>
      </div>
    </div>

    <!-- Top KPI Metric Score Cards -->
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label"><span>Total Contacts</span><span class="badge badge-brand">${hotCount} Hot</span></div>
        <div class="kpi-value">${all.length}</div>
        <div class="kpi-meta">Showing ${filtered.length} matching filters</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Platform Split</span><span class="badge badge-sky">Lead Sorter</span></div>
        <div class="kpi-value">${ttCount} <span class="text-muted" style="font-size:14px">TT</span> / ${fbCount} <span class="text-muted" style="font-size:14px">FB</span></div>
        <div class="kpi-meta">TikTok vs. Facebook leads</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>No-Website Leads</span><span class="badge badge-amber">Opportunity</span></div>
        <div class="kpi-value">${noWebCount}</div>
        <div class="kpi-meta">Zero web presence targets</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Unsent 4d Follow-Ups</span><span class="badge badge-amber">Action</span></div>
        <div class="kpi-value">${unsentIds.size}</div>
        <div class="kpi-meta">Auto-prepared after 4 days silent</div>
      </div>
    </div>

    <div class="card card-tight mb-4">
      <div class="flex items-center gap-3 flex-wrap">
        <input class="input" id="contacts-search" placeholder="Search name, company, phone, email, TikTok handle..." value="${esc(searchQ)}" style="max-width:340px" />
        <select class="select" id="contacts-platform" style="width:155px">
          <option value="All" ${platformFilter === 'All' ? 'selected' : ''}>All Platforms</option>
          <option value="TikTok" ${platformFilter === 'TikTok' ? 'selected' : ''}>TikTok</option>
          <option value="Facebook" ${platformFilter === 'Facebook' ? 'selected' : ''}>Facebook</option>
          <option value="Manual" ${platformFilter === 'Manual' ? 'selected' : ''}>Manual</option>
        </select>
        <select class="select" id="contacts-stage" style="width:185px">
          <option value="All" ${stageFilter === 'All' ? 'selected' : ''}>All Pipeline Stages</option>
          ${PIPELINE_STAGES.map((st) => `<option value="${esc(st)}" ${stageFilter === st ? 'selected' : ''}>${esc(st)}</option>`).join('')}
        </select>
        <span class="text-xs text-muted" style="margin-left:auto">Showing <strong>${filtered.length}</strong> of ${all.length}</span>
      </div>
    </div>

    ${filtered.length ? `
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Company & Contact</th>
              <th>Platform & Socials</th>
              <th>Phone(s) & Email</th>
              <th>Website</th>
              <th>Save Date</th>
              <th>Pipeline Stage</th>
              <th>Offer Value (ZAR)</th>
              <th>Follow-Up Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${filtered.map((c) => {
              const hasUnsent = unsentIds.has(c.id);
              const d = c.lastOutboundAt && (!c.lastInboundAt || c.lastInboundAt < c.lastOutboundAt) ? daysSince(c.lastOutboundAt) : null;
              const statusHtml = hasUnsent
                ? `<span class="badge badge-amber">UNSENT Draft</span>`
                : c.lastInboundAt && (!c.lastOutboundAt || c.lastInboundAt >= c.lastOutboundAt)
                  ? `<span class="badge badge-brand">Replied</span>`
                  : d !== null
                    ? `<span class="badge">${d}d since sent</span>`
                    : `<span class="text-xs text-muted">Not contacted</span>`;
              const tt = c.tiktokHandle || (c.platform === 'TikTok' ? c.handle : '');
              const fb = c.facebookHandle || (c.platform === 'Facebook' ? c.handle : '');
              return `
                <tr>
                  <td>
                    <div class="flex items-center gap-2">
                      <span class="font-semibold" style="cursor:pointer" data-edit-contact="${esc(c.id)}">${esc(c.company)}</span>
                      <span class="badge ${c.heatScore === 'Hot' ? 'badge-brand' : c.heatScore === 'Warm' ? 'badge-amber' : ''}">${esc(c.heatScore || 'Warm')}</span>
                    </div>
                    <div class="text-xs text-muted">${esc(c.name)} · ${esc(c.industry)}</div>
                  </td>
                  <td>
                    <div class="flex items-center gap-2 flex-wrap">
                      <span class="badge ${c.platform === 'TikTok' ? 'badge-sky' : ''}">${esc(c.platform)}</span>
                      ${tt ? `<span class="mono text-xs" style="color:var(--sky)">TT: ${esc(tt)}</span>` : ''}
                      ${fb ? `<span class="mono text-xs text-muted">FB: ${esc(fb)}</span>` : ''}
                    </div>
                    <div class="mono text-xs text-muted mt-2">${formatCompact(c.followers)} fol · ${formatCompact(c.likes)} likes</div>
                  </td>
                  <td>
                    <div class="mono text-xs">${esc(c.phone || '—')}</div>
                    ${c.secondaryPhone ? `<div class="mono text-xs text-secondary">Alt: ${esc(c.secondaryPhone)}</div>` : ''}
                    <div class="text-xs text-muted">${esc(c.email || '—')}</div>
                  </td>
                  <td class="text-xs">
                    ${c.website ? `<a href="${esc(c.website.startsWith('http') ? c.website : `https://${c.website}`)}" target="_blank" style="color:var(--sage)">${esc(c.website.replace(/^https?:\/\//, ''))}</a>` : `<span class="badge badge-amber">No Website</span>`}
                  </td>
                  <td class="mono text-xs">${esc(c.saveDate)}</td>
                  <td><span class="badge ${stageBadgeClass(c.stage)}">${esc(c.stage)}</span></td>
                  <td class="mono text-xs font-semibold">${c.dealValueZar > 0 ? formatZar(c.dealValueZar) : '<span class="text-muted" style="font-weight:400">TBD (Offer)</span>'}</td>
                  <td>${statusHtml}</td>
                  <td>
                    <div class="flex gap-2">
                      <button class="btn btn-xs" data-edit-contact="${esc(c.id)}">Edit</button>
                      <button class="btn btn-xs btn-primary" data-contact-inbox="${esc(c.id)}">Outreach</button>
                      <button class="btn btn-xs btn-danger" data-del-contact="${esc(c.id)}" title="Delete Contact">Delete</button>
                    </div>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    ` : `
      <div class="card" style="text-align:center;padding:42px 20px">
        <h3 style="margin:0 0 6px;font-size:17px">${all.length ? 'No Contacts Match Filters' : 'No Contacts Yet'}</h3>
        <p class="text-muted text-sm" style="margin:0 auto 16px;max-width:420px">
          ${all.length ? 'Adjust your search or filters above.' : 'Add your first lead manually or drop TikTok/Facebook business profile screenshots into Lead Sorter Agent.'}
        </p>
        <div class="flex justify-center gap-2" style="justify-content:center">
          <button class="btn btn-primary" id="contacts-empty-add">${icon('plus')} Add First Contact</button>
          <button class="btn" data-go="lead-sorter">${icon('sparkles')} Open Lead Sorter</button>
        </div>
      </div>
    `}
  `;
}

export function openContactModal(existing = null) {
  const isEdit = Boolean(existing);
  const c = existing || {
    name: '',
    company: '',
    industry: '',
    platform: 'TikTok',
    phone: '',
    secondaryPhone: '',
    email: '',
    website: '',
    tiktokHandle: '',
    facebookHandle: '',
    handle: '',
    followers: 0,
    likes: 0,
    stage: '1st Outreach',
    dealValueZar: 0,
    extractedInfo: '',
  };

  openModal({
    title: isEdit ? `Edit Contact — ${esc(c.company || c.name)}` : 'Add New Contact',
    wide: true,
    bodyHtml: `
      <form id="contact-editor-form" class="form-grid">
        <div class="field"><label>Contact Name *</label><input class="input" name="name" value="${esc(c.name)}" required placeholder="e.g. Lerato Maseko" /></div>
        <div class="field"><label>Company *</label><input class="input" name="company" value="${esc(c.company)}" required placeholder="e.g. Jozi Bloom Florists" /></div>
        <div class="field"><label>Industry</label><input class="input" name="industry" value="${esc(c.industry)}" placeholder="e.g. E-Commerce / Retail" /></div>
        <div class="field"><label>Primary Source Platform</label>
          <select class="select" name="platform">
            ${['TikTok', 'Facebook', 'Manual'].map((p) => `<option ${c.platform === p ? 'selected' : ''}>${p}</option>`).join('')}
          </select>
        </div>

        <div class="field"><label>Primary Phone / WhatsApp</label><input class="input mono" name="phone" value="${esc(c.phone)}" placeholder="+27 82 000 0000" /></div>
        <div class="field"><label>Second Phone / Alt Number</label><input class="input mono" name="secondaryPhone" value="${esc(c.secondaryPhone || '')}" placeholder="+27 71 000 0000 (optional)" /></div>

        <div class="field"><label>Email Address</label><input class="input" name="email" value="${esc(c.email)}" placeholder="name@company.co.za" /></div>
        <div class="field"><label>Website Link</label><input class="input" name="website" value="${esc(c.website)}" placeholder="https://... (leave blank if none)" /></div>

        <div class="field"><label>TikTok Account / Handle</label><input class="input mono" name="tiktokHandle" value="${esc(c.tiktokHandle || (c.platform === 'TikTok' ? c.handle : ''))}" placeholder="@business_tiktok or URL" /></div>
        <div class="field"><label>Facebook Page / Handle</label><input class="input mono" name="facebookHandle" value="${esc(c.facebookHandle || (c.platform === 'Facebook' ? c.handle : ''))}" placeholder="BusinessPageZA or URL" /></div>

        <div class="field"><label>Followers</label><input class="input mono" type="number" name="followers" value="${Number(c.followers) || 0}" /></div>
        <div class="field"><label>Likes</label><input class="input mono" type="number" name="likes" value="${Number(c.likes) || 0}" /></div>

        ${isEdit ? `
          <div class="field"><label>Pipeline Stage</label>
            <select class="select" name="stage">
              ${PIPELINE_STAGES.map((st) => `<option value="${esc(st)}" ${c.stage === st ? 'selected' : ''}>${esc(st)}</option>`).join('')}
            </select>
          </div>
          <div class="field"><label>Offer Value (ZAR · Offer Stage+)</label><input class="input mono" type="number" name="dealValueZar" value="${Number(c.dealValueZar) || 0}" /></div>
        ` : ''}

        <div class="field span-2"><label>Important Lead Info / Notes</label><textarea class="textarea" name="extractedInfo" placeholder="Key observations, social links, follow-up notes...">${esc(c.extractedInfo || c.notes || '')}</textarea></div>
      </form>
    `,
    footerHtml: `
      ${isEdit ? `<button class="btn btn-danger btn-sm" id="ce-delete" style="margin-right:auto">Delete Contact</button>` : ''}
      <button class="btn" id="ce-cancel">Cancel</button>
      <button class="btn btn-primary" id="ce-save">${isEdit ? 'Save Changes' : 'Save Contact'}</button>
    `,
    onMount(modalRoot, close) {
      modalRoot.querySelector('#ce-cancel')?.addEventListener('click', close);
      modalRoot.querySelector('#ce-delete')?.addEventListener('click', () => {
        deleteContactById(c.id);
        close();
      });
      modalRoot.querySelector('#ce-save')?.addEventListener('click', () => {
        const form = modalRoot.querySelector('#contact-editor-form');
        if (!form.reportValidity()) return;
        const fd = new FormData(form);
        const platform = String(fd.get('platform') || 'Manual');
        const tiktokHandle = String(fd.get('tiktokHandle') || '').trim();
        const facebookHandle = String(fd.get('facebookHandle') || '').trim();
        const primaryHandle = platform === 'TikTok' ? (tiktokHandle || facebookHandle) : platform === 'Facebook' ? (facebookHandle || tiktokHandle) : (tiktokHandle || facebookHandle);
        const info = String(fd.get('extractedInfo') || '').trim();

        const fields = {
          name: String(fd.get('name')).trim(),
          company: String(fd.get('company')).trim(),
          industry: String(fd.get('industry') || 'General').trim(),
          platform,
          phone: String(fd.get('phone') || '').trim(),
          secondaryPhone: String(fd.get('secondaryPhone') || '').trim(),
          email: String(fd.get('email') || '').trim(),
          website: String(fd.get('website') || '').trim(),
          tiktokHandle,
          facebookHandle,
          handle: primaryHandle,
          followers: Number(fd.get('followers')) || 0,
          likes: Number(fd.get('likes')) || 0,
          extractedInfo: info,
          notes: info,
        };

        if (isEdit) {
          const updatedBase = {
            ...c,
            ...fields,
            stage: String(fd.get('stage') || c.stage),
            dealValueZar: Math.max(0, Number(fd.get('dealValueZar')) || 0),
          };
          const scored = scoreLead(updatedBase);
          store.update((s) => ({
            ...s,
            contacts: s.contacts.map((x) => (x.id === c.id ? { ...updatedBase, ...scored } : x)),
          }));
          close();
          showToast(`Updated ${fields.company}`);
        } else {
          const draft = {
            id: `c_${Date.now()}`,
            ...fields,
            dealValueZar: 0,
            saveDate: todayIso(),
            stage: '1st Outreach',
            outboundCount: 0,
          };
          const scored = scoreLead(draft);
          store.update((s) => ({ ...s, contacts: [{ ...draft, ...scored }, ...s.contacts] }));
          close();
          showToast(`Saved ${draft.company} to Contacts (1st Outreach)`);
        }
      });
    },
  });
}

export function bindContacts(root) {
  root.querySelectorAll('[data-go]').forEach((btn) => {
    btn.addEventListener('click', () => store.navigate(btn.getAttribute('data-go')));
  });
  root.querySelector('#contacts-search')?.addEventListener('input', (e) => {
    searchQ = e.target.value;
    store.emit();
    const el = document.querySelector('#contacts-search');
    if (el) {
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    }
  });
  root.querySelector('#contacts-platform')?.addEventListener('change', (e) => {
    platformFilter = e.target.value;
    store.emit();
  });
  root.querySelector('#contacts-stage')?.addEventListener('change', (e) => {
    stageFilter = e.target.value;
    store.emit();
  });
  root.querySelector('#contacts-add-btn')?.addEventListener('click', () => openContactModal(null));
  root.querySelector('#contacts-empty-add')?.addEventListener('click', () => openContactModal(null));

  root.querySelectorAll('[data-edit-contact]').forEach((el) => {
    el.addEventListener('click', () => {
      const id = el.getAttribute('data-edit-contact');
      const contact = store.state.contacts.find((c) => c.id === id);
      if (contact) openContactModal(contact);
    });
  });

  root.querySelectorAll('[data-contact-inbox]').forEach((btn) => {
    btn.addEventListener('click', () => store.navigate('inbox', { inboxContactId: btn.getAttribute('data-contact-inbox') }));
  });

  root.querySelectorAll('[data-del-contact]').forEach((btn) => {
    btn.addEventListener('click', () => deleteContactById(btn.getAttribute('data-del-contact')));
  });

  root.querySelector('#contacts-export-csv')?.addEventListener('click', () => {
    const headers = ['Company', 'Name', 'Industry', 'Platform', 'Phone', 'Second Phone', 'Email', 'TikTok', 'Facebook', 'Website', 'Followers', 'Likes', 'Save Date', 'Stage', 'Offer Value ZAR'];
    const rows = store.state.contacts.map((c) => [
      c.company, c.name, c.industry, c.platform, c.phone, c.secondaryPhone || '', c.email, c.tiktokHandle || '', c.facebookHandle || '', c.website, c.followers, c.likes, c.saveDate, c.stage, c.dealValueZar,
    ]);
    const csv = [headers, ...rows].map((r) => r.map((v) => `"${String(v ?? '').replaceAll('"', '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `greenway-bos-contacts-${todayIso()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported Contacts CSV');
  });
}
