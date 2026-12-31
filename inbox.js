// Simplified 2-Panel Outreach Prep Desk (Zero WhatsApp/Email APIs, Zero Response-Rate Clutter)
// Left: Lead list (filter by All / Uncontacted / Due 4d+ / Replied)
// Right: Scraped Lead Intelligence (Location, Rating, Reviews, Website/Ads gap, Review Quote)
//        + Ready Personalized Messages for 1st Outreach, 2nd Outreach & 3rd Outreach (Copy, WhatsApp/Email, Ask GPT, Move Stage)
//        + Optional "They Replied → Get 3 AI Replies" helper.

import { esc, formatCompact, stageBadgeClass, tierBadgeClass, tierSortRank, PIPELINE_STAGES, FOLLOWUP_DAYS, OFFER_VARIANTS, recommendOfferVariant, applyStageTimestamps, getCoreNicheBucket, getCoreNicheMeta } from '../data.js';
import {
  generateOutreachSequence,
  generateThreeReplies,
  getLeadDueStatus,
  normalizePhone,
  computeAnalytics,
} from '../engine.js';
import { icon } from '../icons.js';
import { store, copyText, showToast } from '../store.js';

let searchLeadQ = '';
let nicheFocusFilter = 'all'; // 'all' | 'fms' | 'dms' | 'tombstones' | 'legacy'
let replyPasteText = '';
const gptSeqCache = new Map(); // `${contactId}:${channel}` -> { sequence, model }
const gptReplyCache = new Map(); // `${contactId}:${channel}` -> { replies, model }
let isLoadingSeq = false;
let isLoadingReply = false;

async function fetchGptSequence(contact, channel) {
  if (!contact) return;
  const key = `${contact.id}:${channel}`;
  isLoadingSeq = true;
  store.emit();
  try {
    const res = await fetch('/api/agent/generate-replies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contact, channel, mode: 'outreach_sequence' }),
    });
    const payload = await res.json().catch(() => ({}));
    if (res.ok && payload.sequence?.first) {
      gptSeqCache.set(key, { sequence: payload.sequence, model: payload.model || 'gpt-4o-mini' });
      showToast(`OpenAI ${payload.model || 'GPT'} wrote personalized 1st, 2nd & 3rd outreach messages!`);
    } else if (res.status === 503 && payload.configured === false) {
      showToast('Using smart local personalized drafts — add OPENAI_API_KEY in Vercel for live GPT');
    } else {
      showToast(payload.error || 'GPT request failed — showing personalized local drafts');
    }
  } catch {
    showToast('Offline / local mode — showing personalized local drafts');
  } finally {
    isLoadingSeq = false;
    store.emit();
  }
}

async function fetchGptReplies(contact, replyText, channel) {
  if (!contact || !replyText.trim()) {
    showToast('Paste what the customer replied first');
    return;
  }
  const key = `${contact.id}:${channel}`;
  isLoadingReply = true;
  store.emit();
  try {
    const res = await fetch('/api/agent/generate-replies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contact, customerReply: replyText.trim(), channel, mode: 'reply' }),
    });
    const payload = await res.json().catch(() => ({}));
    if (res.ok && Array.isArray(payload.replies) && payload.replies.length) {
      gptReplyCache.set(key, { replies: payload.replies, model: payload.model || 'gpt-4o-mini' });
      showToast(`OpenAI ${payload.model || 'GPT'} generated 3 tailored replies!`);
    } else {
      const localReplies = generateThreeReplies(contact, [{ direction: 'inbound', body: replyText.trim() }], 0, channel);
      gptReplyCache.set(key, { replies: localReplies, model: 'Smart Draft' });
      showToast('Generated 3 tailored replies!');
    }
  } catch {
    const localReplies = generateThreeReplies(contact, [{ direction: 'inbound', body: replyText.trim() }], 0, channel);
    gptReplyCache.set(key, { replies: localReplies, model: 'Smart Draft' });
    showToast('Generated 3 tailored local replies');
  } finally {
    isLoadingReply = false;
    store.emit();
  }
}

