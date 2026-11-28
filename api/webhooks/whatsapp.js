// Vercel Serverless Function — Meta WhatsApp Business Cloud API Read-Only Listener Webhook

export default function handler(req, res) {
  if (req.method === 'GET') {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];
    const expectedToken = process.env.WHATSAPP_VERIFY_TOKEN || 'greenway-bos-verify';

    if (mode === 'subscribe' && token === expectedToken && challenge) {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      return res.status(200).send(String(challenge));
    }
    return res.status(403).json({ error: 'Webhook verification failed' });
  }

  if (req.method === 'POST') {
    const payload = req.body || {};
    const events = [];
    for (const entry of Array.isArray(payload.entry) ? payload.entry : []) {
      for (const change of Array.isArray(entry.changes) ? entry.changes : []) {
        const value = change.value || {};
        for (const msg of Array.isArray(value.messages) ? value.messages : []) {
          events.push({
            id: msg.id || `wa_${Date.now()}`,
            channel: 'whatsapp',
            direction: 'inbound',
            from: msg.from || '',
            body: msg.text?.body || msg.caption || `[${msg.type || 'media'} message]`,
            timestamp: msg.timestamp ? new Date(Number(msg.timestamp) * 1000).toISOString() : new Date().toISOString(),
            detectedByListener: true,
          });
        }
        for (const echo of Array.isArray(value.message_echoes) ? value.message_echoes : []) {
          events.push({
            id: echo.id || `wa_echo_${Date.now()}`,
            channel: 'whatsapp',
            direction: 'outbound',
            to: echo.to || '',
            body: echo.text?.body || '[Outbound WhatsApp message]',
            timestamp: echo.timestamp ? new Date(Number(echo.timestamp) * 1000).toISOString() : new Date().toISOString(),
            detectedByListener: true,
          });
        }
      }
    }
    return res.status(200).json({
      received: true,
      mode: 'read-only-listener',
      eventsDetected: events.length,
      events,
    });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
