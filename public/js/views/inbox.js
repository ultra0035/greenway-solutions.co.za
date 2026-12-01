// Outreach & Reply Desk — Zero External APIs!
// Founder logs initial outbound messages & customer replies manually; AI auto-generates 3 tailored replies.
// After 4 days with no activity/reply, leads auto-advance to 2nd/3rd Outreach with an UNSENT draft waiting to be Marked as Sent.

import { esc, formatCompact, formatTimeShort, formatDate, daysSince, stageBadgeClass, PIPELINE_STAGES, FOLLOWUP_DAYS, todayIso } from '../data.js';
import {
  generateThreeReplies,
  logManualOutbound,
  logCustomerReply,
  runFourDayFollowUpCheck,
  markUnsentMessageAsSent,
  normalizePhone,
  computeAnalytics,
} from '../engine.js';
import { icon } from '../icons.js';
import { store, copyText, showToast } from '../store.js';

let composerMode = 'reply'; // 'outbound' | 'reply'
const gptRepliesCache = new Map(); // key: `${contactId}:${channel}` -> { replies, model, live }
let isGeneratingGpt = false;

async function fetchGptReplies(contact, allContactMsgs, channel) {
  if (!contact) return;
  const cacheKey = `${contact.id}:${channel}`;
  isGeneratingGpt = true;
  store.emit();

  try {
    const res = await fetch('/api/agent/generate-replies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contact,
        messages: allContactMsgs,
        channel,
      }),
    });
    const payload = await res.json().catch(() => ({}));
    if (res.ok && Array.isArray(payload.replies) && payload.replies.length) {
      gptRepliesCache.set(cacheKey, {
        replies: payload.replies,
        model: payload.model || 'gpt-4o-mini',
        live: true,
      });
      showToast(`OpenAI ${payload.model || 'GPT'} generated 3 tailored replies!`);
    } else if (res.status === 503 && payload.configured === false) {
      gptRepliesCache.delete(cacheKey);
      showToast('Using smart local drafts — add OPENAI_API_KEY in Vercel for live GPT replies');
    } else {
      showToast(payload.error || 'GPT request failed — showing smart local drafts');
    }
  } catch {
    showToast('Offline / local mode — showing smart local drafts');
  } finally {
    isGeneratingGpt = false;
    store.emit();
  }
}

