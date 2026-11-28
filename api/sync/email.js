// Vercel Serverless Function — Hostking Email IMAP Read-Only Listener Stub

export default function handler(req, res) {
  res.status(200).json({
    provider: 'hostking-imap',
    mode: 'read-only-listener',
    configured: Boolean(process.env.HOSTKING_IMAP_HOST && process.env.HOSTKING_IMAP_USER),
    expectedEnv: ['HOSTKING_IMAP_HOST', 'HOSTKING_IMAP_PORT', 'HOSTKING_IMAP_USER', 'HOSTKING_IMAP_PASS'],
    syncedMessages: [],
    note: 'Phase 2 ready: add Hostking IMAP environment variables in Vercel Project Settings.',
  });
}
