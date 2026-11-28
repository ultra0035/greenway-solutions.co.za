// Read-Only Listener Inbox + 3-Reply AI Copilot (WhatsApp Business API + Hostking Email)
// Never auto-sends messages: listens to watched Lead Sorter contacts, prepares 3 tailored manual replies,
// and drives in-app pipeline automation when outbound/inbound events are detected.

import { esc, formatCompact, formatTimeShort, formatDate, stageBadgeClass, PIPELINE_STAGES } from '../data.js';
import { generateThreeReplies, applyListenerEvent, normalizePhone } from '../engine.js';
import { icon } from '../icons.js';
import { store, copyText, showToast } from '../store.js';

export function renderInbox() {
  const { state, ui } = store;
  const filter = ui.inboxFilter || 'all';
  const contacts = [...state.contacts].sort((a, b) => {
    if ((b.unreadCount || 0) !== (a.unreadCount || 0)) return (b.unreadCount || 0) - (a.unreadCount || 0);
    const aTime = a.lastReplyAt || a.lastContactedAt || a.saveDate || '';
    const bTime = b.lastReplyAt || b.lastContactedAt || b.saveDate || '';
    return bTime.localeCompare(aTime);
  });

  const filteredContacts = contacts.filter((c) => {
    if (filter === 'unread') return (c.unreadCount || 0) > 0;
    if (filter === 'watched') return c.listeningEnabled;
    if (filter === 'whatsapp') return state.messages.some((m) => m.contactId === c.id && m.channel === 'whatsapp');
    if (filter === 'email') return state.messages.some((m) => m.contactId === c.id && m.channel === 'email');
    return true;
  });

  const activeId = ui.inboxContactId && contacts.some((c) => c.id === ui.inboxContactId)
    ? ui.inboxContactId
    : filteredContacts[0]?.id || contacts[0]?.id;

  const activeContact = contacts.find((c) => c.id === activeId) || null;
  const threadMsgs = activeContact
    ? state.messages.filter((m) => m.contactId === activeContact.id).sort((a, b) => a.timestamp.localeCompare(b.timestamp))
    : [];

  const replies = activeContact ? generateThreeReplies(activeContact, threadMsgs, ui.replyVariation || 0) : [];
  const waNumber = activeContact ? normalizePhone(activeContact.phone).replace(/^\+/, '') : '';

  return `
    <div class="flex items-center justify-between flex-wrap gap-3 mb-3">
      <div>
        <h2 style="margin:0;font-size:21px;font-weight:750;letter-spacing:-0.025em">Listener Inbox & 3-Reply Copilot</h2>
        <p class="text-muted text-sm" style="margin:3px 0 0">Read-only WhatsApp Business API + Hostking Email listener. Copy any of 3 prepared replies to send manually on your phone — BOS detects it & automates your pipeline.</p>
      </div>
      <div class="listener-pill"><span class="listener-dot"></span> READ-ONLY LISTENER · ZERO AUTO-SEND</div>
    </div>

    <div class="inbox-layout">
      <!-- Left Pane: Watched Contacts -->
      <div class="inbox-pane">
        <div style="padding:11px 12px;border-bottom:1px solid var(--border)">
          <div class="tabs" style="width:100%">
            <button class="tab-btn ${filter === 'all' ? 'active' : ''}" data-inbox-filter="all">All</button>
            <button class="tab-btn ${filter === 'unread' ? 'active' : ''}" data-inbox-filter="unread">Unread</button>
            <button class="tab-btn ${filter === 'watched' ? 'active' : ''}" data-inbox-filter="watched">Watched</button>
            <button class="tab-btn ${filter === 'email' ? 'active' : ''}" data-inbox-filter="email">Email</button>
          </div>
        </div>
        <div class="inbox-list">
          ${filteredContacts.map((c) => {
            const last = [...state.messages].reverse().find((m) => m.contactId === c.id);
            return `
              <button class="inbox-thread-item ${c.id === activeId ? 'active' : ''}" data-select-thread="${esc(c.id)}">
                <div class="flex items-center justify-between gap-2" style="width:100%">
                  <span class="font-semibold text-sm truncate">${esc(c.company)}</span>
                  ${c.unreadCount ? `<span class="badge badge-brand">${c.unreadCount}</span>` : `<span class="text-xs text-muted">${c.listeningEnabled ? '●' : '○'}</span>`}
                </div>
                <div class="flex items-center justify-between gap-2 text-xs text-muted" style="width:100%">
                  <span class="truncate">${esc(c.name)}</span>
                  <span class="badge ${stageBadgeClass(c.stage)}" style="font-size:10px;padding:1px 6px">${esc(c.stage)}</span>
                </div>
                <div class="text-xs text-secondary truncate" style="width:100%;margin-top:2px">
                  ${last ? `${last.channel === 'email' ? '✉ ' : '💬 '}${esc(last.body)}` : 'Listening active — copy a starter reply →'}
                </div>
              </button>
            `;
          }).join('') || `<div class="text-muted text-sm" style="padding:18px">No contacts match this filter.</div>`}
        </div>
      </div>

      <!-- Center Pane: Unified Read-Only Timeline + Listener Simulator -->
      <div class="inbox-pane">
        ${activeContact ? `
          <div style="padding:12px 16px;border-bottom:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
            <div>
              <div class="flex items-center gap-2 flex-wrap">
                <span class="font-bold" style="font-size:15px">${esc(activeContact.company)}</span>
                <span class="text-muted text-xs">${esc(activeContact.name)}</span>
                <span class="badge ${activeContact.listeningEnabled ? 'badge-brand' : 'badge-red'}">
                  ${icon('radio', 11)} ${activeContact.listeningEnabled ? 'Listening ON' : 'Listening PAUSED'}
                </span>
              </div>
              <div class="text-xs text-muted mt-2">
                <span class="mono">${esc(activeContact.phone)}</span> · ${esc(activeContact.email)} · Outbounds logged: <strong class="mono">${activeContact.outboundCount || 0}</strong>
              </div>
            </div>
            <div class="flex items-center gap-2">
              <select class="select" id="inbox-stage-select" style="width:160px;padding:5px 8px;font-size:12px">
                ${PIPELINE_STAGES.map((st) => `<option value="${esc(st)}" ${activeContact.stage === st ? 'selected' : ''}>${esc(st)}</option>`).join('')}
              </select>
              <button class="btn btn-xs" id="inbox-toggle-listen">${activeContact.listeningEnabled ? 'Pause Watch' : 'Start Watch'}</button>
            </div>
          </div>

          <div class="chat-stream" id="inbox-chat-stream">
            ${threadMsgs.length ? threadMsgs.map((m) => `
              <div class="msg-bubble ${m.direction}">
                <div class="msg-meta">
                  <span class="badge ${m.channel === 'whatsapp' ? 'badge-brand' : 'badge-sky'}" style="font-size:10px;padding:1px 6px">
                    ${m.channel === 'whatsapp' ? 'WhatsApp' : 'Hostking Email'}
                  </span>
                  <span>${m.direction === 'outbound' ? 'Detected Outbound (Your Phone)' : 'Inbound Lead Reply'}</span>
                  <span class="mono" style="margin-left:auto">${formatDate(m.timestamp)} ${formatTimeShort(m.timestamp)}</span>
                </div>
                ${m.subject ? `<div class="font-semibold text-xs mb-3" style="margin-bottom:4px">Subject: ${esc(m.subject)}</div>` : ''}
                <div>${esc(m.body)}</div>
              </div>
              ${m.automationNote ? `<div class="auto-chip">⚡ ${esc(m.automationNote)}</div>` : ''}
            `).join('') : `
              <div style="margin:auto;text-align:center;max-width:360px" class="text-muted">
                <div class="badge badge-brand mb-3">${icon('radio', 12)} Read-Only Listener Armed</div>
                <div class="text-sm">No messages detected yet for <strong>${esc(activeContact.company)}</strong>. Copy one of the 3 prepared replies on the right and send manually from your phone — BOS will log it automatically.</div>
              </div>
            `}
          </div>

          <!-- Read-Only Status + Phase 1 Live Listener Event Simulator -->
          <div style="padding:12px 14px;border-top:1px solid var(--border);background:var(--bg-subtle)">
            <div class="flex items-center justify-between gap-2 flex-wrap mb-3" style="margin-bottom:8px">
              <span class="text-xs font-semibold text-secondary">Phase 1 Live Listener Simulator (test phone outbound & inbound webhook automation)</span>
              <span class="text-xs text-muted">Read-only mode · App never auto-sends</span>
            </div>
            <div class="flex gap-2 mb-3" style="margin-bottom:8px">
              <input class="input" id="sim-msg-input" placeholder="Optional custom message text to simulate (or leave blank for realistic sample)..." />
            </div>
            <div class="flex flex-wrap gap-2">
              <button class="btn btn-sm btn-primary" id="sim-wa-out">${icon('zap')} Detect Phone Sent WhatsApp</button>
              <button class="btn btn-sm" id="sim-email-out">${icon('mail')} Detect Hostking Email Sent</button>
              <button class="btn btn-sm" id="sim-wa-in">${icon('phone')} Detect Inbound Lead Reply</button>
            </div>
          </div>
        ` : `<div style="padding:32px" class="text-muted">Select a contact to inspect their unified timeline.</div>`}
      </div>

      <!-- Right Pane: 3-Reply AI Copilot & Lead Dossier -->
      <div class="inbox-pane copilot-pane">
        ${activeContact ? `
          <div style="padding:12px 14px;border-bottom:1px solid var(--border);display:flex;align-items:center;justify-content:space-between">
            <div>
              <div class="font-bold text-sm">3 Prepared Replies</div>
              <div class="text-xs text-muted">Copy & send manually on your phone</div>
            </div>
            <button class="btn btn-xs" id="copilot-regen">${icon('refresh', 12)} Refresh 3</button>
          </div>
          <div style="padding:12px 14px;overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:10px">
            ${replies.map((r, i) => `
              <div class="reply-card">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-semibold text-xs" style="color:var(--sage)">${esc(r.label)}</span>
                  <span class="badge" style="font-size:10px">${esc(r.tone)}</span>
                </div>
                <div class="text-xs" style="line-height:1.5;white-space:pre-wrap">${esc(r.body)}</div>
                <div class="flex items-center gap-2 flex-wrap">
                  <button class="btn btn-xs btn-primary" data-copy-reply="${i}">${icon('copy', 12)} Copy</button>
                  ${waNumber ? `<a class="btn btn-xs" href="https://wa.me/${encodeURIComponent(waNumber)}?text=${encodeURIComponent(r.body)}" target="_blank" rel="noopener">Open WhatsApp ↗</a>` : ''}
                  ${activeContact.email ? `<a class="btn btn-xs" href="mailto:${encodeURIComponent(activeContact.email)}?subject=${encodeURIComponent('Quick idea for ' + activeContact.company)}&body=${encodeURIComponent(r.body)}">Email ↗</a>` : ''}
                </div>
              </div>
            `).join('')}

            <div style="margin-top:6px;padding-top:12px;border-top:1px solid var(--border)">
              <div class="text-xs font-bold uppercase text-muted" style="letter-spacing:0.06em;margin-bottom:8px">Lead Sorter Dossier</div>
              <div class="flex-col gap-2 text-xs">
                <div class="flex justify-between"><span class="text-muted">Platform</span><span class="font-semibold">${esc(activeContact.platform)} (${esc(activeContact.handle || '—')})</span></div>
                <div class="flex justify-between"><span class="text-muted">Audience</span><span class="mono">${formatCompact(activeContact.followers)} fol · ${formatCompact(activeContact.likes)} likes</span></div>
                <div class="flex justify-between"><span class="text-muted">Website</span><span>${activeContact.website ? esc(activeContact.website.replace(/^https?:\/\//, '')) : '<span style="color:var(--amber)">None (Opportunity)</span>'}</span></div>
                <div class="flex justify-between"><span class="text-muted">Saved Date</span><span class="mono">${esc(activeContact.saveDate)}</span></div>
                <div style="padding:8px;border-radius:8px;background:var(--bg-subtle);border:1px solid var(--border);margin-top:4px;color:var(--fg-secondary)">
                  ${esc(activeContact.extractedInfo || activeContact.notes || 'No extracted notes.')}
                </div>
                <button class="btn btn-sm mt-2" id="inbox-book-meeting">${icon('calendar')} Book Meeting (Auto-moves stage)</button>
              </div>
            </div>
          </div>
        ` : ''}
      </div>
    </div>
  `;
}

export function bindInbox(root) {
  const activeContact = store.state.contacts.find((c) => c.id === store.ui.inboxContactId) || store.state.contacts[0];

  root.querySelectorAll('[data-inbox-filter]').forEach((btn) => {
    btn.addEventListener('click', () => store.setUi({ inboxFilter: btn.getAttribute('data-inbox-filter') }));
  });

  root.querySelectorAll('[data-select-thread]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-select-thread');
      // Mark thread read when opened
      store.update((s) => ({
        ...s,
        contacts: s.contacts.map((c) => (c.id === id ? { ...c, unreadCount: 0 } : c)),
      }));
      store.setUi({ inboxContactId: id, replyVariation: 0 });
    });
  });

  if (!activeContact) return;

  root.querySelector('#inbox-stage-select')?.addEventListener('change', (e) => {
    const stage = e.target.value;
    store.update((s) => ({
      ...s,
      contacts: s.contacts.map((c) => (c.id === activeContact.id ? { ...c, stage } : c)),
    }));
    showToast(`Moved ${activeContact.company} to ${stage}`);
  });

  root.querySelector('#inbox-toggle-listen')?.addEventListener('click', () => {
    store.update((s) => ({
      ...s,
      contacts: s.contacts.map((c) =>
        c.id === activeContact.id ? { ...c, listeningEnabled: !c.listeningEnabled } : c
      ),
    }));
    showToast(`Listener ${activeContact.listeningEnabled ? 'paused' : 'activated'} for ${activeContact.company}`);
  });

  root.querySelector('#copilot-regen')?.addEventListener('click', () => {
    store.setUi({ replyVariation: (store.ui.replyVariation || 0) + 1 });
  });

  const threadMsgs = store.state.messages.filter((m) => m.contactId === activeContact.id);
  const replies = generateThreeReplies(activeContact, threadMsgs, store.ui.replyVariation || 0);

  root.querySelectorAll('[data-copy-reply]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-copy-reply'));
      const text = replies[idx]?.body;
      if (text) copyText(text, `Copied "${replies[idx].label}" — paste & send on your phone`);
    });
  });

  const triggerSim = (channel, direction, defaultBody) => {
    const customText = root.querySelector('#sim-msg-input')?.value?.trim();
    const res = applyListenerEvent(store.state, {
      contactId: activeContact.id,
      channel,
      direction,
      body: customText || defaultBody,
    });
    if (res.ignored) {
      showToast(res.automationNote || 'Enable Listener Watch first to detect messages');
      return;
    }
    store.update(res.state);
    showToast(res.automationNote);
  };

  root.querySelector('#sim-wa-out')?.addEventListener('click', () => {
    triggerSim('whatsapp', 'outbound', replies[0]?.body || `Hey ${activeContact.name}, following up from Greenway Solutions!`);
  });

  root.querySelector('#sim-email-out')?.addEventListener('click', () => {
    triggerSim('email', 'outbound', replies[1]?.body || `Hi ${activeContact.name}, sharing a tailored growth roadmap from Greenway Solutions.`);
  });

  root.querySelector('#sim-wa-in')?.addEventListener('click', () => {
    triggerSim('whatsapp', 'inbound', `Hey! Thanks for reaching out — definitely interested in hearing how Greenway Solutions can help ${activeContact.company}. What does pricing look like?`);
  });

  root.querySelector('#inbox-book-meeting')?.addEventListener('click', () => {
    store.navigate('calendar', { preselectMeetingContactId: activeContact.id });
  });

  // Auto-scroll chat stream to bottom
  const stream = root.querySelector('#inbox-chat-stream');
  if (stream) stream.scrollTop = stream.scrollHeight;
}
