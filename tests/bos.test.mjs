import test from 'node:test';
import assert from 'node:assert/strict';

import { createServer, parseWhatsAppWebhook } from '../server.mjs';
import { createSeedState, PIPELINE_STAGES, SA_VAT_THRESHOLD_ZAR } from '../public/js/data.js';
import {
  extractLeadsFromBatch,
  generateThreeReplies,
  applyListenerEvent,
  calculateInvoiceTotalZar,
  computeAnalytics,
} from '../public/js/engine.js';

test('Lead Sorter Agent handles 100 screenshots, scores leads, and detects duplicates', () => {
  const seed = createSeedState();
  const batchInputs = Array.from({ length: 100 }, (_, i) => ({
    fileName: `${i % 2 === 0 ? 'tiktok' : 'facebook'}_lead_${i + 1}.png`,
  }));
  const extracted = extractLeadsFromBatch(batchInputs, seed.contacts);
  assert.equal(extracted.length, 100);
  assert.ok(extracted[0].saveDate);
  assert.ok(extracted[0].company);
  assert.ok(extracted[0].followers > 0);
  assert.ok(['Hot', 'Warm', 'Cold'].includes(extracted[0].heatScore));

  // Verify duplicate detection when matching existing contact phone/company
  const dupCheck = extractLeadsFromBatch([{ fileName: 'kasi.png' }], [
    ...seed.contacts,
    { id: 'dup', company: extracted[0].company, phone: extracted[0].phone, email: extracted[0].email },
  ]);
  assert.equal(dupCheck[0].isDuplicate, true);
  assert.equal(dupCheck[0].selected, false);
});

test('Read-Only Listener auto-advances 1st -> 2nd -> 3rd Outreach and ignores unwatched contacts', () => {
  let state = createSeedState();
  // Create fresh watched lead with 0 outbounds
  const freshLead = {
    ...state.contacts[0],
    id: 'c_test_watch',
    company: 'Test Watch Co',
    stage: '1st Outreach',
    outboundCount: 0,
    unreadCount: 0,
    listeningEnabled: true,
  };
  state = { ...state, contacts: [freshLead, ...state.contacts] };

  // Outbound #1 -> 1st Outreach
  let res = applyListenerEvent(state, { contactId: 'c_test_watch', channel: 'whatsapp', direction: 'outbound', body: 'Msg 1' });
  assert.equal(res.ignored, false);
  state = res.state;
  assert.equal(state.contacts[0].stage, '1st Outreach');
  assert.equal(state.contacts[0].outboundCount, 1);

  // Outbound #2 -> 2nd Outreach
  res = applyListenerEvent(state, { contactId: 'c_test_watch', channel: 'whatsapp', direction: 'outbound', body: 'Msg 2' });
  state = res.state;
  assert.equal(state.contacts[0].stage, '2nd Outreach');
  assert.equal(state.contacts[0].outboundCount, 2);

  // Outbound #3 -> 3rd Outreach
  res = applyListenerEvent(state, { contactId: 'c_test_watch', channel: 'email', direction: 'outbound', body: 'Msg 3' });
  state = res.state;
  assert.equal(state.contacts[0].stage, '3rd Outreach');
  assert.equal(state.contacts[0].outboundCount, 3);

  // Inbound reply -> increments unread count
  res = applyListenerEvent(state, { contactId: 'c_test_watch', channel: 'whatsapp', direction: 'inbound', body: 'Interested!' });
  state = res.state;
  assert.equal(state.contacts[0].unreadCount, 1);

  // Pause listening -> events must be ignored
  state = {
    ...state,
    contacts: state.contacts.map((c) => (c.id === 'c_test_watch' ? { ...c, listeningEnabled: false } : c)),
  };
  res = applyListenerEvent(state, { contactId: 'c_test_watch', channel: 'whatsapp', direction: 'outbound', body: 'Ignored' });
  assert.equal(res.ignored, true);
});

test('3-Reply AI Copilot always produces 3 tailored manual templates', () => {
  const seed = createSeedState();
  const c1 = seed.contacts[0];
  const msgs = seed.messages.filter((m) => m.contactId === c1.id);
  const replies = generateThreeReplies(c1, msgs, 0);
  assert.equal(replies.length, 3);
  for (const r of replies) {
    assert.ok(r.body.includes(c1.name.split(' ')[0]) || r.body.includes(c1.company));
  }
});

test('ZAR Non-VAT Invoice calculation applies zero tax and analytics tracks R1M threshold', () => {
  const inv = {
    items: [
      { description: 'Build', quantity: 1, unitPriceZar: 25000 },
      { description: 'Extra', quantity: 2, unitPriceZar: 3500 },
    ],
  };
  assert.equal(calculateInvoiceTotalZar(inv), 32000);

  const seed = createSeedState();
  const stats = computeAnalytics(seed);
  assert.equal(stats.stageCounts.length, 9);
  assert.deepEqual(stats.stageCounts.map((s) => s.stage), PIPELINE_STAGES);
  assert.ok(stats.collectedZar > 0);
  assert.ok(stats.collectedZar < SA_VAT_THRESHOLD_ZAR);
  assert.equal(stats.vatRemainingZar, SA_VAT_THRESHOLD_ZAR - stats.collectedZar);
});

test('Meta WhatsApp Cloud API webhook parser normalizes inbound & outbound echo events', () => {
  const parsed = parseWhatsAppWebhook({
    entry: [
      {
        changes: [
          {
            value: {
              messages: [{ id: 'wamid.1', from: '27824117820', timestamp: '1764320000', type: 'text', text: { body: 'Yes let us meet!' } }],
              message_echoes: [{ id: 'wamid.2', to: '27824117820', timestamp: '1764320010', type: 'text', text: { body: 'Sent from phone' } }],
            },
          },
        ],
      },
    ],
  });
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].direction, 'inbound');
  assert.equal(parsed[1].direction, 'outbound');
});

test('HTTP Server serves index, health, and Phase 2 webhook verification', async () => {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    const health = await fetch(`${base}/api/health`).then((r) => r.json());
    assert.equal(health.status, 'ok');

    const waChallenge = await fetch(
      `${base}/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=greenway-bos-verify&hub.challenge=CHALLENGE_OK`
    ).then((r) => r.text());
    assert.equal(waChallenge, 'CHALLENGE_OK');

    const emailStub = await fetch(`${base}/api/sync/email`).then((r) => r.json());
    assert.equal(emailStub.provider, 'hostking-imap');
    assert.equal(emailStub.mode, 'read-only-listener');

    const html = await fetch(`${base}/`).then((r) => r.text());
    assert.ok(html.includes('Greenway Solutions BOS'));
  } finally {
    server.close();
  }
});
