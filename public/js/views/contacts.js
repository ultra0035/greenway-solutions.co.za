// Contacts Directory — Searchable CRM table with Save Date, Likes/Followers, Listener Watch Toggle, CSV Export

import { esc, formatCompact, formatZar, stageBadgeClass, PIPELINE_STAGES, todayIso } from '../data.js';
import { scoreLead } from '../engine.js';
import { icon } from '../icons.js';
import { store, showToast, openModal } from '../store.js';

let searchQ = '';
let platformFilter = 'All';
let stageFilter = 'All';

export function renderContacts() {
  const all = store.state.contacts || [];
  const filtered = all.filter((c) => {
    if (platformFilter !== 'All' && c.platform !== platformFilter) return false;
    if (stageFilter !== 'All' && c.stage !== stageFilter) return false;
    if (searchQ.trim()) {
      const q = searchQ.toLowerCase();
      const hay = `${c.name} ${c.company} ${c.industry} ${c.phone} ${c.email} ${c.handle || ''} ${c.extractedInfo || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const ttCount = all.filter((c) => c.platform === 'TikTok').length;
  const fbCount = all.filter((c) => c.platform === 'Facebook').length;
  const noWebCount = all.filter((c) => !c.website || !c.website.trim()).length;
  const listenCount = all.filter((c) => c.listeningEnabled).length;
  const listenPct = all.length ? Math.round((listenCount / all.length) * 100) : 0;
  const hotCount = all.filter((c) => c.heatScore === 'Hot').length;

  return `
    <div class="flex items-center justify-between flex-wrap gap-3 mb-4">
      <div>
        <h2 style="margin:0;font-size:21px;font-weight:750;letter-spacing:-0.025em">Contacts CRM</h2>
        <p class="text-muted text-sm" style="margin:3px 0 0">${all.length} saved leads & contacts · Tracking Save Date, social metrics, and active Read-Only Listener watch.</p>
      </div>
      <div class="flex gap-2 flex-wrap">
        <button class="btn" id="contacts-export-csv">${icon('download')} Export CSV</button>
        <button class="btn btn-primary" id="contacts-add-btn">${icon('plus')} Add Contact</button>
      </div>
    </div>

    <!-- Top KPI Metric Score Cards -->
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label"><span>Total Contacts</span><span class="badge badge-brand">${hotCount} Hot</span></div>
        <div class="kpi-value">${all.length}</div>
        <div class="kpi-meta">Showing ${filtered.length} matching current filters</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Platform Split</span><span class="badge badge-sky">Lead Sorter</span></div>
        <div class="kpi-value">${ttCount} <span class="text-muted" style="font-size:14px">TT</span> / ${fbCount} <span class="text-muted" style="font-size:14px">FB</span></div>
        <div class="kpi-meta">TikTok vs. Facebook business profiles</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>No-Website Leads</span><span class="badge badge-amber">Opportunity</span></div>
        <div class="kpi-value">${noWebCount}</div>
        <div class="kpi-meta">Prime targets with zero web presence</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Listener Watch Active</span><span class="badge badge-brand">${listenPct}%</span></div>
        <div class="kpi-value">${listenCount}</div>
        <div class="kpi-meta">Tracking outbound & inbound events</div>
      </div>
    </div>

    <div class="card card-tight mb-4">
      <div class="flex items-center gap-3 flex-wrap">
        <input class="input" id="contacts-search" placeholder="Search name, company, industry, phone, email..." value="${esc(searchQ)}" style="max-width:340px" />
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

    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>Company & Contact</th>
            <th>Platform & Metrics</th>
            <th>Phone & Email</th>
            <th>Website</th>
            <th>Save Date</th>
            <th>Pipeline Stage</th>
            <th>Offer Value (ZAR)</th>
            <th>Listener</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          ${filtered.map((c) => `
            <tr>
              <td>
                <div class="flex items-center gap-2">
                  <span class="font-semibold">${esc(c.company)}</span>
                  <span class="badge ${c.heatScore === 'Hot' ? 'badge-brand' : c.heatScore === 'Warm' ? 'badge-amber' : ''}">${esc(c.heatScore || 'Warm')}</span>
                </div>
                <div class="text-xs text-muted">${esc(c.name)} · ${esc(c.industry)}</div>
              </td>
              <td>
                <span class="badge ${c.platform === 'TikTok' ? 'badge-sky' : ''}">${esc(c.platform)}</span>
                <div class="mono text-xs text-muted mt-2">${formatCompact(c.followers)} fol · ${formatCompact(c.likes)} likes</div>
              </td>
              <td>
                <div class="mono text-xs">${esc(c.phone)}</div>
                <div class="text-xs text-muted">${esc(c.email)}</div>
              </td>
              <td class="text-xs">
                ${c.website ? `<a href="${esc(c.website)}" target="_blank" style="color:var(--sage)">${esc(c.website.replace(/^https?:\/\//, ''))}</a>` : `<span class="badge badge-amber">No Website</span>`}
              </td>
              <td class="mono text-xs">${esc(c.saveDate)}</td>
              <td><span class="badge ${stageBadgeClass(c.stage)}">${esc(c.stage)}</span></td>
              <td class="mono text-xs font-semibold">${c.dealValueZar > 0 ? formatZar(c.dealValueZar) : '<span class="text-muted" style="font-weight:400">TBD (Offer)</span>'}</td>
              <td>
                <button class="btn btn-xs ${c.listeningEnabled ? 'btn-primary' : ''}" data-toggle-listen="${esc(c.id)}">
                  ${c.listeningEnabled ? 'ON' : 'OFF'}
                </button>
              </td>
              <td>
                <div class="flex gap-2">
                  <button class="btn btn-xs" data-contact-inbox="${esc(c.id)}">Inbox & 3 Replies</button>
                </div>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function openAddContactModal() {
  openModal({
    title: 'Add New Contact Manually',
    bodyHtml: `
      <form id="add-contact-form" class="form-grid">
        <div class="field"><label>Contact Name *</label><input class="input" name="name" required placeholder="e.g. Lerato Maseko" /></div>
        <div class="field"><label>Company *</label><input class="input" name="company" required placeholder="e.g. Jozi Bloom Florists" /></div>
        <div class="field"><label>Industry</label><input class="input" name="industry" placeholder="e.g. E-Commerce / Retail" /></div>
        <div class="field"><label>Source Platform</label>
          <select class="select" name="platform"><option>TikTok</option><option>Facebook</option><option>Manual</option></select>
        </div>
        <div class="field"><label>Phone (WhatsApp)</label><input class="input mono" name="phone" placeholder="+27 82 000 0000" /></div>
        <div class="field"><label>Email</label><input class="input" name="email" placeholder="name@company.co.za" /></div>
        <div class="field span-2"><label>Website Link</label><input class="input" name="website" placeholder="https://... (leave blank if no website)" /></div>
        <div class="field"><label>Followers</label><input class="input mono" type="number" name="followers" value="0" /></div>
        <div class="field"><label>Likes</label><input class="input mono" type="number" name="likes" value="0" /></div>
        <div class="field span-2"><label>Important Lead Info / Notes</label><textarea class="textarea" name="extractedInfo" placeholder="Key profile observations, pain points, opportunities... (Offer deal value will be set when lead reaches Offer stage)"></textarea></div>
      </form>
    `,
    footerHtml: `<button class="btn" id="ac-cancel">Cancel</button><button class="btn btn-primary" id="ac-save">Save Contact & Start Listening</button>`,
    onMount(modalRoot, close) {
      modalRoot.querySelector('#ac-cancel')?.addEventListener('click', close);
      modalRoot.querySelector('#ac-save')?.addEventListener('click', () => {
        const form = modalRoot.querySelector('#add-contact-form');
        if (!form.reportValidity()) return;
        const fd = new FormData(form);
        const draft = {
          id: `c_${Date.now()}`,
          name: String(fd.get('name')).trim(),
          company: String(fd.get('company')).trim(),
          industry: String(fd.get('industry') || 'General').trim(),
          platform: String(fd.get('platform') || 'Manual'),
          phone: String(fd.get('phone') || '').trim(),
          email: String(fd.get('email') || '').trim(),
          website: String(fd.get('website') || '').trim(),
          dealValueZar: 0,
          followers: Number(fd.get('followers')) || 0,
          likes: Number(fd.get('likes')) || 0,
          extractedInfo: String(fd.get('extractedInfo') || '').trim(),
          saveDate: todayIso(),
          listeningEnabled: true,
          listeningChannels: { whatsapp: true, email: true },
          stage: '1st Outreach',
          outboundCount: 0,
          unreadCount: 0,
          unreadWhatsapp: 0,
          unreadEmail: 0,
          notes: '',
        };
        const scored = scoreLead(draft);
        store.update((s) => ({
          ...s,
          contacts: [{ ...draft, ...scored }, ...s.contacts],
        }));
        close();
        showToast(`Saved ${draft.company} — Read-Only Listener ON`);
      });
    },
  });
}

export function bindContacts(root) {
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
  root.querySelector('#contacts-add-btn')?.addEventListener('click', openAddContactModal);

  root.querySelectorAll('[data-toggle-listen]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-toggle-listen');
      store.update((s) => ({
        ...s,
        contacts: s.contacts.map((c) => (c.id === id ? { ...c, listeningEnabled: !c.listeningEnabled } : c)),
      }));
      showToast('Updated Read-Only Listener watch status');
    });
  });

  root.querySelectorAll('[data-contact-inbox]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.navigate('inbox', { inboxContactId: btn.getAttribute('data-contact-inbox') });
    });
  });

  root.querySelector('#contacts-export-csv')?.addEventListener('click', () => {
    const headers = ['Company', 'Name', 'Industry', 'Platform', 'Phone', 'Email', 'Website', 'Followers', 'Likes', 'Save Date', 'Stage', 'Deal ZAR'];
    const rows = store.state.contacts.map((c) => [
      c.company, c.name, c.industry, c.platform, c.phone, c.email, c.website, c.followers, c.likes, c.saveDate, c.stage, c.dealValueZar,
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