export function renderInbox() {
  const { state, ui } = store;
  const channel = ui.inboxChannel === 'email' ? 'email' : 'whatsapp';
  const filter = ui.inboxFilter || 'all';
  const stats = computeAnalytics(state);
  const waStats = stats.channelStats[0] || { outboundMessages: 0, inboundMessages: 0, responseRatePct: 0 };
  const emStats = stats.channelStats[1] || { outboundMessages: 0, inboundMessages: 0, responseRatePct: 0 };

  const allUnsent = state.messages.filter((m) => m.status === 'unsent');
  const waitingForReplyCount = state.contacts.filter(
    (c) => (c.stage === '1st Outreach' || c.stage === '2nd Outreach') && c.lastOutboundAt && (!c.lastInboundAt || c.lastInboundAt < c.lastOutboundAt)
  ).length;

  const contacts = [...state.contacts].sort((a, b) => {
    const aUnsent = allUnsent.some((m) => m.contactId === a.id) ? 1 : 0;
    const bUnsent = allUnsent.some((m) => m.contactId === b.id) ? 1 : 0;
    if (bUnsent !== aUnsent) return bUnsent - aUnsent;
    return (b.lastInboundAt || b.lastOutboundAt || b.saveDate || '').localeCompare(
      a.lastInboundAt || a.lastOutboundAt || a.saveDate || ''
    );
  });

  const filteredContacts = contacts.filter((c) => {
    if (filter === 'unsent') return allUnsent.some((m) => m.contactId === c.id);
    if (filter === 'replied') return Boolean(c.lastInboundAt);
    if (filter === 'waiting') return Boolean(c.lastOutboundAt && (!c.lastInboundAt || c.lastInboundAt < c.lastOutboundAt));
    return true;
  });

  const activeId = ui.inboxContactId && contacts.some((c) => c.id === ui.inboxContactId)
    ? ui.inboxContactId
    : filteredContacts[0]?.id || contacts[0]?.id;

  const activeContact = contacts.find((c) => c.id === activeId) || null;
  const allContactMsgs = activeContact
    ? state.messages
        .filter((m) => m.contactId === activeContact.id)
        .sort((a, b) => (a.sentAt || a.timestamp || '').localeCompare(b.sentAt || b.timestamp || ''))
    : [];
  const channelMsgs = allContactMsgs.filter((m) => m.channel === channel && m.status !== 'unsent');
  const unsentDraft = activeContact
    ? allContactMsgs.find((m) => m.status === 'unsent')
    : null;

  const gptCached = activeContact ? gptRepliesCache.get(`${activeContact.id}:${channel}`) : null;
  const replies = gptCached?.replies?.length
    ? gptCached.replies
    : activeContact
      ? generateThreeReplies(activeContact, allContactMsgs, ui.replyVariation || 0, channel)
      : [];
  const isGptLive = Boolean(gptCached?.live);
  const gptModelName = gptCached?.model || 'gpt-4o-mini';
  const waNumber = activeContact ? normalizePhone(activeContact.phone).replace(/^\+/, '') : '';
  const silentDays = activeContact?.lastOutboundAt && (!activeContact.lastInboundAt || activeContact.lastInboundAt < activeContact.lastOutboundAt)
    ? daysSince(activeContact.lastOutboundAt)
    : null;

  return `
    <div class="flex items-center justify-between flex-wrap gap-3 mb-4">
      <div>
        <h2 style="margin:0;font-size:21px;font-weight:750;letter-spacing:-0.025em">Outreach & Reply Desk</h2>
        <p class="text-muted text-sm" style="margin:3px 0 0">Log your initial messages & customer replies manually — AI drafts 3 responses, and ${FOLLOWUP_DAYS} days of silence auto-prepares an <strong>Unsent</strong> follow-up.</p>
      </div>
      <div class="flex items-center gap-2 flex-wrap">
        <button class="btn btn-sm" id="inbox-check-4day">${icon('clock', 14)} Check ${FOLLOWUP_DAYS}-Day Follow-Ups</button>
        <div class="channel-switcher" role="tablist" aria-label="Outreach Channel">
          <button class="channel-tab ${channel === 'whatsapp' ? 'active-wa' : ''}" data-inbox-channel="whatsapp" role="tab">
            ${icon('phone', 14)}
            <span>WhatsApp</span>
            ${stats.unsentWa ? `<span class="badge badge-amber mono">${stats.unsentWa} unsent</span>` : ''}
          </button>
          <button class="channel-tab ${channel === 'email' ? 'active-email' : ''}" data-inbox-channel="email" role="tab">
            ${icon('mail', 14)}
            <span>Email</span>
            ${stats.unsentEmail ? `<span class="badge badge-amber mono">${stats.unsentEmail} unsent</span>` : ''}
          </button>
        </div>
      </div>
    </div>

    <!-- Top KPI Metric Score Cards -->
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label"><span>Unsent Follow-Ups</span><span class="badge badge-amber">${FOLLOWUP_DAYS}-Day Rule</span></div>
        <div class="kpi-value">${stats.unsentCount}</div>
        <div class="kpi-meta">Prepared drafts waiting to be marked Sent</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Awaiting Lead Reply</span><span class="badge badge-sky">Clock Running</span></div>
        <div class="kpi-value">${waitingForReplyCount}</div>
        <div class="kpi-meta">Auto-moves after ${FOLLOWUP_DAYS} days of silence</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>WhatsApp Response Rate</span><span class="badge badge-brand">Manual Log</span></div>
        <div class="kpi-value">${waStats.responseRatePct}%</div>
        <div class="kpi-meta">${waStats.outboundMessages} sent · ${waStats.inboundMessages} replies logged</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Email Response Rate</span><span class="badge">Manual Log</span></div>
        <div class="kpi-value">${emStats.responseRatePct}%</div>
        <div class="kpi-meta">${emStats.outboundMessages} sent · ${emStats.inboundMessages} replies logged</div>
      </div>
    </div>

    ${!state.contacts.length ? `
      <div class="card" style="text-align:center;padding:44px 20px">
        <h3 style="margin:0 0 6px;font-size:17px">No Leads Added Yet</h3>
        <p class="text-muted text-sm" style="max-width:440px;margin:0 auto 16px">
          Add your first contact or drop TikTok/Facebook screenshots into the Lead Sorter Agent to start logging outreach and generating AI replies.
        </p>
        <div class="flex justify-center gap-2 flex-wrap" style="justify-content:center">
          <button class="btn btn-primary" data-go="contacts">${icon('plus')} Add First Contact</button>
          <button class="btn" data-go="lead-sorter">${icon('sparkles')} Open Lead Sorter</button>
        </div>
      </div>
    ` : `
      <div class="inbox-layout">
        <!-- Left Pane: Leads & Unsent Queue -->
        <div class="inbox-pane">
          <div style="padding:11px 12px;border-bottom:1px solid var(--border)">
            <div class="tabs" style="width:100%">
              <button class="tab-btn ${filter === 'all' ? 'active' : ''}" data-inbox-filter="all">All (${contacts.length})</button>
              <button class="tab-btn ${filter === 'unsent' ? 'active' : ''}" data-inbox-filter="unsent">Unsent (${allUnsent.length})</button>
              <button class="tab-btn ${filter === 'waiting' ? 'active' : ''}" data-inbox-filter="waiting">Waiting</button>
              <button class="tab-btn ${filter === 'replied' ? 'active' : ''}" data-inbox-filter="replied">Replied</button>
            </div>
          </div>
          <div class="inbox-list">
            ${filteredContacts.map((c) => {
              const hasUnsent = allUnsent.some((m) => m.contactId === c.id);
              const days = c.lastOutboundAt && (!c.lastInboundAt || c.lastInboundAt < c.lastOutboundAt) ? daysSince(c.lastOutboundAt) : null;
              return `
                <button class="inbox-thread-item ${c.id === activeId ? 'active' : ''}" data-select-thread="${esc(c.id)}">
                  <div class="flex items-center justify-between gap-2" style="width:100%">
                    <span class="font-semibold text-sm truncate">${esc(c.company)}</span>
                    ${hasUnsent ? `<span class="badge badge-amber" style="font-size:10px">UNSENT</span>` : days !== null ? `<span class="mono text-xs text-muted">${days}d</span>` : ''}
                  </div>
                  <div class="flex items-center justify-between gap-2 text-xs text-muted" style="width:100%">
                    <span class="truncate">${esc(c.name)}</span>
                    <span class="badge ${stageBadgeClass(c.stage)}" style="font-size:10px;padding:1px 6px">${esc(c.stage)}</span>
                  </div>
                </button>
              `;
            }).join('') || `<div class="text-muted text-sm" style="padding:18px">No leads match this filter.</div>`}
          </div>
        </div>

        <!-- Center Pane: Unsent Draft Banner + Conversation Log + Manual Reply/Outbound Composer -->
        <div class="inbox-pane">
          ${activeContact ? `
            <div style="padding:12px 16px;border-bottom:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
              <div>
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="badge ${channel === 'whatsapp' ? 'badge-brand' : 'badge-sky'}">${channel === 'whatsapp' ? 'WhatsApp' : 'Email'}</span>
                  <span class="font-bold" style="font-size:15px">${esc(activeContact.company)}</span>
                  <span class="text-muted text-xs">${esc(activeContact.name)}</span>
                  ${silentDays !== null ? `<span class="badge ${silentDays >= FOLLOWUP_DAYS ? 'badge-amber' : ''}">${silentDays}d since sent</span>` : ''}
                </div>
                <div class="text-xs text-muted mt-2">
                  ${activeContact.phone ? `<span class="mono">${esc(activeContact.phone)}</span>` : 'No phone'} · ${activeContact.email ? esc(activeContact.email) : 'No email'}
                </div>
              </div>
              <select class="select" id="inbox-stage-select" style="width:165px;padding:5px 8px;font-size:12px">
                ${PIPELINE_STAGES.map((st) => `<option value="${esc(st)}" ${activeContact.stage === st ? 'selected' : ''}>${esc(st)}</option>`).join('')}
              </select>
            </div>

            ${unsentDraft ? `
              <div style="padding:12px 14px;background:var(--amber-soft);border-bottom:1px solid rgba(245,158,11,0.35)">
                <div class="flex items-center justify-between gap-2 flex-wrap mb-2" style="margin-bottom:6px">
                  <span class="font-bold text-xs" style="color:var(--amber)">⏰ UNSENT ${esc(activeContact.stage.toUpperCase())} FOLLOW-UP READY (4+ DAYS NO REPLY)</span>
                  <span class="badge badge-amber">UNSENT</span>
                </div>
                <textarea class="textarea" id="unsent-draft-body" style="min-height:64px;background:var(--surface)">${esc(unsentDraft.body)}</textarea>
                <div class="flex items-center gap-2 flex-wrap mt-2">
                  <button class="btn btn-xs" id="unsent-copy-btn">${icon('copy', 12)} Copy</button>
                  ${waNumber ? `<a class="btn btn-xs" id="unsent-wa-link" href="https://wa.me/${encodeURIComponent(waNumber)}?text=${encodeURIComponent(unsentDraft.body)}" target="_blank" rel="noopener">Open WhatsApp ↗</a>` : ''}
                  ${activeContact.email ? `<a class="btn btn-xs" href="mailto:${encodeURIComponent(activeContact.email)}?subject=${encodeURIComponent(unsentDraft.subject || 'Follow up — ' + activeContact.company)}&body=${encodeURIComponent(unsentDraft.body)}">Open Email ↗</a>` : ''}
                  <button class="btn btn-xs btn-danger" id="unsent-del-btn" data-msg-id="${esc(unsentDraft.id)}">Delete Draft</button>
                  <button class="btn btn-xs btn-primary" id="unsent-mark-sent" data-msg-id="${esc(unsentDraft.id)}" style="margin-left:auto">${icon('check', 12)} Mark as Sent</button>
                </div>
              </div>
            ` : ''}

            <div class="chat-stream" id="inbox-chat-stream">
              ${channelMsgs.length ? channelMsgs.map((m) => `
                <div class="msg-bubble ${m.direction}" style="${channel === 'email' ? 'max-width:94%;width:94%' : ''}">
                  <div class="msg-meta">
                    <span class="badge ${m.direction === 'outbound' ? 'badge-brand' : 'badge-sky'}" style="font-size:10px;padding:1px 6px">
                      ${m.direction === 'outbound' ? 'You · Sent' : 'Customer Reply'}
                    </span>
                    <span class="mono" style="margin-left:auto">${formatDate(m.sentAt || m.timestamp)} ${formatTimeShort(m.sentAt || m.timestamp)}</span>
                    <button class="btn btn-xs btn-ghost" data-del-msg="${esc(m.id)}" title="Delete message" style="padding:1px 5px;min-height:auto">✕</button>
                  </div>
                  ${m.subject ? `<div class="font-bold text-xs" style="margin-bottom:5px">Subject: ${esc(m.subject)}</div>` : ''}
                  <div style="white-space:pre-wrap">${esc(m.body)}</div>
                </div>
                ${m.automationNote ? `<div class="auto-chip">⚡ ${esc(m.automationNote)}</div>` : ''}
              `).join('') : `
                <div style="margin:auto;text-align:center;max-width:390px" class="text-muted">
                  <div class="text-sm">No ${channel === 'whatsapp' ? 'WhatsApp' : 'Email'} messages logged yet for <strong>${esc(activeContact.company)}</strong>.</div>
                  <div class="text-xs mt-2">Copy a starter message from the right panel, send it on your phone/email, then log it below as <strong>Sent</strong> to start the ${FOLLOWUP_DAYS}-day follow-up clock.</div>
                </div>
              `}
            </div>

            <!-- Manual Outbound / Customer Reply Logger -->
            <div style="padding:12px 14px;border-top:1px solid var(--border);background:var(--bg-subtle)">
              <div class="flex items-center justify-between gap-2 flex-wrap" style="margin-bottom:8px">
                <div class="tabs">
                  <button class="tab-btn ${composerMode === 'outbound' ? 'active' : ''}" data-comp-mode="outbound">1. Log My Sent Message</button>
                  <button class="tab-btn ${composerMode === 'reply' ? 'active' : ''}" data-comp-mode="reply">2. Log Customer Reply</button>
                </div>
                ${composerMode === 'outbound' ? `
                  <label class="flex items-center gap-2 text-xs text-muted">
                    <span>Sent Date:</span>
                    <input type="date" id="log-sent-date" class="input mono" value="${todayIso()}" style="width:138px;padding:4px 7px;font-size:11.5px" />
                  </label>
                ` : `<span class="text-xs text-muted">Paste lead reply → AI generates 3 responses</span>`}
              </div>
              ${channel === 'email' ? `<input class="input" id="log-msg-subject" style="margin-bottom:6px" placeholder="Email subject line (optional)" />` : ''}
              <textarea class="textarea" id="log-msg-body" style="min-height:62px" placeholder="${composerMode === 'outbound' ? 'Paste the initial message or follow-up you sent manually...' : 'Paste what the customer replied so AI generates 3 tailored replies...'}"></textarea>
              <div class="flex justify-end gap-2 mt-2">
                ${composerMode === 'outbound' ? `
                  <button class="btn btn-sm btn-primary" id="btn-log-outbound">${icon('check')} Save as Sent (Start ${FOLLOWUP_DAYS}d Clock)</button>
                ` : `
                  <button class="btn btn-sm btn-primary" id="btn-log-reply">${icon('sparkles')} Log Customer Reply & Generate 3 AI Replies</button>
                `}
              </div>
            </div>
          ` : `<div style="padding:28px" class="text-muted">Select a contact to log outreach & replies.</div>`}
        </div>

        <!-- Right Pane: 3 AI-Prepared Replies (OpenAI GPT) -->
        <div class="inbox-pane copilot-pane">
          ${activeContact ? `
            <div style="padding:12px 14px;border-bottom:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;gap:8px">
              <div>
                <div class="flex items-center gap-2">
                  <span class="font-bold text-sm">3 AI ${channel === 'whatsapp' ? 'WhatsApp' : 'Email'} Replies</span>
                  ${isGptLive ? `<span class="badge badge-brand" style="font-size:10px">GPT (${esc(gptModelName)})</span>` : `<span class="badge" style="font-size:10px">Draft</span>`}
                </div>
                <div class="text-xs text-muted">${isGeneratingGpt ? 'OpenAI GPT is writing 3 tailored replies...' : 'Powered by OpenAI GPT · Copy & send manually'}</div>
              </div>
              <button class="btn btn-xs btn-primary" id="copilot-regen" ${isGeneratingGpt ? 'disabled' : ''}>${icon('sparkles', 12)} ${isGeneratingGpt ? 'Thinking...' : 'Ask GPT'}</button>
            </div>
            <div style="padding:12px 14px;overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:10px">
              ${replies.map((r, i) => `
                <div class="reply-card">
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-semibold text-xs" style="color:${channel === 'whatsapp' ? 'var(--sage)' : 'var(--sky)'}">${esc(r.label)}</span>
                    <span class="badge" style="font-size:10px">${esc(r.tone)}</span>
                  </div>
                  ${r.subject ? `<div class="text-xs font-semibold">Subj: ${esc(r.subject)}</div>` : ''}
                  <div class="text-xs" style="line-height:1.5;white-space:pre-wrap">${esc(r.body)}</div>
                  <div class="flex items-center gap-2 flex-wrap">
                    <button class="btn btn-xs btn-primary" data-copy-reply="${i}">${icon('copy', 12)} Copy</button>
                    <button class="btn btn-xs" data-use-draft="${i}">Mark Sent</button>
                    ${channel === 'whatsapp' && waNumber ? `<a class="btn btn-xs" href="https://wa.me/${encodeURIComponent(waNumber)}?text=${encodeURIComponent(r.body)}" target="_blank" rel="noopener">WhatsApp ↗</a>` : ''}
                    ${channel === 'email' && activeContact.email ? `<a class="btn btn-xs" href="mailto:${encodeURIComponent(activeContact.email)}?subject=${encodeURIComponent(r.subject || 'Greenway Solutions')}&body=${encodeURIComponent(r.body)}">Email ↗</a>` : ''}
                  </div>
                </div>
              `).join('')}

              <div style="margin-top:6px;padding-top:12px;border-top:1px solid var(--border)">
                <div class="text-xs font-bold uppercase text-muted" style="letter-spacing:0.06em;margin-bottom:8px">Lead Dossier</div>
                <div class="flex-col gap-2 text-xs">
                  <div class="flex justify-between"><span class="text-muted">Platform</span><span class="font-semibold">${esc(activeContact.platform)} ${activeContact.handle ? `(${esc(activeContact.handle)})` : ''}</span></div>
                  <div class="flex justify-between"><span class="text-muted">Audience</span><span class="mono">${formatCompact(activeContact.followers)} fol · ${formatCompact(activeContact.likes)} likes</span></div>
                  <div class="flex justify-between"><span class="text-muted">Website</span><span>${activeContact.website ? esc(activeContact.website.replace(/^https?:\/\//, '')) : '<span style="color:var(--amber)">None</span>'}</span></div>
                  <div class="flex justify-between"><span class="text-muted">Save Date</span><span class="mono">${esc(activeContact.saveDate)}</span></div>
                  <div class="flex gap-2 mt-2">
                    <button class="btn btn-sm" id="inbox-book-meeting" style="flex:1">${icon('calendar')} Book Meeting</button>
                    <button class="btn btn-sm btn-danger" id="inbox-del-contact">Delete Lead</button>
                  </div>
                </div>
              </div>
            </div>
          ` : ''}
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

  root.querySelector('#inbox-check-4day')?.addEventListener('click', () => {
    const res = runFourDayFollowUpCheck(store.state);
    if (res.movedCount > 0) {
      store.update(res.state);
      showToast(`${res.movedCount} silent lead(s) moved & UNSENT follow-ups prepared!`);
    } else {
      showToast(`Checked all leads — no leads have crossed ${FOLLOWUP_DAYS} days without a reply yet.`);
    }
  });

  root.querySelectorAll('[data-inbox-channel]').forEach((btn) => {
    btn.addEventListener('click', () => store.setUi({ inboxChannel: btn.getAttribute('data-inbox-channel'), replyVariation: 0 }));
  });

  root.querySelectorAll('[data-inbox-filter]').forEach((btn) => {
    btn.addEventListener('click', () => store.setUi({ inboxFilter: btn.getAttribute('data-inbox-filter') }));
  });

  root.querySelectorAll('[data-select-thread]').forEach((btn) => {
    btn.addEventListener('click', () => store.setUi({ inboxContactId: btn.getAttribute('data-select-thread'), replyVariation: 0 }));
  });

  root.querySelectorAll('[data-comp-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      composerMode = btn.getAttribute('data-comp-mode');
      store.emit();
    });
  });

  const activeContact = store.state.contacts.find((c) => c.id === store.ui.inboxContactId) || store.state.contacts[0];
  if (!activeContact) return;

  root.querySelector('#inbox-stage-select')?.addEventListener('change', (e) => {
    const stage = e.target.value;
    store.update((s) => ({
      ...s,
      contacts: s.contacts.map((c) => (c.id === activeContact.id ? { ...c, stage } : c)),
    }));
    showToast(`Moved ${activeContact.company} → ${stage}`);
  });

  // Unsent 4-day follow-up actions
  root.querySelector('#unsent-copy-btn')?.addEventListener('click', () => {
    const body = root.querySelector('#unsent-draft-body')?.value || '';
    if (body) copyText(body, 'Copied UNSENT follow-up — send it manually, then click Mark as Sent');
  });

  root.querySelector('#unsent-del-btn')?.addEventListener('click', (e) => {
    const msgId = e.currentTarget.getAttribute('data-msg-id');
    store.update((s) => ({ ...s, messages: s.messages.filter((m) => m.id !== msgId) }));
    showToast('Unsent draft deleted (syncing to Supabase)');
  });

  root.querySelectorAll('[data-del-msg]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const msgId = btn.getAttribute('data-del-msg');
      store.update((s) => ({ ...s, messages: s.messages.filter((m) => m.id !== msgId) }));
      showToast('Message deleted (syncing to Supabase)');
    });
  });

  root.querySelector('#inbox-del-contact')?.addEventListener('click', () => {
    const id = activeContact.id;
    store.update((s) => ({
      ...s,
      contacts: s.contacts.filter((c) => c.id !== id),
      messages: s.messages.filter((m) => m.contactId !== id),
      meetings: s.meetings.filter((mt) => mt.contactId !== id),
    }));
    store.setUi({ inboxContactId: null });
    showToast(`Deleted ${activeContact.company} (syncing to Supabase)`);
  });

  root.querySelector('#unsent-mark-sent')?.addEventListener('click', (e) => {
    const msgId = e.currentTarget.getAttribute('data-msg-id');
    const editedBody = root.querySelector('#unsent-draft-body')?.value ?? null;
    store.update((s) => markUnsentMessageAsSent(s, msgId, editedBody));
    showToast('Follow-up marked as SENT — new 4-day clock started!');
  });

  // Manual Outbound / Customer Reply logging
  root.querySelector('#btn-log-outbound')?.addEventListener('click', () => {
    const body = root.querySelector('#log-msg-body')?.value?.trim();
    const subject = root.querySelector('#log-msg-subject')?.value?.trim();
    const dateVal = root.querySelector('#log-sent-date')?.value;
    if (!body) {
      showToast('Paste or type the outbound message you sent first');
      return;
    }
    const sentAtIso = dateVal && dateVal !== todayIso() ? `${dateVal}T09:00:00.000Z` : new Date().toISOString();
    store.update((s) => {
      const logged = logManualOutbound(s, {
        contactId: activeContact.id,
        channel,
        body,
        subject,
        sentAt: sentAtIso,
      });
      // Immediately check 4-day rule in case founder logged a message sent 4+ days ago!
      return runFourDayFollowUpCheck(logged).state;
    });
    showToast(`Logged sent ${channel === 'whatsapp' ? 'WhatsApp' : 'Email'} message!`);
  });

  root.querySelector('#btn-log-reply')?.addEventListener('click', () => {
    const body = root.querySelector('#log-msg-body')?.value?.trim();
    const subject = root.querySelector('#log-msg-subject')?.value?.trim();
    if (!body) {
      showToast('Paste the customer’s reply first');
      return;
    }
    const nextState = logCustomerReply(store.state, { contactId: activeContact.id, channel, body, subject });
    store.update(nextState);
    store.setUi({ replyVariation: 0 });
    const updatedContact = nextState.contacts.find((c) => c.id === activeContact.id);
    const updatedMsgs = nextState.messages.filter((m) => m.contactId === activeContact.id);
    // Automatically ask OpenAI GPT for 3 tailored responses to the logged customer reply!
    fetchGptReplies(updatedContact, updatedMsgs, channel);
  });

  root.querySelector('#copilot-regen')?.addEventListener('click', () => {
    const allContactMsgsNow = store.state.messages.filter((m) => m.contactId === activeContact.id);
    fetchGptReplies(activeContact, allContactMsgsNow, channel);
  });

  const allContactMsgs = store.state.messages.filter((m) => m.contactId === activeContact.id);
  const gptCached = gptRepliesCache.get(`${activeContact.id}:${channel}`);
  const replies = gptCached?.replies?.length
    ? gptCached.replies
    : generateThreeReplies(activeContact, allContactMsgs, store.ui.replyVariation || 0, channel);

  root.querySelectorAll('[data-copy-reply]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const r = replies[Number(btn.getAttribute('data-copy-reply'))];
      if (!r) return;
      const full = r.subject ? `Subject: ${r.subject}\n\n${r.body}` : r.body;
      copyText(full, `Copied "${r.label}" — send manually then click Mark Sent`);
    });
  });

  root.querySelectorAll('[data-use-draft]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const r = replies[Number(btn.getAttribute('data-use-draft'))];
      if (!r) return;
      store.update((s) => logManualOutbound(s, {
        contactId: activeContact.id,
        channel,
        subject: r.subject,
        body: r.body,
      }));
      showToast(`Logged "${r.label}" as SENT!`);
    });
  });

  root.querySelector('#inbox-book-meeting')?.addEventListener('click', () => {
    store.navigate('calendar', { preselectMeetingContactId: activeContact.id });
  });

  const stream = root.querySelector('#inbox-chat-stream');
  if (stream) stream.scrollTop = stream.scrollHeight;
}
