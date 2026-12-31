// Meeting Calendar — Top KPI Score Cards + Refined Month Grid with Selected-Day Panel + Week & Agenda Views

import { esc, formatDate, todayIso, applyStageTimestamps } from '../data.js';
import { icon } from '../icons.js';
import { store, openModal, showToast } from '../store.js';

function getMonthGrid(cursorDateStr) {
  const d = new Date(cursorDateStr + 'T12:00:00');
  const year = d.getFullYear();
  const month = d.getMonth();
  const firstOfMonth = new Date(year, month, 1);
  const startOffset = (firstOfMonth.getDay() + 6) % 7; // Monday = 0
  const startDate = new Date(year, month, 1 - startOffset);

  const cells = [];
  for (let i = 0; i < 42; i++) {
    const cur = new Date(startDate);
    cur.setDate(startDate.getDate() + i);
    const iso = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
    const dow = (cur.getDay() + 6) % 7; // 5 = Sat, 6 = Sun
    cells.push({
      iso,
      day: cur.getDate(),
      inMonth: cur.getMonth() === month,
      isWeekend: dow >= 5,
    });
  }
  const monthLabel = firstOfMonth.toLocaleDateString('en-ZA', { month: 'long', year: 'numeric' });
  return { cells, monthLabel };
}

function shiftMonth(cursorDateStr, delta) {
  const d = new Date(cursorDateStr + 'T12:00:00');
  d.setMonth(d.getMonth() + delta);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

function eventChannelClass(channel) {
  if (channel === 'Google Meet' || channel === 'Zoom') return 'meet';
  if (channel === 'WhatsApp Call') return '';
  return 'other';
}

export function openNewMeetingModal(preselectContactId = '', preselectDate = todayIso()) {
  const contacts = store.state.contacts || [];
  openModal({
    title: 'Schedule Meeting (Auto-syncs Pipeline)',
    bodyHtml: `
      <form id="new-meeting-form" class="form-grid">
        <div class="field span-2">
          <label>Lead / Client</label>
          <select class="select" name="contactId" required>
            ${contacts.map((c) => `<option value="${esc(c.id)}" ${c.id === preselectContactId ? 'selected' : ''}>${esc(c.company)} — ${esc(c.name)} (${esc(c.stage)})</option>`).join('')}
          </select>
        </div>
        <div class="field span-2"><label>Meeting Title *</label><input class="input" name="title" required placeholder="e.g. Discovery & Growth Strategy Call" /></div>
        <div class="field"><label>Date *</label><input class="input mono" type="date" name="date" value="${esc(preselectDate || todayIso())}" required /></div>
        <div class="field"><label>Time *</label><input class="input mono" type="time" name="time" value="10:30" required /></div>
        <div class="field"><label>Duration (mins)</label><input class="input mono" type="number" name="durationMin" value="30" /></div>
        <div class="field"><label>Channel</label>
          <select class="select" name="channel"><option>Google Meet</option><option>WhatsApp Call</option><option>Zoom</option><option>Phone Call</option><option>In-Person</option></select>
        </div>
        <div class="field span-2"><label>Meeting Link / Location</label><input class="input" name="link" placeholder="https://meet.google.com/..." /></div>
        <div class="field span-2"><label>Agenda & Prep Notes</label><textarea class="textarea" name="notes" placeholder="Key goals, pricing tiers to discuss..."></textarea></div>
      </form>
      <div class="text-xs text-muted mt-3">⚡ If the selected lead is not yet Won, scheduling this meeting automatically moves them to <strong>Booked Meeting</strong>.</div>
    `,
    footerHtml: `<button class="btn" id="mt-cancel">Cancel</button><button class="btn btn-primary" id="mt-save">${icon('calendar')} Save Meeting</button>`,
    onMount(modalRoot, close) {
      modalRoot.querySelector('#mt-cancel')?.addEventListener('click', close);
      modalRoot.querySelector('#mt-save')?.addEventListener('click', () => {
        const form = modalRoot.querySelector('#new-meeting-form');
        if (!form.reportValidity()) return;
        const fd = new FormData(form);
        const contactId = String(fd.get('contactId'));
        const contact = store.state.contacts.find((c) => c.id === contactId);
        const meeting = {
          id: `mt_${Date.now()}`,
          contactId,
          title: String(fd.get('title')).trim(),
          date: String(fd.get('date')),
          time: String(fd.get('time')),
          durationMin: Number(fd.get('durationMin')) || 30,
          channel: String(fd.get('channel') || 'Google Meet'),
          link: String(fd.get('link') || '').trim(),
          notes: String(fd.get('notes') || '').trim(),
          status: 'Scheduled',
        };

        const shouldPromote = contact && contact.stage !== 'Won';
        const nowIso = new Date().toISOString();

        store.update((s) => ({
          ...s,
          meetings: [...s.meetings, meeting],
          contacts: shouldPromote
            ? s.contacts.map((c) => (c.id === contactId ? applyStageTimestamps(c, 'Booked Meeting', nowIso) : c))
            : s.contacts.map((c) => (c.id === contactId ? { ...c, meetingAt: c.meetingAt || nowIso } : c)),
          automationLog: [
            {
              id: `al_${Date.now()}`,
              timestamp: nowIso,
              text: `Meeting booked with ${contact?.company || 'Lead'} on ${meeting.date} ${meeting.time}${shouldPromote ? ' → Auto-moved to Booked Meeting' : ''}.`,
            },
            ...(s.automationLog || []),
          ].slice(0, 30),
        }));
        store.setUi({ calendarSelectedDate: meeting.date });
        close();
        showToast(shouldPromote ? `Meeting booked & ${contact.company} moved to Booked Meeting!` : 'Meeting scheduled!');
      });
    },
  });
}

function openMeetingDetailModal(meetingId) {
  const m = store.state.meetings.find((x) => x.id === meetingId);
  if (!m) return;
  const contact = store.state.contacts.find((c) => c.id === m.contactId);

  openModal({
    title: esc(m.title),
    bodyHtml: `
      <div class="flex-col gap-3">
        <div class="flex items-center gap-2 flex-wrap">
          <span class="badge badge-sky">${esc(m.channel)}</span>
          <span class="badge ${m.status === 'Completed' ? 'badge-brand' : m.status === 'No-Show' ? 'badge-red' : 'badge-amber'}">${esc(m.status)}</span>
          <span class="mono text-xs text-muted">${formatDate(m.date)} · ${esc(m.time)} (${m.durationMin}m)</span>
        </div>
        ${contact ? `<div class="text-sm"><strong>Lead / Client:</strong> ${esc(contact.company)} (${esc(contact.name)}) · Stage: <strong>${esc(contact.stage)}</strong></div>` : ''}
        ${m.link ? `<div class="text-sm"><strong>Link:</strong> <a href="${esc(m.link)}" target="_blank" style="color:var(--sage)">${esc(m.link)} ↗</a></div>` : ''}
        <div class="field">
          <label>Meeting Notes & Outcome</label>
          <textarea class="textarea" id="mt-detail-notes">${esc(m.notes || '')}</textarea>
        </div>
        <div class="field">
          <label>Meeting Status</label>
          <select class="select" id="mt-detail-status">
            <option ${m.status === 'Scheduled' ? 'selected' : ''}>Scheduled</option>
            <option ${m.status === 'Completed' ? 'selected' : ''}>Completed</option>
            <option ${m.status === 'Rescheduled' ? 'selected' : ''}>Rescheduled</option>
            <option ${m.status === 'No-Show' ? 'selected' : ''}>No-Show</option>
          </select>
        </div>
      </div>
    `,
    footerHtml: `
      <button class="btn btn-danger btn-sm" id="mt-delete">Delete</button>
      <button class="btn btn-primary" id="mt-update">Save Updates</button>
    `,
    onMount(modalRoot, close) {
      modalRoot.querySelector('#mt-delete')?.addEventListener('click', () => {
        store.update((s) => ({ ...s, meetings: s.meetings.filter((x) => x.id !== meetingId) }));
        close();
        showToast('Meeting removed');
      });
      modalRoot.querySelector('#mt-update')?.addEventListener('click', () => {
        const notes = modalRoot.querySelector('#mt-detail-notes').value;
        const status = modalRoot.querySelector('#mt-detail-status').value;
        store.update((s) => ({
          ...s,
          meetings: s.meetings.map((x) => (x.id === meetingId ? { ...x, notes, status } : x)),
        }));
        close();
        showToast('Meeting updated');
      });
    },
  });
}

export function renderCalendar() {
  const { state, ui } = store;
  const mode = ui.calendarMode || 'month';
  const today = todayIso();
  const cursor = ui.calendarCursor || today;
  const selectedDate = ui.calendarSelectedDate || today;
  const { cells, monthLabel } = getMonthGrid(cursor);
  const meetings = [...state.meetings].sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));

  const scheduledCount = meetings.filter((m) => m.status === 'Scheduled').length;
  const completedCount = meetings.filter((m) => m.status === 'Completed').length;
  const weekAhead = new Date(today + 'T12:00:00');
  weekAhead.setDate(weekAhead.getDate() + 7);
  const weekAheadIso = weekAhead.toISOString().slice(0, 10);
  const thisWeekCount = meetings.filter((m) => m.status === 'Scheduled' && m.date >= today && m.date <= weekAheadIso).length;
  const bookedLeadsCount = state.contacts.filter((c) => c.stage === 'Booked Meeting').length;

  const selectedDayMeetings = meetings.filter((m) => m.date === selectedDate);

  return `
    <div class="flex items-center justify-between flex-wrap gap-3 mb-4">
      <div>
        <h2 style="margin:0;font-size:21px;font-weight:750;letter-spacing:-0.025em">Meeting Calendar</h2>
        <p class="text-muted text-sm" style="margin:3px 0 0">Click any date on the Month Grid to inspect or quick-book a call — auto-moves leads to <strong>Booked Meeting</strong>.</p>
      </div>
      <div class="flex items-center gap-2 flex-wrap">
        <div class="tabs">
          <button class="tab-btn ${mode === 'month' ? 'active' : ''}" data-cal-mode="month">Month Grid</button>
          <button class="tab-btn ${mode === 'week' ? 'active' : ''}" data-cal-mode="week">Week</button>
          <button class="tab-btn ${mode === 'agenda' ? 'active' : ''}" data-cal-mode="agenda">Agenda</button>
        </div>
        <button class="btn btn-primary" id="cal-new-meeting">${icon('plus')} Book Meeting</button>
      </div>
    </div>

    <!-- Top KPI Metric Score Cards -->
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label"><span>Scheduled Meetings</span><span class="badge badge-sky">Upcoming</span></div>
        <div class="kpi-value">${scheduledCount}</div>
        <div class="kpi-meta">${meetings.length} total logged in calendar</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Next 7 Days</span><span class="badge badge-brand">This Week</span></div>
        <div class="kpi-value">${thisWeekCount}</div>
        <div class="kpi-meta">Discovery calls & client syncs</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Leads in Booked Stage</span><span class="badge badge-sky">Pipeline</span></div>
        <div class="kpi-value">${bookedLeadsCount}</div>
        <div class="kpi-meta">Auto-synced on booking</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Completed Calls</span><span class="badge">Tracked</span></div>
        <div class="kpi-value">${completedCount}</div>
        <div class="kpi-meta">Phase 2: Google Calendar sync ready</div>
      </div>
    </div>

    ${mode === 'month' ? `
      <div class="cal-layout">
        <div class="card card-tight">
          <div class="card-header" style="margin-bottom:12px">
            <div class="flex items-center gap-2">
              <button class="btn btn-sm" id="cal-prev" title="Previous Month">←</button>
              <h3 class="card-title" style="min-width:155px;text-align:center">${esc(monthLabel)}</h3>
              <button class="btn btn-sm" id="cal-next" title="Next Month">→</button>
              <button class="btn btn-xs" id="cal-today">Today</button>
            </div>
            <div class="flex items-center gap-2 flex-wrap text-xs">
              <span class="badge badge-sky">● Meet / Zoom</span>
              <span class="badge badge-brand">● WhatsApp Call</span>
              <span class="badge badge-amber">● Other</span>
            </div>
          </div>

          <div class="cal-grid">
            ${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d, i) => `
              <div class="cal-day-head ${i >= 5 ? 'weekend' : ''}">${d}</div>
            `).join('')}
            ${cells.map((cell) => {
              const dayMeetings = meetings.filter((m) => m.date === cell.iso);
              const isToday = cell.iso === today;
              const isSelected = cell.iso === selectedDate;
              return `
                <div class="cal-cell ${cell.inMonth ? '' : 'muted'} ${cell.isWeekend ? 'weekend' : ''} ${isSelected ? 'selected' : ''}" data-select-date="${cell.iso}">
                  <div class="cal-cell-top">
                    <span class="cal-day-num ${isToday ? 'today' : ''}">${cell.day}</span>
                    <button class="cal-quick-add" data-quick-book="${cell.iso}" title="Book meeting on ${cell.iso}">+</button>
                  </div>
                  ${dayMeetings.slice(0, 3).map((m) => `
                    <div class="cal-event ${eventChannelClass(m.channel)}" data-open-meeting="${esc(m.id)}" title="${esc(m.time)} · ${esc(m.title)}">
                      <span class="mono">${esc(m.time)}</span> ${esc(m.title)}
                    </div>
                  `).join('')}
                  ${dayMeetings.length > 3 ? `<div class="text-xs text-muted">+${dayMeetings.length - 3} more</div>` : ''}
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <!-- Right Sidebar: Selected Day Inspector + Upcoming Queue -->
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">${formatDate(selectedDate)}</h3>
              <p class="card-subtitle">${selectedDate === today ? 'Today’s schedule' : 'Selected day schedule'}</p>
            </div>
            <button class="btn btn-xs btn-primary" data-quick-book="${esc(selectedDate)}">+ Add</button>
          </div>

          ${selectedDayMeetings.length ? `
            <div class="flex-col gap-2 mb-4">
              ${selectedDayMeetings.map((m) => {
                const c = state.contacts.find((x) => x.id === m.contactId);
                return `
                  <div style="padding:11px 12px;border-radius:10px;background:var(--surface-elevated);border:1px solid var(--border);cursor:pointer" data-open-meeting="${esc(m.id)}">
                    <div class="flex items-center justify-between gap-2">
                      <span class="mono text-xs font-bold" style="color:var(--sage)">${esc(m.time)} · ${m.durationMin}m</span>
                      <div class="flex items-center gap-2">
                        <span class="badge ${m.channel === 'Google Meet' ? 'badge-sky' : 'badge-brand'}" style="font-size:10px">${esc(m.channel)}</span>
                        <button class="btn btn-xs btn-ghost" data-del-meeting="${esc(m.id)}" title="Delete meeting" style="color:var(--red);padding:2px 6px">✕</button>
                      </div>
                    </div>
                    <div class="font-semibold text-sm mt-2">${esc(m.title)}</div>
                    ${c ? `<div class="text-xs text-muted mt-2">${esc(c.company)} (${esc(c.name)})</div>` : ''}
                    ${m.notes ? `<div class="text-xs text-secondary mt-2">${esc(m.notes)}</div>` : ''}
                  </div>
                `;
              }).join('')}
            </div>
          ` : `
            <div style="padding:20px 12px;text-align:center;border:1px dashed var(--border);border-radius:10px" class="text-muted text-xs mb-4">
              No meetings booked on ${formatDate(selectedDate)}.<br />
              <button class="btn btn-xs btn-primary mt-3" data-quick-book="${esc(selectedDate)}">+ Book on this day</button>
            </div>
          `}

          <div style="padding-top:12px;border-top:1px solid var(--border)">
            <div class="text-xs font-bold uppercase text-muted" style="letter-spacing:0.06em;margin-bottom:8px">Next Upcoming Calls</div>
            <div class="flex-col gap-2">
              ${meetings.filter((m) => m.status === 'Scheduled').slice(0, 4).map((m) => `
                <div class="flex items-center justify-between gap-2 text-xs" style="padding:8px 9px;border-radius:8px;background:var(--bg-subtle);border:1px solid var(--border);cursor:pointer" data-open-meeting="${esc(m.id)}">
                  <div style="min-width:0">
                    <div class="font-semibold truncate">${esc(m.title)}</div>
                    <div class="mono text-muted">${formatDate(m.date)} · ${esc(m.time)}</div>
                  </div>
                  <span class="badge" style="font-size:10px">${m.durationMin}m</span>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      </div>
    ` : mode === 'week' ? `
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Upcoming 7-Day Schedule</h3>
          <span class="text-xs text-muted">Click any meeting to inspect notes or update outcome</span>
        </div>
        <div class="grid-3">
          ${Array.from({ length: 7 }, (_, i) => {
            const d = new Date(today + 'T12:00:00');
            d.setDate(d.getDate() + i);
            const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            const dayLabel = d.toLocaleDateString('en-ZA', { weekday: 'short', day: '2-digit', month: 'short' });
            const dayMeetings = meetings.filter((m) => m.date === iso);
            return `
              <div class="card card-tight" style="background:var(--bg-subtle)">
                <div class="flex items-center justify-between mb-3">
                  <span class="font-bold text-sm">${esc(dayLabel)} ${i === 0 ? '<span class="badge badge-brand">Today</span>' : ''}</span>
                  <button class="btn btn-xs" data-quick-book="${iso}">+</button>
                </div>
                ${dayMeetings.length ? dayMeetings.map((m) => `
                  <div class="cal-event ${eventChannelClass(m.channel)} mb-3" style="white-space:normal;padding:7px 9px" data-open-meeting="${esc(m.id)}">
                    <div class="mono text-xs">${esc(m.time)} · ${m.durationMin}m</div>
                    <div>${esc(m.title)}</div>
                  </div>
                `).join('') : `<div class="text-xs text-muted">Open day</div>`}
              </div>
            `;
          }).join('')}
        </div>
      </div>
    ` : `
      <div class="card">
        <div class="card-header"><h3 class="card-title">All Scheduled & Past Meetings</h3></div>
        <div class="flex-col gap-2">
          ${meetings.map((m) => {
            const c = state.contacts.find((x) => x.id === m.contactId);
            return `
              <div class="flex items-center justify-between gap-3" style="padding:12px 14px;border-radius:10px;background:var(--surface-elevated);border:1px solid var(--border);cursor:pointer" data-open-meeting="${esc(m.id)}">
                <div>
                  <div class="font-semibold">${esc(m.title)}</div>
                  <div class="text-xs text-muted">${formatDate(m.date)} · <span class="mono">${esc(m.time)}</span> · ${esc(m.channel)}${c ? ` · ${esc(c.company)} (${esc(c.name)})` : ''}</div>
                </div>
                <div class="flex items-center gap-2">
                  <span class="badge ${m.status === 'Completed' ? 'badge-brand' : 'badge-sky'}">${esc(m.status)}</span>
                  <button class="btn btn-xs btn-danger" data-del-meeting="${esc(m.id)}">Delete</button>
                </div>
              </div>
            `;
          }).join('') || `<div class="text-muted text-sm">No meetings booked yet.</div>`}
        </div>
      </div>
    `}
  `;
}

export function bindCalendar(root) {
  if (store.ui.preselectMeetingContactId) {
    const pre = store.ui.preselectMeetingContactId;
    store.ui.preselectMeetingContactId = null;
    setTimeout(() => openNewMeetingModal(pre, store.ui.calendarSelectedDate || todayIso()), 30);
  }

  root.querySelectorAll('[data-cal-mode]').forEach((btn) => {
    btn.addEventListener('click', () => store.setUi({ calendarMode: btn.getAttribute('data-cal-mode') }));
  });
  root.querySelector('#cal-prev')?.addEventListener('click', () => {
    store.setUi({ calendarCursor: shiftMonth(store.ui.calendarCursor || todayIso(), -1) });
  });
  root.querySelector('#cal-next')?.addEventListener('click', () => {
    store.setUi({ calendarCursor: shiftMonth(store.ui.calendarCursor || todayIso(), 1) });
  });
  root.querySelector('#cal-today')?.addEventListener('click', () => {
    const t = todayIso();
    store.setUi({ calendarCursor: t, calendarSelectedDate: t });
  });
  root.querySelector('#cal-new-meeting')?.addEventListener('click', () => {
    openNewMeetingModal('', store.ui.calendarSelectedDate || todayIso());
  });

  root.querySelectorAll('[data-select-date]').forEach((cell) => {
    cell.addEventListener('click', (e) => {
      if (e.target.closest('[data-open-meeting]') || e.target.closest('[data-quick-book]') || e.target.closest('[data-del-meeting]')) return;
      store.setUi({ calendarSelectedDate: cell.getAttribute('data-select-date') });
    });
  });

  root.querySelectorAll('[data-quick-book]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      openNewMeetingModal('', btn.getAttribute('data-quick-book'));
    });
  });

  root.querySelectorAll('[data-del-meeting]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.getAttribute('data-del-meeting');
      store.update((s) => ({ ...s, meetings: s.meetings.filter((m) => m.id !== id) }));
      showToast('Meeting deleted (syncing to Supabase)');
    });
  });

  root.querySelectorAll('[data-open-meeting]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      openMeetingDetailModal(el.getAttribute('data-open-meeting'));
    });
  });
}
