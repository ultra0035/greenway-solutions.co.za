// Read-Only Listener Inbox — Separated WhatsApp Business API & Hostking Email Channels
// Top KPI Score Cards + Separate Channel Switcher + 3-Reply AI Copilot + Live Listener Simulator

import { esc, formatCompact, formatTimeShort, formatDate, stageBadgeClass, PIPELINE_STAGES } from '../data.js';
import { generateThreeReplies, applyListenerEvent, normalizePhone, computeAnalytics } from '../engine.js';
import { icon } from '../icons.js';
import { store, copyText, showToast } from '../store.js';

function getChannelUnread(contact, channel) {
  if (channel === 'email') return contact.unreadEmail || 0;
  return contact.unreadWhatsapp ?? contact.unreadCount ?? 0;
}

export function renderInbox() {
  const { state, ui } = store;
  const channel = ui.inboxChannel === 'email' ? 'email' : 'whatsapp';
  const filter = ui.inboxFilter || 'all';
  const stats = computeAnalytics(state);
  const waStats = stats.channelStats[0] || { outboundMessages: 0, inboundMessages: 0, responseRatePct: 0 };
  const emStats = stats.channelStats[1] || { outboundMessages: 0, inboundMessages: 0, responseRatePct: 0 };

  const channelMessages = state.messages.filter((m) => m.channel === channel);

  const contacts = [...state.contacts]
    .filter((c) => (channel === 'whatsapp' ? Boolean(c.phone) : Boolean(c.email)))
    .sort((a, b) => {
      const aUnread = getChannelUnread(a, channel);
      const bUnread = getChannelUnread(b, channel);
      if (bUnread !== aUnread) return bUnread - aUnread;
      const aHas = channelMessages.some((m) => m.contactId === a.id) ? 1 : 0;
      const bHas = channelMessages.some((m) => m.contactId === b.id) ? 1 : 0;
      if (bHas !== aHas) return bHas - aHas;
      return (b.lastReplyAt || b.lastContactedAt || b.saveDate || '').localeCompare(
        a.lastReplyAt || a.lastContactedAt || a.saveDate || ''
      );
    });

  const filteredContacts = contacts.filter((c) => {
    if (filter === 'unread') return getChannelUnread(c, channel) > 0;
    if (filter === 'active') return channelMessages.some((m) => m.contactId === c.id);
    if (filter === 'watched') return c.listeningEnabled;
    return true;
  });

  const activeId = ui.inboxContactId && filteredContacts.some((c) => c.id === ui.inboxContactId)
    ? ui.inboxContactId
    : filteredContacts[0]?.id || contacts[0]?.id;

  const activeContact = contacts.find((c) => c.id === activeId) || null;
  const threadMsgs = activeContact
    ? channelMessages
        .filter((m) => m.contactId === activeContact.id)
        .sort((a, b) => a.timestamp.localeCompare(b.timestamp))
    : [];

  const replies = activeContact
    ? generateThreeReplies(activeContact, threadMsgs, ui.replyVariation || 0, channel)
    : [];
  const waNumber = activeContact ? normalizePhone(activeContact.phone).replace(/^\+/, '') : '';

  return `
    <div class="flex items-center justify-between flex-wrap gap-3 mb-4">
      <div>
        <h2 style="margin:0;font-size:21px;font-weight:750;letter-spacing:-0.025em">Listener Inbox & 3-Reply Copilot</h2>
        <p class="text-muted text-sm" style="margin:3px 0 0">Separate read-only listeners for WhatsApp Business & Hostking Email. Copy 1 of 3 prepared replies to send manually from your phone.</p>
      </div>
      <div class="channel-switcher" role="tablist" aria-label="Communication Channel">
        <button class="channel-tab ${channel === 'whatsapp' ? 'active-wa' : ''}" data-inbox-channel="whatsapp" role="tab">
          ${icon('phone', 14)}
          <span>WhatsApp Business</span>
          ${stats.whatsappUnread ? `<span class="badge badge-brand mono">${stats.whatsappUnread}</span>` : ''}
        </button>
        <button class="channel-tab ${channel === 'email' ? 'active-email' : ''}" data-inbox-channel="email" role="tab">
          ${icon('mail', 14)}
          <span>Hostking Email</span>
          ${stats.emailUnread ? `<span class="badge badge-sky mono">${stats.emailUnread}</span>` : ''}
        </button>
      </div>
    </div>

    <!-- Top KPI Metric Score Cards -->
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label"><span>WhatsApp Replies Waiting</span><span class="badge badge-brand">Read-Only</span></div>
        <div class="kpi-value">${stats.whatsappUnread}</div>
        <div class="kpi-meta">${waStats.outboundMessages} sent · ${waStats.inboundMessages} inbound logged</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Hostking Email Waiting</span><span class="badge badge-sky">IMAP</span></div>
        <div class="kpi-value">${stats.emailUnread}</div>
        <div class="kpi-meta">${emStats.outboundMessages} sent · ${emStats.inboundMessages} inbound logged</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>WhatsApp Response Rate</span><span class="badge badge-brand">Channel KPI</span></div>
        <div class="kpi-value">${waStats.responseRatePct}%</div>
        <div class="kpi-meta">Contacts replying on WhatsApp</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Hostking Email Response</span><span class="badge">Channel KPI</span></div>
        <div class="kpi-value">${emStats.responseRatePct}%</div>
        <div class="kpi-meta">${stats.listeningCount} leads on active Listener Watch</div>
      </div>
    </div>

    <div class="inbox-layout">
      <!-- Left Pane: Channel-Filtered Contacts -->
      <div class="inbox-pane">
        <div style="padding:11px 12px;border-bottom:1px solid var(--border)">
          <div class="flex items-center justify-between mb-3" style="margin-bottom:8px">
            <span class="text-xs font-bold uppercase text-muted" style="letter-spacing:0.06em">
              ${channel === 'whatsapp' ? 'WhatsApp Threads' : 'Hostking Email Threads'}
            </span>
            <span class="badge ${channel === 'whatsapp' ? 'badge-brand' : 'badge-sky'} mono">${filteredContacts.length}</span>
          </div>
          <div class="tabs" style="width:100%">
            <button class="tab-btn ${filter === 'all' ? 'active' : ''}" data-inbox-filter="all">All</button>
            <button class="tab-btn ${filter === 'unread' ? 'active' : ''}" data-inbox-filter="unread">Unread</button>
            <button class="tab-btn ${filter === 'active' ? 'active' : ''}" data-inbox-filter="active">Threads</button>
            <button class="tab-btn ${filter === 'watched' ? 'active' : ''}" data-inbox-filter="watched">Watched</button>
          </div>
        </div>
        <div class="inbox-list">
          ${filteredContacts.map((c) => {
            const last = [...channelMessages].reverse().find((m) => m.contactId === c.id);
            const chUnread = getChannelUnread(c, channel);
            return `
              <button class="inbox-thread-item ${c.id === activeId ? 'active' : ''}" data-select-thread="${esc(c.id)}">
                <div class="flex items-center justify-between gap-2" style="width:100%">
                  <span class="font-semibold text-sm truncate">${esc(c.company)}</span>
                  ${chUnread ? `<span class="badge ${channel === 'whatsapp' ? 'badge-brand' : 'badge-sky'}">${chUnread}</span>` : `<span class="text-xs text-muted">${c.listeningEnabled ? '●' : '○'}</span>`}
                </div>
                <div class="flex items-center justify-between gap-2 text-xs text-muted" style="width:100%">
                  <span class="truncate">${esc(c.name)}</span>
                  <span class="badge ${stageBadgeClass(c.stage)}" style="font-size:10px;padding:1px 6px">${esc(c.stage)}</span>
                </div>
                <div class="text-xs text-secondary truncate" style="width:100%;margin-top:2px">
                  ${last
                    ? (channel === 'email' && last.subject ? `Subj: ${esc(last.subject)}` : esc(last.body))
                    : (channel === 'whatsapp' ? 'WhatsApp listener armed — copy a reply →' : 'Hostking email listener armed — copy an email →')}
                </div>
              </button>
            `;
          }).join('') || `<div class="text-muted text-sm" style="padding:18px">No ${channel === 'whatsapp' ? 'WhatsApp' : 'Hostking Email'} threads match this filter.</div>`}
        </div>
      </div>

      <!-- Center Pane: Channel-Dedicated Read-Only Timeline -->
      <div class="inbox-pane">
        ${activeContact ? `
          <div style="padding:12px 16px;border-bottom:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
            <div>
              <div class="flex items-center gap-2 flex-wrap">
                <span class="badge ${channel === 'whatsapp' ? 'badge-brand' : 'badge-sky'}">${channel === 'whatsapp' ? 'WhatsApp' : 'Hostking Email'}</span>
                <span class="font-bold" style="font-size:15px">${esc(activeContact.company)}</span>
                <span class="text-muted text-xs">${esc(activeContact.name)}</span>
                <span class="badge ${activeContact.listeningEnabled ? 'badge-brand' : 'badge-red'}">
                  ${icon('radio', 11)} ${activeContact.listeningEnabled ? 'Listening ON' : 'Paused'}
                </span>
              </div>
              <div class="text-xs text-muted mt-2">
                ${channel === 'whatsapp'
                  ? `<span class="mono">${esc(activeContact.phone)}</span>`
                  : `<span>${esc(activeContact.email)}</span>`}
                · Total outbounds logged: <strong class="mono">${activeContact.outboundCount || 0}</strong>
              </div>
            </div>
            <div class="flex items-center gap-2">
              <select class="select" id="inbox-stage-select" style="width:155px;padding:5px 8px;font-size:12px">
                ${PIPELINE_STAGES.map((st) => `<option value="${esc(st)}" ${activeContact.stage === st ? 'selected' : ''}>${esc(st)}</option>`).join('')}
              </select>
              <button class="btn btn-xs" id="inbox-toggle-listen">${activeContact.listeningEnabled ? 'Pause Watch' : 'Start Watch'}</button>
            </div>
          </div>

          <div class="chat-stream" id="inbox-chat-stream">
            ${threadMsgs.length ? threadMsgs.map((m) => `
              <div class="msg-bubble ${m.direction}" style="${channel === 'email' ? 'max-width:94%;width:94%' : ''}">
                <div class="msg-meta">
                  <span class="badge ${channel === 'whatsapp' ? 'badge-brand' : 'badge-sky'}" style="font-size:10px;padding:1px 6px">
                    ${channel === 'whatsapp' ? 'WhatsApp' : 'Hostking Email'}
                  </span>
                  <span>${m.direction === 'outbound' ? 'Detected Outbound (Your Device)' : 'Inbound Lead Reply'}</span>
                  <span class="mono" style="margin-left:auto">${formatDate(m.timestamp)} ${formatTimeShort(m.timestamp)}</span>
                </div>
                ${m.subject ? `<div class="font-bold text-xs" style="margin-bottom:6px;padding-bottom:6px;border-bottom:1px solid var(--border)">Subject: ${esc(m.subject)}</div>` : ''}
                <div style="white-space:pre-wrap">${esc(m.body)}</div>
              </div>
              ${m.automationNote ? `<div class="auto-chip">⚡ ${esc(m.automationNote)}</div>` : ''}
            `).join('') : `
              <div style="margin:auto;text-align:center;max-width:380px" class="text-muted">
                <div class="badge ${channel === 'whatsapp' ? 'badge-brand' : 'badge-sky'} mb-3">${icon('radio', 12)} ${channel === 'whatsapp' ? 'WhatsApp' : 'Hostking Email'} Read-Only Listener Armed</div>
                <div class="text-sm">No ${channel === 'whatsapp' ? 'WhatsApp messages' : 'Hostking emails'} logged yet for <strong>${esc(activeContact.company)}</strong>. Copy one of the 3 prepared ${channel === 'whatsapp' ? 'WhatsApp replies' : 'email templates'} on the right and send manually — BOS will detect it and update your pipeline.</div>
              </div>
            `}
          </div>

          <!-- Channel-Specific Phase 1 Live Listener Simulator -->
          <div style="padding:12px 14px;border-top:1px solid var(--border);background:var(--bg-subtle)">
            <div class="flex items-center justify-between gap-2 flex-wrap" style="margin-bottom:8px">
              <span class="text-xs font-semibold text-secondary">
                Phase 1 ${channel === 'whatsapp' ? 'WhatsApp' : 'Hostking Email'} Listener Simulator
              </span>
              <span class="text-xs text-muted">Read-only mode · App never auto-sends</span>
            </div>
            ${channel === 'email' ? `
              <input class="input mb-3" id="sim-email-subject" style="margin-bottom:6px" placeholder="Optional email subject line..." />
            ` : ''}
            <input class="input" id="sim-msg-input" style="margin-bottom:8px" placeholder="Optional custom ${channel === 'whatsapp' ? 'WhatsApp message' : 'email body'} to simulate..." />
            <div class="flex flex-wrap gap-2">
              <button class="btn btn-sm btn-primary" id="sim-ch-out">
                ${icon('zap')} ${channel === 'whatsapp' ? 'Detect Phone Sent WhatsApp' : 'Detect Hostking Email Sent'}
              </button>
              <button class="btn btn-sm" id="sim-ch-in">
                ${channel === 'whatsapp' ? icon('phone') : icon('mail')} ${channel === 'whatsapp' ? 'Detect Inbound WhatsApp Reply' : 'Detect Inbound Email Reply'}
              </button>
            </div>
          </div>
        ` : `<div style="padding:32px" class="text-muted">Select a contact to view their ${channel === 'whatsapp' ? 'WhatsApp' : 'Hostking Email'} thread.</div>`}
      </div>

      <!-- Right Pane: 3 Channel-Specific Prepared Replies & Lead Dossier -->
      <div class="inbox-pane copilot-pane">
        ${activeContact ? `
          <div style="padding:12px 14px;border-bottom:1px solid var(--border);display:flex;align-items:center;justify-content:space-between">
            <div>
              <div class="font-bold text-sm">3 Prepared ${channel === 'whatsapp' ? 'WhatsApp Replies' : 'Hostking Emails'}</div>
              <div class="text-xs text-muted">Copy & send manually on your ${channel === 'whatsapp' ? 'phone' : 'mail client'}</div>
            </div>
            <button class="btn btn-xs" id="copilot-regen">${icon('refresh', 12)} Refresh 3</button>
          </div>
          <div style="padding:12px 14px;overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:10px">
            ${replies.map((r, i) => `
              <div class="reply-card">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-semibold text-xs" style="color:${channel === 'whatsapp' ? 'var(--sage)' : 'var(--sky)'}">${esc(r.label)}</span>
                  <span class="badge" style="font-size:10px">${esc(r.tone)}</span>
                </div>
                ${r.subject ? `<div class="text-xs font-semibold" style="color:var(--fg)">Subj: ${esc(r.subject)}</div>` : ''}
                <div class="text-xs" style="line-height:1.5;white-space:pre-wrap">${esc(r.body)}</div>
                <div class="flex items-center gap-2 flex-wrap">
                  <button class="btn btn-xs btn-primary" data-copy-reply="${i}">${icon('copy', 12)} Copy</button>
                  ${channel === 'whatsapp' && waNumber ? `
                    <a class="btn btn-xs" href="https://wa.me/${encodeURIComponent(waNumber)}?text=${encodeURIComponent(r.body)}" target="_blank" rel="noopener">Open WhatsApp ↗</a>
                  ` : ''}
                  ${channel === 'email' && activeContact.email ? `
                    <a class="btn btn-xs" href="mailto:${encodeURIComponent(activeContact.email)}?subject=${encodeURIComponent(r.subject || 'Greenway Solutions')}&body=${encodeURIComponent(r.body)}">Open Email ↗</a>
                  ` : ''}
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
  const channel = store.ui.inboxChannel === 'email' ? 'email' : 'whatsapp';

  root.querySelectorAll('[data-inbox-channel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextCh = btn.getAttribute('data-inbox-channel');
      store.setUi({ inboxChannel: nextCh, replyVariation: 0 });
    });
  });

  root.querySelectorAll('[data-inbox-filter]').forEach((btn) => {
    btn.addEventListener('click', () => store.setUi({ inboxFilter: btn.getAttribute('data-inbox-filter') }));
  });

  root.querySelectorAll('[data-select-thread]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-select-thread');
      // Mark ONLY the active channel as read so unread counts stay independent!
      store.update((s) => ({
        ...s,
        contacts: s.contacts.map((c) => {
          if (c.id !== id) return c;
          const nextWa = channel === 'whatsapp' ? 0 : (c.unreadWhatsapp ?? c.unreadCount ?? 0);
          const nextEm = channel === 'email' ? 0 : (c.unreadEmail ?? 0);
          return { ...c, unreadWhatsapp: nextWa, unreadEmail: nextEm, unreadCount: nextWa + nextEm };
        }),
      }));
      store.setUi({ inboxContactId: id, replyVariation: 0 });
    });
  });

  const channelContacts = store.state.contacts.filter((c) => (channel === 'whatsapp' ? Boolean(c.phone) : Boolean(c.email)));
  const activeContact = channelContacts.find((c) => c.id === store.ui.inboxContactId) || channelContacts[0];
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

  const threadMsgs = store.state.messages.filter((m) => m.contactId === activeContact.id && m.channel === channel);
  const replies = generateThreeReplies(activeContact, threadMsgs, store.ui.replyVariation || 0, channel);

  root.querySelectorAll('[data-copy-reply]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-copy-reply'));
      const r = replies[idx];
      if (!r) return;
      const fullText = r.subject ? `Subject: ${r.subject}\n\n${r.body}` : r.body;
      copyText(fullText, `Copied "${r.label}" — ready to paste & send`);
    });
  });

  const triggerSim = (direction) => {
    const customText = root.querySelector('#sim-msg-input')?.value?.trim();
    const customSubject = root.querySelector('#sim-email-subject')?.value?.trim();
    const fallbackOut = replies[0]?.body || `Hi ${activeContact.name}, following up from Greenway Solutions.`;
    const fallbackIn = channel === 'whatsapp'
      ? `Hey! Thanks for reaching out on WhatsApp — keen to see how Greenway Solutions can help ${activeContact.company}.`
      : `Hi,\n\nThanks for the email — we’d like to review a formal ZAR offer for ${activeContact.company}. Can we schedule a call?`;
    const res = applyListenerEvent(store.state, {
      contactId: activeContact.id,
      channel,
      direction,
      subject: channel === 'email' ? (customSubject || replies[0]?.subject || `Re: ${activeContact.company}`) : undefined,
      body: customText || (direction === 'outbound' ? fallbackOut : fallbackIn),
    });
    if (res.ignored) {
      showToast(res.automationNote || 'Enable Listener Watch first to detect messages');
      return;
    }
    store.update(res.state);
    showToast(res.automationNote);
  };

  root.querySelector('#sim-ch-out')?.addEventListener('click', () => triggerSim('outbound'));
  root.querySelector('#sim-ch-in')?.addEventListener('click', () => triggerSim('inbound'));

  root.querySelector('#inbox-book-meeting')?.addEventListener('click', () => {
    store.navigate('calendar', { preselectMeetingContactId: activeContact.id });
  });

  const stream = root.querySelector('#inbox-chat-stream');
  if (stream) stream.scrollTop = stream.scrollHeight;
}
