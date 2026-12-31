// Private Admin Backend Passcode Verification
// Configure ADMIN_PASSCODE in Vercel Environment Variables (defaults to "greenway2026" until changed).

import crypto from 'node:crypto';

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export default async function handler(req, res) {
  if (req.method === 'GET') {
    return res.status(200).json({
      protected: true,
      customPasscodeConfigured: Boolean((process.env.ADMIN_PASSCODE || '').trim()),
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const submitted = String(body.passcode || '').trim();
    const expected = (process.env.ADMIN_PASSCODE || 'greenway2026').trim();

    if (!submitted || !safeEqual(submitted, expected)) {
      return res.status(401).json({ ok: false, error: 'Incorrect passcode. Please try again.' });
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err?.message || 'Invalid request body' });
  }
}
