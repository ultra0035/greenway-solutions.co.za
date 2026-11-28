// Vercel Serverless Function — Google Calendar Two-Way Sync Stub

export default function handler(req, res) {
  res.status(200).json({
    provider: 'google-calendar',
    configured: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
    status: 'phase-2-stub-ready',
    note: 'Phase 2 ready: add Google OAuth credentials in Vercel Environment Variables.',
  });
}
