// Contacts CRM Directory — Niche Filter, Google Maps Rich Intelligence, Full Add/Edit Contact & Supabase Delete Sync

import {
  esc,
  formatCompact,
  formatZar,
  stageBadgeClass,
  PIPELINE_STAGES,
  LEAD_ORIGINS,
  OFFER_VARIANTS,
  LOST_REASONS,
  LEAD_TIERS,
  tierBadgeClass,
  inferLeadOrigin,
  recommendOfferVariant,
  applyStageTimestamps,
  todayIso,
  normalizeSaPhone,
  getCoreNicheBucket,
  getCoreNicheMeta,
} from '../data.js';
import { scoreLead, getLeadDueStatus, computeAnalytics } from '../engine.js';
import { icon } from '../icons.js';
import { store, showToast, openModal, copyText } from '../store.js';

let searchQ = '';
let platformFilter = 'All';
let stageFilter = 'All';
let tierFilter = 'All';
let coreBucketFilter = 'All'; // 'All' | 'fms' | 'dms' | 'tombstones' | 'legacy'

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
  const nicheFilter = store.ui.contactsNicheFilter || 'All';
  const stats = computeAnalytics(store.state);
  const niches = stats.nicheStats.map((n) => n.niche);

  const filtered = all.filter((c) => {
    if (coreBucketFilter !== 'All' && getCoreNicheBucket(c) !== coreBucketFilter) return false;
    if (platformFilter !== 'All' && c.platform !== platformFilter) return false;
    if (stageFilter !== 'All' && c.stage !== stageFilter) return false;
    if (tierFilter === 'DNC') {
      if (!c.optedOut) return false;
    } else if (tierFilter !== 'All') {
      if (String(c.tier || '').toUpperCase() !== tierFilter) return false;
    }
    if (nicheFilter !== 'All') {
      const ind = String(c.industry || 'General').trim();
      const norm = ind ? ind.charAt(0).toUpperCase() + ind.slice(1) : 'General';
      if (norm.toLowerCase() !== nicheFilter.toLowerCase()) return false;
    }
    if (searchQ.trim()) {
      const q = searchQ.toLowerCase();
      const hay = `${c.name} ${c.company} ${c.industry} ${c.location || ''} ${c.phone} ${c.secondaryPhone || ''} ${c.email} ${c.handle || ''} ${c.tiktokHandle || ''} ${c.facebookHandle || ''} ${c.extractedInfo || ''} ${c.reviewSnippet || ''} ${c.door || ''} ${c.hook || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const bucketCounts = { fms: 0, dms: 0, tombstones: 0, legacy: 0 };
  for (const c of all) bucketCounts[getCoreNicheBucket(c)] += 1;

  const gmCount = all.filter((c) => c.platform === 'Google Maps').length;
  const socialCount = all.filter((c) => c.platform === 'TikTok' || c.platform === 'Facebook').length;
  const noWebCount = all.filter((c) => !c.website || !c.website.trim()).length;
  const hotCount = all.filter((c) => c.heatScore === 'Hot').length;
  const dncCount = all.filter((c) => Boolean(c.optedOut)).length;

  return `
    <div class="flex items-center justify-between flex-wrap gap-3 mb-4">
      <div>
        <h2 style="margin:0;font-size:21px;font-weight:750;letter-spacing:-0.025em">Contacts CRM</h2>
        <p class="text-muted text-sm" style="margin:3px 0 0">${all.length} saved lead(s) · Focus: <strong>${bucketCounts.tombstones} Tombstones · ${bucketCounts.dms} DMS · ${bucketCounts.fms} FMS</strong> · ${bucketCounts.legacy} Legacy.</p>
      </div>
      <div class="flex gap-2 flex-wrap">
        <button class="btn" id="contacts-retag-sql" title="Copy safe Supabase SQL to re-tag existing contacts into FMS, DMS, Tombstones & Legacy">${icon('copy', 13)} Re-Tag SQL</button>
        <button class="btn" id="contacts-export-csv" ${all.length ? '' : 'disabled'}>${icon('download')} Export CSV</button>
        <button class="btn btn-primary" id="contacts-add-btn">${icon('plus')} Add Contact</button>
      </div>
    </div>

    <!-- Top KPI Metric Score Cards -->
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label"><span>Total Contacts</span><span class="badge badge-brand">${hotCount} Hot</span></div>
        <div class="kpi-value">${all.length}</div>
        <div class="kpi-meta">${stats.uncontactedCount} Uncontacted · ${dncCount} DNC opt-out</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Lead Sources</span><span class="badge badge-sky">${niches.length} Niches</span></div>
        <div class="kpi-value">${gmCount} <span class="text-muted" style="font-size:13px">Maps</span> / ${socialCount} <span class="text-muted" style="font-size:13px">Social</span></div>
        <div class="kpi-meta">Google Maps CSV vs. TikTok & FB</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>No-Website Leads</span><span class="badge badge-amber">Opportunity</span></div>
        <div class="kpi-value">${noWebCount}</div>
        <div class="kpi-meta">Zero web presence targets</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Due Follow-Ups (4d+)</span><span class="badge badge-amber">Advice</span></div>
        <div class="kpi-value">${stats.dueTotalCount}</div>
        <div class="kpi-meta">${stats.due2ndCount} for 2nd · ${stats.due3rdCount} for 3rd</div>
      </div>
    </div>

    <div class="card card-tight mb-4">
      <div class="flex items-center gap-2 flex-wrap mb-3">
        <span class="text-xs font-bold uppercase text-muted" style="letter-spacing:0.05em;margin-right:4px">Core Focus:</span>
        <button class="btn btn-xs ${coreBucketFilter === 'All' ? 'btn-primary' : ''}" data-core-bucket="All">All (${all.length})</button>
        <button class="btn btn-xs ${coreBucketFilter === 'tombstones' ? 'btn-primary' : ''}" data-core-bucket="tombstones">Tombstones (${bucketCounts.tombstones})</button>
        <button class="btn btn-xs ${coreBucketFilter === 'dms' ? 'btn-primary' : ''}" data-core-bucket="dms">DMS (${bucketCounts.dms})</button>
        <button class="btn btn-xs ${coreBucketFilter === 'fms' ? 'btn-primary' : ''}" data-core-bucket="fms">FMS (${bucketCounts.fms})</button>
        <button class="btn btn-xs ${coreBucketFilter === 'legacy' ? 'btn-primary' : ''}" data-core-bucket="legacy">Legacy / Non-Core (${bucketCounts.legacy})</button>
      </div>
      <div class="flex items-center gap-3 flex-wrap">
        <input class="input" id="contacts-search" placeholder="Search company, niche, location, phone, email..." value="${esc(searchQ)}" style="max-width:260px" />
        <select class="select" id="contacts-tier" style="width:140px">
          <option value="All" ${tierFilter === 'All' ? 'selected' : ''}>All Tiers / DNC</option>
          ${LEAD_TIERS.map((t) => `<option value="${t}" ${tierFilter === t ? 'selected' : ''}>Tier ${t}</option>`).join('')}
          <option value="DNC" ${tierFilter === 'DNC' ? 'selected' : ''}>DNC / Opt-Out (${dncCount})</option>
        </select>
        <select class="select" id="contacts-niche" style="width:165px">
          <option value="All" ${nicheFilter === 'All' ? 'selected' : ''}>All Niches (${niches.length})</option>
          ${stats.nicheStats.map((n) => `<option value="${esc(n.niche)}" ${nicheFilter.toLowerCase() === n.niche.toLowerCase() ? 'selected' : ''}>${esc(n.niche)} (${n.total})</option>`).join('')}
        </select>
        <select class="select" id="contacts-platform" style="width:145px">
          <option value="All" ${platformFilter === 'All' ? 'selected' : ''}>All Sources</option>
          <option value="Website" ${platformFilter === 'Website' ? 'selected' : ''}>Website</option>
          <option value="Google Maps" ${platformFilter === 'Google Maps' ? 'selected' : ''}>Google Maps</option>
          <option value="TikTok" ${platformFilter === 'TikTok' ? 'selected' : ''}>TikTok</option>
          <option value="Facebook" ${platformFilter === 'Facebook' ? 'selected' : ''}>Facebook</option>
          <option value="Manual" ${platformFilter === 'Manual' ? 'selected' : ''}>Manual</option>
        </select>
        <select class="select" id="contacts-stage" style="width:170px">
          <option value="All" ${stageFilter === 'All' ? 'selected' : ''}>All Pipeline Stages</option>
          ${PIPELINE_STAGES.map((st) => `<option value="${esc(st)}" ${stageFilter === st ? 'selected' : ''}>${esc(st)}</option>`).join('')}
        </select>
        ${(coreBucketFilter !== 'All' || nicheFilter !== 'All' || platformFilter !== 'All' || stageFilter !== 'All' || tierFilter !== 'All' || searchQ.trim()) ? `
          <button class="btn btn-xs" id="contacts-reset-filters">Reset Filters</button>
        ` : ''}
        <span class="text-xs text-muted" style="margin-left:auto">Showing <strong>${filtered.length}</strong> of ${all.length}</span>
      </div>
    </div>

    ${filtered.length ? `
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Company &amp; Tier</th>
              <th>Location &amp; Rating</th>
              <th>Source &amp; Signals</th>
              <th>Phone(s) &amp; Email</th>
              <th>Website</th>
              <th>Pipeline Stage</th>
              <th>SLA / Follow-Up</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${filtered.map((c) => {
              const due = getLeadDueStatus(c);
              const flags = Array.isArray(c.opportunityFlags) ? c.opportunityFlags : [];
              const proposalOwed = Boolean(c.proposalRequestedAt && !c.offerAt);
              const statusHtml = c.optedOut
                ? `<span class="badge badge-red">POPIA DNC</span>`
                : proposalOwed
                  ? `<span class="badge badge-amber">⚡ Proposal Owed</span>`
                  : due.isDue
                    ? `<span class="badge badge-amber" title="${esc(due.adviceText)}">⏰ ${due.daysInStage}d · ${esc(due.nextStage)}</span>`
                    : c.stage === 'Uncontacted'
                      ? `<span class="badge badge-sky">Ready for 1st</span>`
                      : c.stage === 'Replied'
                        ? `<span class="badge badge-brand">Replied</span>`
                        : due.daysInStage !== null
                          ? `<span class="badge">${due.daysInStage}d in stage</span>`
                          : `<span class="text-xs text-muted">${esc(c.saveDate || '—')}</span>`;
              const tt = c.tiktokHandle || (c.platform === 'TikTok' ? c.handle : '');
              const fb = c.facebookHandle || (c.platform === 'Facebook' ? c.handle : '');
              const runningAds = flags.includes('Running Google Ads');
              const diySite = flags.includes('DIY / Free Site');
              const tier = String(c.tier || '').toUpperCase();
              const nicheMeta = getCoreNicheMeta(getCoreNicheBucket(c));
              return `
                <tr style="${c.optedOut ? 'opacity:0.62' : ''}">
                  <td>
                    <div class="flex items-center gap-2 flex-wrap">
                      <span class="font-semibold" style="cursor:pointer" data-edit-contact="${esc(c.id)}">${esc(c.company)}</span>
                      <span class="badge ${nicheMeta.badgeClass}" style="font-size:10px">${esc(nicheMeta.label)}</span>
                      ${tier ? `<span class="badge ${tierBadgeClass(tier)} mono">Tier ${esc(tier)}</span>` : `<span class="badge ${c.heatScore === 'Hot' ? 'badge-brand' : c.heatScore === 'Warm' ? 'badge-amber' : ''}">${esc(c.heatScore || 'Warm')}</span>`}
                    </div>
                    <div class="text-xs text-muted">${c.name ? `${esc(c.name)} · ` : ''}<span class="font-semibold">${esc(c.industry || 'General')}</span>${c.stockCount ? ` · <span class="mono">${c.stockCount} stock</span>` : ''}${(c.digitalGapScore || 0) > 0 ? ` · <span class="mono">Gap ${c.digitalGapScore}/10</span>` : ''}</div>
                  </td>
                  <td>
                    <div class="text-xs truncate" style="max-width:190px" title="${esc(c.location || '')}">${esc(c.location || '—')}</div>
                    <div class="mono text-xs text-muted mt-2">
                      ${Number(c.rating) > 0 ? `<span style="color:var(--amber)">★ ${Number(c.rating).toFixed(1)}</span> (${Number(c.reviewCount) || 0} rev)` : c.followers > 0 ? `${formatCompact(c.followers)} fol` : '—'}
                    </div>
                  </td>
                  <td>
                    <div class="flex items-center gap-2 flex-wrap">
                      <span class="badge ${c.platform === 'Google Maps' ? 'badge-brand' : c.platform === 'TikTok' ? 'badge-sky' : ''}">${esc(c.platform)}</span>
                      ${runningAds ? `<span class="badge badge-brand">Google Ads</span>` : ''}
                      ${diySite ? `<span class="badge badge-amber">DIY Site</span>` : ''}
                      ${tt ? `<span class="mono text-xs" style="color:var(--sky)">${esc(tt)}</span>` : ''}
                      ${fb ? `<span class="mono text-xs text-muted">${esc(fb)}</span>` : ''}
                    </div>
                    ${c.door ? `<div class="text-xs text-muted truncate mt-1" style="max-width:190px">${esc(c.door)}</div>` : c.businessHours ? `<div class="text-xs text-muted truncate mt-2" style="max-width:180px">${esc(c.businessHours)}</div>` : ''}
                  </td>
                  <td>
                    <div class="mono text-xs">${esc(c.phone || '—')}</div>
                    ${c.secondaryPhone ? `<div class="mono text-xs text-secondary">Alt: ${esc(c.secondaryPhone)}</div>` : ''}
                    <div class="text-xs text-muted">${esc(c.email || '—')}</div>
                  </td>
                  <td class="text-xs">
                    ${c.website
                      ? `<a href="${esc(c.website.startsWith('http') ? c.website : `https://${c.website}`)}" target="_blank" rel="noopener" style="color:var(--sage)">${esc(c.website.replace(/^https?:\/\//, '').slice(0, 28))}</a>`
                      : runningAds
                        ? `<span class="badge badge-brand">Google Ads Landing</span>`
                        : `<span class="badge badge-amber">No Website</span>`}
                  </td>
                  <td>
                    <span class="badge ${stageBadgeClass(c.stage)}">${esc(c.stage)}</span>
                    ${c.dealValueZar > 0 ? `<div class="mono text-xs font-semibold mt-2">${formatZar(c.dealValueZar)}</div>` : ''}
                  </td>
                  <td>${statusHtml}</td>
                  <td>
                    <div class="flex gap-2">
                      <button class="btn btn-xs" data-edit-contact="${esc(c.id)}">Edit</button>
                      <button class="btn btn-xs btn-primary" data-contact-inbox="${esc(c.id)}" ${c.optedOut ? 'disabled title="Opted out (POPIA DNC)"' : ''}>Outreach</button>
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
        <p class="text-muted text-sm" style="margin:0 auto 16px;max-width:440px">
          ${all.length ? 'Adjust your search, niche, or stage filters above.' : 'Import your Google Maps scraper CSV in Lead Sorter or add your first lead manually.'}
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
    platform: 'Google Maps',
    phone: '',
    secondaryPhone: '',
    email: '',
    website: '',
    location: '',
    rating: 0,
    reviewCount: 0,
    businessHours: '',
    googleMapsUrl: '',
    reviewSnippet: '',
    tiktokHandle: '',
    facebookHandle: '',
    handle: '',
    followers: 0,
    likes: 0,
    stage: 'Uncontacted',
    dealValueZar: 0,
    extractedInfo: '',
  };

  openModal({
    title: isEdit ? `Edit Contact — ${esc(c.company || c.name)}` : 'Add New Contact',
    wide: true,
    bodyHtml: `
      <form id="contact-editor-form" class="form-grid">
        <div class="field"><label>Company *</label><input class="input" name="company" value="${esc(c.company)}" required placeholder="e.g. Sandton Plumbing Works" /></div>
        <div class="field"><label>Contact Name</label><input class="input" name="name" value="${esc(c.name)}" placeholder="e.g. Lerato Maseko (optional)" /></div>
        <div class="field"><label>Industry / Niche *</label><input class="input" name="industry" value="${esc(c.industry)}" required placeholder="e.g. Plumber, Laundromat, Dog Groomer" /></div>
        <div class="field"><label>Lead Source</label>
          <select class="select" name="platform">
            ${['Website', 'Google Maps', 'TikTok', 'Facebook', 'Manual'].map((p) => `<option ${c.platform === p ? 'selected' : ''}>${p}</option>`).join('')}
          </select>
        </div>

        <div class="field"><label>Primary Phone / WhatsApp</label><input class="input mono" name="phone" value="${esc(c.phone)}" placeholder="+27 82 000 0000" /></div>
        <div class="field"><label>Second Phone / Alt Number</label><input class="input mono" name="secondaryPhone" value="${esc(c.secondaryPhone || '')}" placeholder="+27 71 000 0000 (optional)" /></div>

        <div class="field"><label>Email Address</label><input class="input" name="email" value="${esc(c.email)}" placeholder="name@company.co.za" /></div>
        <div class="field"><label>Website Link</label><input class="input" name="website" value="${esc(c.website)}" placeholder="https://... (leave blank if none)" /></div>

        <div class="field"><label>Location / Address</label><input class="input" name="location" value="${esc(c.location || '')}" placeholder="e.g. Rivonia Rd, Sandton" /></div>
        <div class="field"><label>Business Hours</label><input class="input" name="businessHours" value="${esc(c.businessHours || '')}" placeholder="e.g. Open 24 hours · Mon–Sat 8am–5pm" /></div>

        <div class="field"><label>Google Rating (0–5)</label><input class="input mono" type="number" step="0.1" min="0" max="5" name="rating" value="${Number(c.rating) || 0}" /></div>
        <div class="field"><label>Review Count</label><input class="input mono" type="number" min="0" name="reviewCount" value="${Number(c.reviewCount) || 0}" /></div>

        <div class="field"><label>TikTok Account / Handle</label><input class="input mono" name="tiktokHandle" value="${esc(c.tiktokHandle || (c.platform === 'TikTok' ? c.handle : ''))}" placeholder="@business_tiktok or URL" /></div>
        <div class="field"><label>Facebook Page / Handle</label><input class="input mono" name="facebookHandle" value="${esc(c.facebookHandle || (c.platform === 'Facebook' ? c.handle : ''))}" placeholder="BusinessPageZA or URL" /></div>

        <div class="field"><label>Google Maps Link</label><input class="input" name="googleMapsUrl" value="${esc(c.googleMapsUrl || '')}" placeholder="https://www.google.com/maps/place/..." /></div>
        <div class="field"><label>Pipeline Stage (Manual)</label>
          <select class="select" name="stage">
            ${PIPELINE_STAGES.map((st) => `<option value="${esc(st)}" ${c.stage === st ? 'selected' : ''}>${esc(st)}</option>`).join('')}
          </select>
        </div>

        <div class="field"><label>Lead Origin (Separates Cold vs Existing Clients)</label>
          <select class="select" name="leadOrigin">
            ${LEAD_ORIGINS.map((o) => `<option value="${esc(o.id)}" ${inferLeadOrigin(c, store.state.clients) === o.id ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
          </select>
        </div>
        <div class="field"><label>Offer Variant (Personalised Offer Matrix)</label>
          <select class="select" name="offerVariant">
            <option value="">Auto / Unassigned</option>
            ${OFFER_VARIANTS.map((v) => `<option value="${esc(v.id)}" ${(c.offerVariant || '') === v.id ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}
          </select>
        </div>

        <div class="field"><label>CSV Batch ID (Optional)</label><input class="input mono" name="batchId" value="${esc(c.batchId || '')}" placeholder="e.g. batch_2026-12-18_plumbers" /></div>
        <div class="field"><label>Lost Reason (If Lost / Ghosted)</label>
          <select class="select" name="lostReason">
            <option value="">— None —</option>
            ${LOST_REASONS.map((r) => `<option value="${esc(r)}" ${(c.lostReason || '') === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}
          </select>
        </div>

        <div class="field"><label>Offer Value (ZAR · Offer Stage+)</label><input class="input mono" type="number" name="dealValueZar" value="${Number(c.dealValueZar) || 0}" /></div>
        <div class="field"><label>Dealer Stock Count (Optional)</label><input class="input mono" type="number" min="0" name="stockCount" value="${c.stockCount ?? ''}" placeholder="e.g. 28 (AutoTrader / Cars.co.za)" /></div>

        <div class="field"><label>Proposal Requested Date (Dial 1 ≤24h SLA)</label><input class="input mono" type="date" name="proposalRequestedAt" value="${c.proposalRequestedAt ? String(c.proposalRequestedAt).slice(0, 10) : ''}" /></div>
        <div class="field">
          <label>POPIA Status (Do-Not-Contact)</label>
          <label class="flex items-center gap-2 text-sm" style="margin-top:8px;cursor:pointer;font-weight:600;color:${c.optedOut ? 'var(--red)' : 'inherit'}">
            <input type="checkbox" name="optedOut" ${c.optedOut ? 'checked' : ''} />
            <span>Opted Out / Do Not Contact (hides from Outreach)</span>
          </label>
        </div>

        <div class="field"><label>Entry Door / Offer Angle</label><input class="input" name="door" value="${esc(c.door || '')}" placeholder="Auto-scored on save" /></div>
        <div class="field"><label>Social Followers / Likes</label>
          <div class="flex gap-2">
            <input class="input mono" type="number" name="followers" value="${Number(c.followers) || 0}" placeholder="Followers" />
            <input class="input mono" type="number" name="likes" value="${Number(c.likes) || 0}" placeholder="Likes" />
          </div>
        </div>

        <div class="field span-2"><label>Opening Hook (1st Outreach Opener)</label><input class="input" name="hook" value="${esc(c.hook || '')}" placeholder="Auto-generated personalized 1st message hook" /></div>
        <div class="field span-2"><label>Customer Review Quote (Used for Personalized Outreach Hooks)</label><input class="input" name="reviewSnippet" value="${esc(c.reviewSnippet || '')}" placeholder="e.g. Fast response, honest pricing and very professional!" /></div>
        <div class="field span-2"><label>Important Lead Info / Notes</label><textarea class="textarea" name="extractedInfo" placeholder="Key observations, website gaps, follow-up notes...">${esc(c.extractedInfo || c.notes || '')}</textarea></div>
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
        const newStage = String(fd.get('stage') || (isEdit ? c.stage : 'Uncontacted'));
        const leadOrigin = String(fd.get('leadOrigin') || 'cold_outreach');
        const offerVariant = String(fd.get('offerVariant') || '').trim();
        const batchId = String(fd.get('batchId') || '').trim();
        const lostReason = String(fd.get('lostReason') || '').trim();
        const stockRaw = String(fd.get('stockCount') || '').trim();
        const propReqDate = String(fd.get('proposalRequestedAt') || '').trim();
        const optedOut = form.querySelector('[name="optedOut"]')?.checked === true;
        const manualDoor = String(fd.get('door') || '').trim();
        const manualHook = String(fd.get('hook') || '').trim();
        const nowIso = new Date().toISOString();

        const fields = {
          name: String(fd.get('name') || '').trim(),
          company: String(fd.get('company') || '').trim(),
          industry: String(fd.get('industry') || 'General').trim(),
          platform,
          phone: normalizeSaPhone(String(fd.get('phone') || '').trim()),
          secondaryPhone: normalizeSaPhone(String(fd.get('secondaryPhone') || '').trim()),
          email: String(fd.get('email') || '').trim(),
          website: String(fd.get('website') || '').trim(),
          location: String(fd.get('location') || '').trim(),
          businessHours: String(fd.get('businessHours') || '').trim(),
          rating: Math.max(0, Math.min(5, Number(fd.get('rating')) || 0)),
          reviewCount: Math.max(0, Math.round(Number(fd.get('reviewCount')) || 0)),
          googleMapsUrl: String(fd.get('googleMapsUrl') || '').trim(),
          reviewSnippet: String(fd.get('reviewSnippet') || '').trim(),
          tiktokHandle,
          facebookHandle,
          handle: primaryHandle,
          followers: Number(fd.get('followers')) || 0,
          likes: Number(fd.get('likes')) || 0,
          extractedInfo: info,
          notes: info,
          stage: newStage,
          leadOrigin,
          offerVariant,
          batchId,
          batchDate: batchId ? (c.batchDate || todayIso()) : (c.batchDate || null),
          lostReason,
          stockCount: stockRaw !== '' ? Math.max(0, Math.round(Number(stockRaw))) : null,
          proposalRequestedAt: propReqDate
            ? (c.proposalRequestedAt && String(c.proposalRequestedAt).startsWith(propReqDate) ? c.proposalRequestedAt : `${propReqDate}T09:00:00.000Z`)
            : null,
          optedOut,
          dealValueZar: Math.max(0, Number(fd.get('dealValueZar')) || 0),
        };

        if (isEdit) {
          const updatedBase = applyStageTimestamps({ ...c, ...fields }, newStage, nowIso);
          const scored = scoreLead(updatedBase);
          store.update((s) => ({
            ...s,
            contacts: s.contacts.map((x) => (x.id === c.id ? {
              ...updatedBase,
              ...scored,
              door: manualDoor || scored.door,
              hook: manualHook || scored.hook,
            } : x)),
          }));
          close();
          showToast(`Updated ${fields.company}`);
        } else {
          const draft = applyStageTimestamps(
            {
              id: `c_${Date.now()}`,
              ...fields,
              saveDate: todayIso(),
              stageChangedAt: nowIso,
              outboundCount: 0,
            },
            newStage,
            nowIso
          );
          if (!draft.offerVariant) draft.offerVariant = recommendOfferVariant(draft);
          const scored = scoreLead(draft);
          store.update((s) => ({
            ...s,
            contacts: [{
              ...draft,
              ...scored,
              door: manualDoor || scored.door,
              hook: manualHook || scored.hook,
            }, ...s.contacts],
          }));
          close();
          showToast(`Saved ${draft.company} to Contacts (${draft.stage})`);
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
  root.querySelector('#contacts-tier')?.addEventListener('change', (e) => {
    tierFilter = e.target.value;
    store.emit();
  });
  root.querySelector('#contacts-niche')?.addEventListener('change', (e) => {
    store.setUi({ contactsNicheFilter: e.target.value });
  });
  root.querySelector('#contacts-platform')?.addEventListener('change', (e) => {
    platformFilter = e.target.value;
    store.emit();
  });
  root.querySelector('#contacts-stage')?.addEventListener('change', (e) => {
    stageFilter = e.target.value;
    store.emit();
  });
  root.querySelectorAll('[data-core-bucket]').forEach((btn) => {
    btn.addEventListener('click', () => {
      coreBucketFilter = btn.getAttribute('data-core-bucket') || 'All';
      store.emit();
    });
  });

  root.querySelector('#contacts-reset-filters')?.addEventListener('click', () => {
    searchQ = '';
    platformFilter = 'All';
    stageFilter = 'All';
    tierFilter = 'All';
    coreBucketFilter = 'All';
    store.setUi({ contactsNicheFilter: 'All' });
  });

  root.querySelector('#contacts-retag-sql')?.addEventListener('click', () => {
    const sqlText = `-- Greenway Solutions — Safe Non-Destructive Re-Tag SQL (Self-Contained, 2026-12-31)
-- Adds any missing V5/V6 columns first, then tags existing contacts (ZERO DELETES).

ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS lead_origin text NOT NULL DEFAULT 'cold_outreach';
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS batch_id text NOT NULL DEFAULT '';
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS batch_date date;
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS offer_variant text NOT NULL DEFAULT '';
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS first_contacted_at timestamptz;
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS first_reply_at timestamptz;
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS meeting_at timestamptz;
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS offer_at timestamptz;
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS won_at timestamptz;
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS lost_at timestamptz;
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS lost_reason text NOT NULL DEFAULT '';
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS tier text NOT NULL DEFAULT '';
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS digital_gap_score integer NOT NULL DEFAULT 0;
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS dealer_buy_score integer;
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS niche_group text NOT NULL DEFAULT '';
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS door text NOT NULL DEFAULT '';
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS hook text NOT NULL DEFAULT '';
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS stock_count integer;
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS proposal_requested_at timestamptz;
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS opted_out boolean NOT NULL DEFAULT false;
ALTER TABLE public.contacts DROP CONSTRAINT IF EXISTS contacts_platform_check;
ALTER TABLE public.contacts ADD CONSTRAINT contacts_platform_check CHECK (platform IN ('Website', 'Google Maps', 'TikTok', 'Facebook', 'Manual'));
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS seo_pitched_at timestamptz;
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS seo_accepted boolean NOT NULL DEFAULT false;

UPDATE public.contacts SET niche_group = 'fms', lead_origin = 'existing_client', offer_variant = COALESCE(NULLIF(offer_variant, ''), 'growth_upsell_pack')
WHERE company ILIKE '%Dynamic Rental%' OR company ILIKE '%SongaPay%';

UPDATE public.contacts SET niche_group = 'dealers_motorcycle', lead_origin = 'existing_client', offer_variant = 'growth_upsell_pack'
WHERE company ILIKE '%KOTTO%';

UPDATE public.contacts SET niche_group = 'dealers_trucks', lead_origin = 'existing_client', offer_variant = 'growth_upsell_pack'
WHERE company ILIKE '%Wilom%' OR website ILIKE '%wilomtransport%';

INSERT INTO public.contacts (id, name, company, industry, platform, website, stage, lead_origin, niche_group, offer_variant, notes, save_date)
SELECT gen_random_uuid(), 'Wilom Team', 'Wilom Transport Solutions', 'Truck Exporter / DMS', 'Website', 'https://wilomtransport.co.za', 'Won', 'existing_client', 'dealers_trucks', 'growth_upsell_pack',
  'Prior website client (UK -> Zim/SADC truck exporter). Phase 2 Upsell target: fix Unknown/GENERAL lead leak, 0 MI bug, regional SEO + tracking + monthly retainer (floor R4,000/mo).', CURRENT_DATE
WHERE NOT EXISTS (SELECT 1 FROM public.contacts WHERE company ILIKE '%Wilom%' OR website ILIKE '%wilomtransport%');

UPDATE public.contacts SET niche_group = 'tombstones', offer_variant = COALESCE(NULLIF(offer_variant, ''), 'tombstone_mockup')
WHERE COALESCE(niche_group, '') NOT IN ('fms', 'dealers_trucks', 'dealers_used_car', 'dealers_motorcycle')
  AND (company ~* '(tombstone|headstone|monumental|memorial stone|granite memorial|memorials)' OR industry ~* '(tombstone|headstone|monumental|memorial stone|granite memorial|memorials)');

UPDATE public.contacts SET niche_group = 'legacy_websites'
WHERE COALESCE(lead_origin, 'cold_outreach') <> 'existing_client'
  AND COALESCE(niche_group, '') NOT IN ('tombstones', 'dealers_trucks', 'dealers_used_car', 'dealers_motorcycle', 'fms', 'courier_delivery', 'bike_scooter_rental', 'car_hire_independent', 'taxi_shuttle', 'equipment_towing')
  AND (industry ~* '(plumb|drain|pest|clean|pool|solar|electric|aircon|hvac|cctv|gate motor|mechanic|panel beat|tyre|detailing)' OR COALESCE(niche_group, '') IN ('plumbers', 'pest_clean_pool', 'electricians_solar', 'aircon_gate_cctv', 'mechanics_auto', 'general'));`;

    openModal({
      title: 'Supabase Safe Re-Tag SQL (FMS · DMS · Tombstones · Legacy)',
      bodyHtml: `
        <p class="text-sm text-secondary" style="margin-top:0">Run this idempotent script in your <strong>Supabase SQL Editor</strong>. It tags <strong>Dynamic Rental &amp; SongaPay → FMS</strong>, <strong>KOTTO &amp; Wilom Transport Solutions → DMS (Upsell Ready)</strong>, <strong>Tombstones</strong>, and moves old Plumber/Pest/Solar leads safely under <code>legacy_websites</code> — <strong>zero rows deleted</strong>.</p>
        <textarea class="textarea mono text-xs" id="retag-sql-box" readonly style="min-height:220px;line-height:1.45">${esc(sqlText)}</textarea>
        <div class="flex justify-end gap-2 mt-3">
          <button class="btn" id="retag-sql-copy">${icon('copy', 13)} Copy SQL to Clipboard</button>
        </div>
      `,
      onMount: (m) => {
        m.querySelector('#retag-sql-copy')?.addEventListener('click', () => copyText(sqlText, 'Copied Supabase Re-Tag SQL!'));
      },
    });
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
    const headers = [
      'Company', 'Name', 'Industry', 'Location', 'Rating', 'Reviews', 'Hours', 'Platform',
      'Phone', 'Second Phone', 'Email', 'Website', 'Google Maps URL', 'Review Snippet',
      'TikTok', 'Facebook', 'Save Date', 'Stage', 'Offer Value ZAR',
    ];
    const rows = store.state.contacts.map((c) => [
      c.company, c.name, c.industry, c.location || '', c.rating || 0, c.reviewCount || 0, c.businessHours || '', c.platform,
      c.phone, c.secondaryPhone || '', c.email, c.website, c.googleMapsUrl || '', c.reviewSnippet || '',
      c.tiktokHandle || '', c.facebookHandle || '', c.saveDate, c.stage, c.dealValueZar,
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
