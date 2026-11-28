// Meeting Calendar — Month, Week & Agenda views synced with leads (auto-moves lead to "Booked Meeting")

import { esc, formatDate, todayIso } from '../data.js';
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
    cells.push({
      iso,
      day: cur.getDate(),
      inMonth: cur.getMonth() === month,
    });
  }
  const monthLabel = firstOfMonth.toLocaleDateString('en-ZA', { month: 'long', year: 'numeric' });
  return { cells, monthLabel, year, month };
}

function shiftMonth(cursorDateStr, delta) {
  const d = new Date(cursorDateStr + 'T12:00:00');
  d.setMonth(d.getMonth() + delta);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

export function openNewMeetingModal(preselectContactId = '') {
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
        <div class="field"><label>Date *</label><input class="input mono" type="date" name="date" value="${todayIso()}" required /></div>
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

        store.update((s) => ({
          ...s,
          meetings: [...s.meetings, meeting],
          contacts: shouldPromote
            ? s.contacts.map((c) => (c.id === contactId ? { ...c, stage: 'Booked Meeting' } : c))
            : s.contacts,
          automationLog: [
            {
              id: `al_${Date.now()}`,
              timestamp: new Date().toISOString(),
              text: `Meeting booked with ${contact?.company || 'Lead'} on ${meeting.date} ${meeting.time}${shouldPromote ? ' → Auto-moved to Booked Meeting' : ''}.`,
            },
            ...(s.automationLog || []),
          ].slice(0, 30),
        }));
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
  const cursor = ui.calendarCursor || todayIso();
  const { cells, monthLabel } = getMonthGrid(cursor);
  const meetings = [...state.meetings].sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  const today = todayIso();

  return `
    <div class="flex items-center justify-between flex-wrap gap-3 mb-4">
      <div>
        <h2 style="margin:0;font-size:21px;font-weight:750;letter-spacing:-0.025em">Meeting Calendar</h2>
        <p class="text-muted text-sm" style="margin:3px 0 0">Discovery calls, proposal walkthroughs & client check-ins · Auto-syncs with your <strong>Booked Meeting</strong> stage.</p>
      </div>
      <div class="flex items-center gap-2 flex-wrap">
        <div class="tabs">
          <button class="tab-btn ${mode === 'month' ? 'active' : ''}" data-cal-mode="month">Month</button>
          <button class="tab-btn ${mode === 'week' ? 'active' : ''}" data-cal-mode="week">Week</button>
          <button class="tab-btn ${mode === 'agenda' ? 'active' : ''}" data-cal-mode="agenda">Agenda</button>
        </div>
        <button class="btn btn-primary" id="cal-new-meeting">${icon('plus')} Book Meeting</button>
      </div>
    </div>

    ${mode === 'month' ? `
      <div class="card">
        <div class="card-header">
          <div class="flex items-center gap-2">
            <button class="btn btn-sm" id="cal-prev">←</button>
            <h3 class="card-title" style="min-width:160px;text-align:center">${esc(monthLabel)}</h3>
            <button class="btn btn-sm" id="cal-next">→</button>
          </div>
          <span class="badge">Phase 2: Google Calendar Two-Way Sync Ready</span>
        </div>
        <div class="cal-grid">
          ${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => `<div class="cal-day-head">${d}</div>`).join('')}
          ${cells.map((cell) => {
            const dayMeetings = meetings.filter((m) => m.date === cell.iso);
            return `
              <div class="cal-cell ${cell.inMonth ? '' : 'muted'} ${cell.iso === today ? 'today' : ''}">
                <div class="mono text-xs ${cell.iso === today ? 'font-bold' : 'text-muted'}">${cell.day}</div>
                ${dayMeetings.map((m) => `
                  <div class="cal-event" data-open-meeting="${esc(m.id)}" title="${esc(m.title)}">
                    <span class="mono">${esc(m.time)}</span> ${esc(m.title)}
                  </div>
                `).join('')}
              </div>
            `;
          }).join('')}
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
                <div class="font-bold text-sm mb-3">${esc(dayLabel)} ${i === 0 ? '<span class="badge badge-brand">Today</span>' : ''}</div>
                ${dayMeetings.length ? dayMeetings.map((m) => `
                  <div class="cal-event mb-3" style="white-space:normal;padding:7px 9px" data-open-meeting="${esc(m.id)}">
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
                <span class="badge ${m.status === 'Completed' ? 'badge-brand' : 'badge-sky'}">${esc(m.status)}</span>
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
    setTimeout(() => openNewMeetingModal(pre), 30);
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
  root.querySelector('#cal-new-meeting')?.addEventListener('click', () => openNewMeetingModal());
  root.querySelectorAll('[data-open-meeting]').forEach((el) => {
    el.addEventListener('click', () => openMeetingDetailModal(el.getAttribute('data-open-meeting')));
  });
}