function moveLeadStageManually(contactId, targetStage, offerVariantOverride = '') {
  const c = store.state.contacts.find((x) => x.id === contactId);
  if (!c) return;
  const nowIso = new Date().toISOString();
  const isOutreachMove = ['1st Outreach', '2nd Outreach', '3rd Outreach'].includes(targetStage);
  const chosenOffer = offerVariantOverride || c.offerVariant || recommendOfferVariant(c);
  store.update((s) => ({
    ...s,
    contacts: s.contacts.map((x) =>
      x.id === contactId
        ? applyStageTimestamps(x, targetStage, nowIso, {
            offerVariant: isOutreachMove ? chosenOffer : (x.offerVariant || chosenOffer),
            outboundCount: isOutreachMove ? Math.max(x.outboundCount || 0, targetStage === '1st Outreach' ? 1 : targetStage === '2nd Outreach' ? 2 : 3) : x.outboundCount,
            lastOutboundAt: isOutreachMove ? nowIso : x.lastOutboundAt,
            lastInboundAt: targetStage === 'Replied' ? nowIso : x.lastInboundAt,
          })
        : x
    ),
    automationLog: [
      { id: `al_${Date.now()}`, timestamp: nowIso, text: `${c.company}: Moved manually ${c.stage} → ${targetStage}.` },
      ...(s.automationLog || []),
    ].slice(0, 40),
  }));
  showToast(`Moved ${c.company} → ${targetStage}`);
}

export function renderInbox() {
  const { state, ui } = store;
  const channel = ui.inboxChannel === 'email' ? 'email' : 'whatsapp';
  const filter = ui.inboxFilter || 'all';
  const stats = computeAnalytics(state);
  const dueMap = new Map(stats.dueLeads.map((d) => [d.contact.id, d]));

  const allContacts = [...(state.contacts || [])];
  const dncCount = allContacts.filter((c) => Boolean(c.optedOut)).length;
  const activePool = allContacts.filter((c) => !c.optedOut);

  const contacts = (filter === 'dnc' ? allContacts.filter((c) => Boolean(c.optedOut)) : activePool).sort((a, b) => {
    const aDue = dueMap.has(a.id) ? 1 : 0;
    const bDue = dueMap.has(b.id) ? 1 : 0;
    if (bDue !== aDue) return bDue - aDue;
    const tDiff = tierSortRank(a.tier) - tierSortRank(b.tier);
    if (tDiff !== 0) return tDiff;
    const aUn = a.stage === 'Uncontacted' ? 1 : 0;
    const bUn = b.stage === 'Uncontacted' ? 1 : 0;
    if (bUn !== aUn) return bUn - aUn;
    return (b.saveDate || '').localeCompare(a.saveDate || '');
  });

  const filteredContacts = contacts.filter((c) => {
    if (nicheFocusFilter !== 'all' && getCoreNicheBucket(c) !== nicheFocusFilter) return false;
    if (filter === 'uncontacted' && c.stage !== 'Uncontacted') return false;
    if (filter === 'due' && !dueMap.has(c.id)) return false;
    if (filter === 'replied' && !['Replied', 'Call', 'Interested', 'Offer', 'Booked Meeting'].includes(c.stage)) return false;
    if (searchLeadQ.trim()) {
      const q = searchLeadQ.toLowerCase();
      const hay = `${c.company} ${c.name} ${c.industry} ${c.location || ''} ${c.phone} ${c.door || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const activeId = ui.inboxContactId && filteredContacts.some((c) => c.id === ui.inboxContactId)
    ? ui.inboxContactId
    : filteredContacts[0]?.id || null;
  const activeContact = contacts.find((c) => c.id === activeId) || null;

  // Smart default outreach tab based on lead's current stage
  let defaultTab = '1st';
  if (activeContact) {
    if (activeContact.stage === '1st Outreach') defaultTab = '2nd';
    else if (activeContact.stage === '2nd Outreach') defaultTab = '3rd';
    else if (activeContact.stage === 'Replied') defaultTab = 'reply';
  }
  const activeTab = ui.outreachStageTab || defaultTab;

  const seqCached = activeContact ? gptSeqCache.get(`${activeContact.id}:${channel}`) : null;
  const rawSequence = seqCached?.sequence || (activeContact ? generateOutreachSequence(activeContact, channel, activeContact.offerVariant || '') : null);
  const sequence = rawSequence && activeContact?.hook && !seqCached && channel === 'whatsapp' && !activeContact.offerVariant
    ? {
        ...rawSequence,
        first: { ...rawSequence.first, body: activeContact.hook },
      }
    : rawSequence;
  const currentDraft = sequence
    ? activeTab === '2nd'
      ? sequence.second
      : activeTab === '3rd'
        ? sequence.third
        : sequence.first
    : null;
  const nextStageForTab = activeTab === '2nd' ? '2nd Outreach' : activeTab === '3rd' ? '3rd Outreach' : '1st Outreach';

  const replyCached = activeContact ? gptReplyCache.get(`${activeContact.id}:${channel}`) : null;
  const dueInfo = activeContact ? getLeadDueStatus(activeContact) : null;
  const waNumber = activeContact ? normalizePhone(activeContact.phone).replace(/^\+/, '') : '';
  const dmq = stats.dailyMixQuota;

  return `
    <div class="flex items-center justify-between flex-wrap gap-3 mb-4">
      <div>
        <h2 style="margin:0;font-size:21px;font-weight:750;letter-spacing:-0.025em">Outreach Prep Desk</h2>
        <p class="text-muted text-sm" style="margin:3px 0 0"><strong>FMS · DMS · Tombstones</strong> · Sorted <strong>Tier A first</strong> · POPIA opted-out auto-hidden (${dncCount} DNC) · Day 0 → Day 4 → Day 8.</p>
      </div>
      <div class="channel-switcher" role="tablist" aria-label="Outreach Channel">
        <button class="channel-tab ${channel === 'whatsapp' ? 'active-wa' : ''}" data-inbox-channel="whatsapp" role="tab">
          ${icon('phone', 14)}
          <span>WhatsApp</span>
        </button>
        <button class="channel-tab ${channel === 'email' ? 'active-email' : ''}" data-inbox-channel="email" role="tab">
          ${icon('mail', 14)}
          <span>Email</span>
        </button>
      </div>
    </div>

    <!-- Top 4 Manual-Tracking KPI Cards -->
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label"><span>Uncontacted Ready</span><span class="badge badge-sky">1st Outreach</span></div>
        <div class="kpi-value">${stats.uncontactedCount}</div>
        <div class="kpi-meta">Scraped leads ready to message</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Due for Follow-Up (${FOLLOWUP_DAYS}d+)</span><span class="badge badge-amber">Advice</span></div>
        <div class="kpi-value">${stats.dueTotalCount}</div>
        <div class="kpi-meta">${stats.due2ndCount} need 2nd · ${stats.due3rdCount} need 3rd</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>In Outreach (1st–3rd)</span><span class="badge">Active</span></div>
        <div class="kpi-value">${stats.inOutreachCount}</div>
        <div class="kpi-meta">Waiting for lead reply</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Replied &amp; Progressed</span><span class="badge badge-brand">${stats.manualReplyRatePct}%</span></div>
        <div class="kpi-value">${stats.repliedCount}</div>
        <div class="kpi-meta">${dncCount} opted-out (POPIA DNC)</div>
      </div>
    </div>

    ${dmq ? `
      <div class="card card-tight mb-4" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
        <div class="text-xs">
          <strong>Daily Focus Mix (~${dmq.dailyTotalTarget}/day Mon–Fri):</strong>
          <span class="text-muted">Click a niche pill to batch-work one offer at a time.</span>
        </div>
        <div class="flex items-center gap-2 flex-wrap">
          <button class="btn btn-xs ${nicheFocusFilter === 'all' ? 'btn-primary' : ''}" data-inbox-niche="all">All (${activePool.length})</button>
          <button class="btn btn-xs ${nicheFocusFilter === 'tombstones' ? 'btn-primary' : ''}" data-inbox-niche="tombstones">Tombstones · ${dmq.tombstones.pct}% (~${dmq.tombstones.dailyTarget}/d · ${dmq.tombstones.uncontacted} new)</button>
          <button class="btn btn-xs ${nicheFocusFilter === 'dms' ? 'btn-primary' : ''}" data-inbox-niche="dms">DMS · ${dmq.dms.pct}% (~${dmq.dms.dailyTarget}/d · ${dmq.dms.uncontacted} new)</button>
          <button class="btn btn-xs ${nicheFocusFilter === 'fms' ? 'btn-primary' : ''}" data-inbox-niche="fms">FMS · ${dmq.fms.pct}% (~${dmq.fms.dailyTarget}/d · ${dmq.fms.uncontacted} new)</button>
          <button class="btn btn-xs ${nicheFocusFilter === 'legacy' ? 'btn-primary' : ''}" data-inbox-niche="legacy">Legacy (${dmq.legacy.totalLeads})</button>
        </div>
      </div>
    ` : ''}

    ${!allContacts.length ? `
      <div class="card" style="text-align:center;padding:44px 20px">
        <h3 style="margin:0 0 6px;font-size:17px">No Leads Loaded Yet</h3>
        <p class="text-muted text-sm" style="max-width:440px;margin:0 auto 16px">
          Upload a Google Maps scraper CSV or screenshots in Lead Sorter to prepare personalized 1st, 2nd &amp; 3rd outreach messages automatically.
        </p>
        <div class="flex justify-center gap-2 flex-wrap" style="justify-content:center">
          <button class="btn btn-primary" data-go="lead-sorter">${icon('sparkles')} Import Google Maps CSV</button>
          <button class="btn" data-go="contacts">${icon('plus')} Add Contact Manually</button>
        </div>
      </div>
    ` : `
      <div class="outreach-layout">
        <!-- Left Panel: Clean Lead Selector -->
        <div class="inbox-pane">
          <div style="padding:11px 12px;border-bottom:1px solid var(--border);display:flex;flex-direction:column;gap:8px">
            <input class="input" id="outreach-search" placeholder="Search business, niche, location..." value="${esc(searchLeadQ)}" style="padding:7px 10px;font-size:12.5px" />
            <div class="tabs" style="width:100%;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:2px">
              <button class="tab-btn ${filter === 'all' ? 'active' : ''}" data-inbox-filter="all" style="padding:5px 2px;font-size:10.5px;text-align:center">All</button>
              <button class="tab-btn ${filter === 'uncontacted' ? 'active' : ''}" data-inbox-filter="uncontacted" style="padding:5px 2px;font-size:10.5px;text-align:center">New</button>
              <button class="tab-btn ${filter === 'due' ? 'active' : ''}" data-inbox-filter="due" style="padding:5px 2px;font-size:10.5px;text-align:center">Due</button>
              <button class="tab-btn ${filter === 'replied' ? 'active' : ''}" data-inbox-filter="replied" style="padding:5px 2px;font-size:10.5px;text-align:center">Reply</button>
              <button class="tab-btn ${filter === 'dnc' ? 'active' : ''}" data-inbox-filter="dnc" style="padding:5px 2px;font-size:10.5px;text-align:center">DNC (${dncCount})</button>
            </div>
          </div>
          <div class="inbox-list">
            ${filteredContacts.map((c) => {
              const due = dueMap.get(c.id);
              const tier = String(c.tier || '').toUpperCase();
              const nicheMeta = getCoreNicheMeta(getCoreNicheBucket(c));
              return `
                <button class="inbox-thread-item ${c.id === activeId ? 'active' : ''}" data-select-thread="${esc(c.id)}">
                  <div class="flex items-center justify-between gap-2" style="width:100%">
                    <span class="font-semibold text-sm truncate">${esc(c.company)}</span>
                    <div class="flex items-center gap-1" style="flex-shrink:0">
                      ${tier ? `<span class="badge ${tierBadgeClass(tier)} mono" style="font-size:9px;padding:1px 5px">${esc(tier)}</span>` : ''}
                      ${due
                        ? `<span class="badge badge-amber" style="font-size:9.5px">⏰ ${due.daysInStage}d</span>`
                        : c.rating > 0
                          ? `<span class="mono text-xs" style="color:var(--amber)">★${c.rating.toFixed(1)}</span>`
                          : ''}
                    </div>
                  </div>
                  <div class="flex items-center justify-between gap-2 text-xs text-muted" style="width:100%">
                    <span class="truncate"><strong style="font-weight:600">${esc(nicheMeta.label)}</strong> · ${esc(c.industry)}${c.location ? ` · ${esc(c.location.split(',')[0])}` : ''}</span>
                    <span class="badge ${c.optedOut ? 'badge-red' : stageBadgeClass(c.stage)}" style="font-size:10px;padding:1px 6px;flex-shrink:0">${c.optedOut ? 'DNC' : esc(c.stage)}</span>
                  </div>
                </button>
              `;
            }).join('') || `<div class="text-muted text-sm" style="padding:18px">No leads match this filter.</div>`}
          </div>
        </div>

        <!-- Right Panel: Scraped Lead Intelligence + 1st/2nd/3rd Personalized Message Prep + Optional Reply Helper -->
        <div class="flex-col gap-4">
          ${activeContact ? `
            <!-- Lead Header & Scraped Intelligence Card -->
            <div class="card">
              <div class="flex items-start justify-between gap-3 flex-wrap">
                <div>
                  <div class="flex items-center gap-2 flex-wrap">
                    <h3 style="margin:0;font-size:18px;font-weight:750">${esc(activeContact.company)}</h3>
                    <span class="badge ${activeContact.platform === 'Google Maps' ? 'badge-brand' : 'badge-sky'}">${esc(activeContact.platform)}</span>
                    <span class="badge">${esc(activeContact.industry)}</span>
                    ${activeContact.rating > 0 ? `<span class="badge badge-amber mono">★ ${activeContact.rating.toFixed(1)} (${activeContact.reviewCount || 0} reviews)</span>` : ''}
                  </div>
                  <div class="text-xs text-muted mt-2 flex flex-wrap gap-3">
                    ${activeContact.name && activeContact.name !== activeContact.company ? `<span>👤 ${esc(activeContact.name)}</span>` : ''}
                    ${activeContact.location ? `<span>📍 ${esc(activeContact.location)}</span>` : ''}
                    ${activeContact.businessHours ? `<span>🕒 ${esc(activeContact.businessHours)}</span>` : ''}
                    ${activeContact.phone ? `<span class="mono">📞 ${esc(activeContact.phone)}</span>` : ''}
                    ${activeContact.email ? `<span>✉️ ${esc(activeContact.email)}</span>` : ''}
                  </div>
                </div>

                <div class="flex items-center gap-2 flex-wrap">
                  <select class="select" id="inbox-offer-select" title="Offer Variant (Personalised Offer Matrix)" style="width:180px;padding:6px 10px;font-size:12px">
                    ${OFFER_VARIANTS.map((v) => `<option value="${esc(v.id)}" ${(activeContact.offerVariant || recommendOfferVariant(activeContact)) === v.id ? 'selected' : ''}>🎯 ${esc(v.short)}</option>`).join('')}
                  </select>
                  <select class="select" id="inbox-stage-select" style="width:155px;padding:6px 10px;font-size:12.5px">
                    ${PIPELINE_STAGES.map((st, idx) => `<option value="${esc(st)}" ${activeContact.stage === st ? 'selected' : ''}>${idx + 1}. ${esc(st)}</option>`).join('')}
                  </select>
                  <button class="btn btn-xs ${activeContact.proposalRequestedAt ? 'btn-primary' : ''}" id="inbox-toggle-proposal" title="Start 24h Dial 1 SLA timer">${activeContact.proposalRequestedAt ? '⚡ Proposal Logged' : '+ Proposal Req'}</button>
                  <button class="btn btn-xs ${activeContact.optedOut ? 'btn-primary' : ''}" id="inbox-toggle-dnc" title="POPIA Do-Not-Contact toggle">${activeContact.optedOut ? 'Restore from DNC' : 'Opt Out (DNC)'}</button>
                  <button class="btn btn-xs btn-danger" id="inbox-del-contact">Delete</button>
                </div>
              </div>

              <!-- Opportunity Badges & Review Quote -->
              <div class="flex flex-wrap gap-2 mt-3">
                ${activeContact.tier ? `<span class="badge ${tierBadgeClass(activeContact.tier)} mono">Tier ${esc(activeContact.tier)}${activeContact.digitalGapScore ? ` · Gap ${activeContact.digitalGapScore}/10` : ''}</span>` : ''}
                ${activeContact.door ? `<span class="badge badge-sky">${esc(activeContact.door)}</span>` : ''}
                ${activeContact.optedOut ? `<span class="badge badge-red">POPIA DNC — Hidden from active Outreach</span>` : ''}
                ${(activeContact.opportunityFlags || []).map((f) => `<span class="badge ${f === 'Running Google Ads' ? 'badge-sky' : f === 'No Website' || f.startsWith('DIY') ? 'badge-amber' : 'badge-brand'}">${esc(f)}</span>`).join('')}
                ${activeContact.website ? `<a class="badge" href="${esc(activeContact.website.startsWith('http') ? activeContact.website : `https://${activeContact.website}`)}" target="_blank" style="color:var(--sage);text-decoration:none">🌐 ${esc(activeContact.website.replace(/^https?:\/\//, '').slice(0, 32))} ↗</a>` : ''}
                ${activeContact.googleMapsUrl ? `<a class="badge" href="${esc(activeContact.googleMapsUrl)}" target="_blank" style="color:var(--sky);text-decoration:none">🗺 Google Maps ↗</a>` : ''}
              </div>

              ${activeContact.reviewSnippet ? `
                <div class="text-xs mt-3" style="padding:9px 11px;border-radius:8px;background:var(--bg-subtle);border:1px solid var(--border);line-height:1.5">
                  <strong style="color:var(--sage)">Scraped Customer Review Hook:</strong> <em>"${esc(activeContact.reviewSnippet)}"</em>
                </div>
              ` : activeContact.extractedInfo ? `
                <div class="text-xs text-secondary mt-3" style="padding:9px 11px;border-radius:8px;background:var(--bg-subtle);border:1px solid var(--border);line-height:1.5">
                  <strong>Lead Intel:</strong> ${esc(activeContact.extractedInfo)}
                </div>
              ` : ''}

              ${dueInfo?.isDue ? `
                <div class="mt-3 flex items-center justify-between gap-2 flex-wrap" style="padding:10px 12px;border-radius:9px;background:var(--amber-soft);border:1px solid rgba(245,158,11,0.38)">
                  <div class="text-xs font-semibold" style="color:var(--amber)">
                    ⏰ Advice: ${esc(dueInfo.adviceText)} — copy the prepared ${esc(dueInfo.nextStage)} message below and move the stage once sent!
                  </div>
                  <button class="btn btn-xs btn-primary" data-jump-outreach-tab="${dueInfo.nextStage === '2nd Outreach' ? '2nd' : '3rd'}">Open ${esc(dueInfo.nextStage)} Draft</button>
                </div>
              ` : ''}
            </div>

            <!-- Personalized 1st / 2nd / 3rd Outreach Message Prep Card -->
            <div class="card">
              <div class="card-header flex-wrap">
                <div class="tabs">
                  <button class="tab-btn ${activeTab === '1st' ? 'active' : ''}" data-outreach-tab="1st">1st Outreach</button>
                  <button class="tab-btn ${activeTab === '2nd' ? 'active' : ''}" data-outreach-tab="2nd">2nd Outreach (4d)</button>
                  <button class="tab-btn ${activeTab === '3rd' ? 'active' : ''}" data-outreach-tab="3rd">3rd Outreach</button>
                  <button class="tab-btn ${activeTab === 'reply' ? 'active' : ''}" data-outreach-tab="reply">They Replied (AI)</button>
                </div>
                <div class="flex items-center gap-2">
                  ${seqCached ? `<span class="badge badge-brand">GPT (${esc(seqCached.model)})</span>` : `<span class="badge">Personalized</span>`}
                  <button class="btn btn-xs btn-primary" id="btn-ask-gpt-seq" ${isLoadingSeq ? 'disabled' : ''}>${icon('sparkles', 12)} ${isLoadingSeq ? 'Writing...' : 'Ask GPT to Rewrite'}</button>
                </div>
              </div>

              ${activeTab !== 'reply' && currentDraft ? `
                <div class="flex items-center justify-between gap-2 flex-wrap mb-2">
                  <span class="text-xs font-bold" style="color:var(--sage)">${esc(currentDraft.label)}</span>
                  <span class="badge">${esc(currentDraft.tone)}</span>
                </div>

                ${channel === 'email' ? `
                  <div class="field mb-2">
                    <label>Email Subject</label>
                    <input class="input" id="prep-msg-subject" value="${esc(currentDraft.subject || '')}" />
                  </div>
                ` : ''}

                <div class="field mb-3">
                  <label>Ready-to-Send ${channel === 'whatsapp' ? 'WhatsApp' : 'Email'} Message (editable)</label>
                  <textarea class="textarea" id="prep-msg-body" style="min-height:115px;line-height:1.55">${esc(currentDraft.body)}</textarea>
                </div>

                <div class="flex items-center justify-between gap-2 flex-wrap">
                  <div class="flex items-center gap-2 flex-wrap">
                    <button class="btn btn-primary btn-sm" id="btn-copy-prep">${icon('copy', 13)} Copy Message</button>
                    ${channel === 'whatsapp' && waNumber ? `<a class="btn btn-sm" id="btn-open-wa" href="https://wa.me/${encodeURIComponent(waNumber)}?text=${encodeURIComponent(currentDraft.body)}" target="_blank" rel="noopener">Open WhatsApp ↗</a>` : ''}
                    ${channel === 'email' && activeContact.email ? `<a class="btn btn-sm" id="btn-open-email" href="mailto:${encodeURIComponent(activeContact.email)}?subject=${encodeURIComponent(currentDraft.subject || '')}&body=${encodeURIComponent(currentDraft.body)}">Open Email ↗</a>` : ''}
                  </div>
                  <button class="btn btn-sm" id="btn-copy-and-move" data-target-stage="${esc(nextStageForTab)}">
                    ${icon('check', 13)} Copy &amp; Move → ${esc(nextStageForTab)}
                  </button>
                </div>
              ` : `
                <!-- Optional "They Replied → Get 3 AI Replies" Helper -->
                <div class="field mb-3">
                  <label>Paste what ${esc(activeContact.company)} replied (WhatsApp or Email)</label>
                  <textarea class="textarea" id="reply-paste-input" style="min-height:80px" placeholder="e.g. Hi, how much do you charge for a website and booking system?">${esc(replyPasteText)}</textarea>
                </div>
                <div class="flex items-center justify-between gap-2 flex-wrap mb-3">
                  <button class="btn btn-primary btn-sm" id="btn-gen-ai-replies" ${isLoadingReply ? 'disabled' : ''}>${icon('sparkles', 13)} ${isLoadingReply ? 'Thinking...' : 'Generate 3 AI Replies'}</button>
                  <button class="btn btn-sm" id="btn-mark-replied">${icon('check', 13)} Move Lead → Replied Stage</button>
                </div>

                ${replyCached?.replies?.length ? `
                  <div class="flex-col gap-2">
                    ${replyCached.replies.map((r, idx) => `
                      <div class="reply-card">
                        <div class="flex items-center justify-between gap-2">
                          <span class="font-semibold text-xs" style="color:var(--sage)">${esc(r.label)}</span>
                          <span class="badge" style="font-size:10px">${esc(r.tone)}</span>
                        </div>
                        ${r.subject ? `<div class="text-xs font-semibold">Subject: ${esc(r.subject)}</div>` : ''}
                        <div class="text-xs" style="line-height:1.5;white-space:pre-wrap">${esc(r.body)}</div>
                        <div class="flex items-center gap-2 flex-wrap">
                          <button class="btn btn-xs btn-primary" data-copy-ai-reply="${idx}">${icon('copy', 12)} Copy</button>
                          ${channel === 'whatsapp' && waNumber ? `<a class="btn btn-xs" href="https://wa.me/${encodeURIComponent(waNumber)}?text=${encodeURIComponent(r.body)}" target="_blank" rel="noopener">WhatsApp ↗</a>` : ''}
                          ${channel === 'email' && activeContact.email ? `<a class="btn btn-xs" href="mailto:${encodeURIComponent(activeContact.email)}?subject=${encodeURIComponent(r.subject || '')}&body=${encodeURIComponent(r.body)}">Email ↗</a>` : ''}
                        </div>
                      </div>
                    `).join('')}
                  </div>
                ` : `<div class="text-xs text-muted">Paste the lead’s reply above and click <strong>Generate 3 AI Replies</strong> to get ready-to-copy responses.</div>`}
              `}
            </div>
          ` : `<div class="card text-muted">Select a lead on the left to prepare personalized outreach messages.</div>`}
        </div>
      </div>
    `}
  `;
}

export function bindInbox(root) {
  const channel = store.ui.inboxChannel === 'email' ? 'email' : 'whatsapp';

  root.querySelectorAll('[data-go]').forEach((btn) => {
    btn.addEventListener('click', () => store.navigate(btn.getAttribute('data-go')));
  });

  root.querySelectorAll('[data-inbox-channel]').forEach((btn) => {
    btn.addEventListener('click', () => store.setUi({ inboxChannel: btn.getAttribute('data-inbox-channel') }));
  });

  root.querySelectorAll('[data-inbox-filter]').forEach((btn) => {
    btn.addEventListener('click', () => store.setUi({ inboxFilter: btn.getAttribute('data-inbox-filter') }));
  });

  root.querySelectorAll('[data-inbox-niche]').forEach((btn) => {
    btn.addEventListener('click', () => {
      nicheFocusFilter = btn.getAttribute('data-inbox-niche') || 'all';
      store.setUi({ inboxContactId: null });
    });
  });

  root.querySelector('#outreach-search')?.addEventListener('input', (e) => {
    searchLeadQ = e.target.value;
    store.emit();
    const el = document.querySelector('#outreach-search');
    if (el) {
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    }
  });

  root.querySelectorAll('[data-select-thread]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-select-thread');
      const c = store.state.contacts.find((x) => x.id === id);
      let nextTab = '1st';
      if (c?.stage === '1st Outreach') nextTab = '2nd';
      else if (c?.stage === '2nd Outreach') nextTab = '3rd';
      else if (c?.stage === 'Replied') nextTab = 'reply';
      replyPasteText = '';
      store.setUi({ inboxContactId: id, outreachStageTab: nextTab });
    });
  });

  root.querySelectorAll('[data-outreach-tab]').forEach((btn) => {
    btn.addEventListener('click', () => store.setUi({ outreachStageTab: btn.getAttribute('data-outreach-tab') }));
  });

  root.querySelectorAll('[data-jump-outreach-tab]').forEach((btn) => {
    btn.addEventListener('click', () => store.setUi({ outreachStageTab: btn.getAttribute('data-jump-outreach-tab') }));
  });

  const activeContact = store.state.contacts.find((c) => c.id === store.ui.inboxContactId) || store.state.contacts[0];
  if (!activeContact) return;

  root.querySelector('#inbox-offer-select')?.addEventListener('change', (e) => {
    const offerVariant = e.target.value;
    gptSeqCache.delete(`${activeContact.id}:${channel}`);
    store.update((s) => ({
      ...s,
      contacts: s.contacts.map((x) => (x.id === activeContact.id ? { ...x, offerVariant } : x)),
    }));
    showToast(`Offer variant set for ${activeContact.company}`);
  });

  root.querySelector('#inbox-stage-select')?.addEventListener('change', (e) => {
    moveLeadStageManually(activeContact.id, e.target.value);
  });

  root.querySelector('#inbox-toggle-proposal')?.addEventListener('click', () => {
    const nowIso = new Date().toISOString();
    const clearing = Boolean(activeContact.proposalRequestedAt);
    store.update((s) => ({
      ...s,
      contacts: s.contacts.map((x) =>
        x.id === activeContact.id
          ? { ...x, proposalRequestedAt: clearing ? null : nowIso }
          : x
      ),
      automationLog: [
        { id: `al_${Date.now()}`, timestamp: nowIso, text: `${activeContact.company}: ${clearing ? 'Cleared proposal request SLA.' : 'Logged Proposal Requested (24h Dial 1 SLA started).'}` },
        ...(s.automationLog || []),
      ].slice(0, 40),
    }));
    showToast(clearing ? 'Cleared proposal SLA timer' : `Dial 1 SLA started — send quote to ${activeContact.company} within 24h!`);
  });

  root.querySelector('#inbox-toggle-dnc')?.addEventListener('click', () => {
    const nextOpt = !activeContact.optedOut;
    const nowIso = new Date().toISOString();
    store.update((s) => ({
      ...s,
      contacts: s.contacts.map((x) =>
        x.id === activeContact.id ? { ...x, optedOut: nextOpt } : x
      ),
      automationLog: [
        { id: `al_${Date.now()}`, timestamp: nowIso, text: `${activeContact.company}: ${nextOpt ? 'Marked POPIA Opt-Out (DNC).' : 'Restored from DNC list.'}` },
        ...(s.automationLog || []),
      ].slice(0, 40),
    }));
    if (nextOpt && store.ui.inboxFilter !== 'dnc') {
      store.setUi({ inboxContactId: null });
    }
    showToast(nextOpt ? `${activeContact.company} moved to POPIA DNC (hidden from Outreach)` : `${activeContact.company} restored from DNC`);
  });

  root.querySelector('#inbox-del-contact')?.addEventListener('click', () => {
    const id = activeContact.id;
    store.update(
      (s) => ({
        ...s,
        contacts: s.contacts.filter((c) => c.id !== id),
        messages: s.messages.filter((m) => m.contactId !== id),
        meetings: s.meetings.filter((mt) => mt.contactId !== id),
      }),
      { immediate: true }
    );
    store.setUi({ inboxContactId: null });
    showToast(`Deleted ${activeContact.company} & synced to Supabase`);
  });

  root.querySelector('#btn-ask-gpt-seq')?.addEventListener('click', () => {
    fetchGptSequence(activeContact, channel);
  });

  const getEditedDraftText = () => {
    const body = root.querySelector('#prep-msg-body')?.value || '';
    const subj = root.querySelector('#prep-msg-subject')?.value || '';
    return channel === 'email' && subj ? `Subject: ${subj}\n\n${body}` : body;
  };

  // Keep WhatsApp / Email launch links synced if user edits message text
  root.querySelector('#prep-msg-body')?.addEventListener('input', (e) => {
    const val = e.target.value;
    const waLink = root.querySelector('#btn-open-wa');
    if (waLink) {
      const waNum = normalizePhone(activeContact.phone).replace(/^\+/, '');
      waLink.href = `https://wa.me/${encodeURIComponent(waNum)}?text=${encodeURIComponent(val)}`;
    }
  });

  root.querySelector('#btn-copy-prep')?.addEventListener('click', () => {
    const txt = getEditedDraftText();
    if (txt) copyText(txt, 'Copied personalized outreach message!');
  });

  root.querySelector('#btn-copy-and-move')?.addEventListener('click', (e) => {
    const targetStage = e.currentTarget.getAttribute('data-target-stage') || '1st Outreach';
    const txt = getEditedDraftText();
    if (txt) copyText(txt, `Copied & moved ${activeContact.company} → ${targetStage}`);
    moveLeadStageManually(activeContact.id, targetStage);
  });

  // Reply Helper bindings
  root.querySelector('#reply-paste-input')?.addEventListener('input', (e) => {
    replyPasteText = e.target.value;
  });

  root.querySelector('#btn-gen-ai-replies')?.addEventListener('click', () => {
    const pasted = root.querySelector('#reply-paste-input')?.value || replyPasteText;
    replyPasteText = pasted;
    fetchGptReplies(activeContact, pasted, channel);
  });

  root.querySelector('#btn-mark-replied')?.addEventListener('click', () => {
    moveLeadStageManually(activeContact.id, 'Replied');
  });

  const replyCached = gptReplyCache.get(`${activeContact.id}:${channel}`);
  root.querySelectorAll('[data-copy-ai-reply]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const r = replyCached?.replies?.[Number(btn.getAttribute('data-copy-ai-reply'))];
      if (!r) return;
      const full = r.subject ? `Subject: ${r.subject}\n\n${r.body}` : r.body;
      copyText(full, `Copied "${r.label}"!`);
    });
  });
}
