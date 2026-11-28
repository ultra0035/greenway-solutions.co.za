import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const STATE_FILE = path.join(DATA_DIR, 'bos-state.json');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

async function readBody(req, maxBytes = 10 * 1024 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) {
      throw new Error('Payload too large');
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf-8');
}

async function ensureDataDir() {
  await fs.mkdir(DATA_DIR, { recursive: true });
}

/**
 * Normalize a Meta WhatsApp Business Cloud API webhook payload into BOS read-only listener events.
 * Phase 2 ready: strictly read-only — logs inbound/outbound events without sending replies.
 */
export function parseWhatsAppWebhook(payload) {
  const events = [];
  const entries = Array.isArray(payload?.entry) ? payload.entry : [];
  for (const entry of entries) {
    const changes = Array.isArray(entry?.changes) ? entry.changes : [];
    for (const change of changes) {
      const value = change?.value || {};
      const messages = Array.isArray(value.messages) ? value.messages : [];
      for (const msg of messages) {
        events.push({
          id: msg.id || `wa_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          channel: 'whatsapp',
          direction: 'inbound',
          from: msg.from || '',
          body: msg.text?.body || msg.caption || `[${msg.type || 'media'} message]`,
          timestamp: msg.timestamp
            ? new Date(Number(msg.timestamp) * 1000).toISOString()
            : new Date().toISOString(),
          detectedByListener: true,
        });
      }
      // Outbound message echo / status tracking when sent from connected WhatsApp Business device
      const echoes = Array.isArray(value.message_echoes) ? value.message_echoes : [];
      for (const echo of echoes) {
        events.push({
          id: echo.id || `wa_echo_${Date.now()}`,
          channel: 'whatsapp',
          direction: 'outbound',
          to: echo.to || '',
          body: echo.text?.body || '[Outbound WhatsApp message]',
          timestamp: echo.timestamp
            ? new Date(Number(echo.timestamp) * 1000).toISOString()
            : new Date().toISOString(),
          detectedByListener: true,
        });
      }
    }
  }
  return events;
}

export function createServer() {
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      const { pathname } = url;

      // Healthcheck
      if (pathname === '/api/health' && req.method === 'GET') {
        return sendJson(res, 200, {
          status: 'ok',
          service: 'greenway-bos',
          mode: 'phase-1-local-with-phase-2-stubs',
          timestamp: new Date().toISOString(),
        });
      }

      // Persistent local BOS state (disk backup alongside browser localStorage)
      if (pathname === '/api/state') {
        if (req.method === 'GET') {
          try {
            const raw = await fs.readFile(STATE_FILE, 'utf-8');
            return sendJson(res, 200, { exists: true, state: JSON.parse(raw) });
          } catch {
            return sendJson(res, 200, { exists: false, state: null });
          }
        }
        if (req.method === 'POST') {
          const raw = await readBody(req);
          const parsed = JSON.parse(raw || '{}');
          await ensureDataDir();
          await fs.writeFile(STATE_FILE, JSON.stringify(parsed, null, 2), 'utf-8');
          return sendJson(res, 200, { saved: true, timestamp: new Date().toISOString() });
        }
      }

      // Phase 2 Stub 1: Meta WhatsApp Business Cloud API Read-Only Webhook
      if (pathname === '/api/webhooks/whatsapp') {
        if (req.method === 'GET') {
          const mode = url.searchParams.get('hub.mode');
          const token = url.searchParams.get('hub.verify_token');
          const challenge = url.searchParams.get('hub.challenge');
          const expectedToken = process.env.WHATSAPP_VERIFY_TOKEN || 'greenway-bos-verify';

          if (mode === 'subscribe' && token === expectedToken && challenge) {
            res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
            return res.end(challenge);
          }
          return sendJson(res, 403, { error: 'Webhook verification failed' });
        }
        if (req.method === 'POST') {
          const raw = await readBody(req);
          const payload = raw ? JSON.parse(raw) : {};
          const normalizedEvents = parseWhatsAppWebhook(payload);
          return sendJson(res, 200, {
            received: true,
            mode: 'read-only-listener',
            eventsDetected: normalizedEvents.length,
            events: normalizedEvents,
          });
        }
      }

      // Phase 2 Stub 2: Hostking IMAP Email Read-Only Listener
      if (pathname === '/api/sync/email') {
        if (req.method === 'GET' || req.method === 'POST') {
          return sendJson(res, 200, {
            provider: 'hostking-imap',
            mode: 'read-only-listener',
            configured: Boolean(process.env.HOSTKING_IMAP_HOST && process.env.HOSTKING_IMAP_USER),
            expectedEnv: ['HOSTKING_IMAP_HOST', 'HOSTKING_IMAP_PORT', 'HOSTKING_IMAP_USER', 'HOSTKING_IMAP_PASS'],
            syncedMessages: [],
            note: 'Phase 2 ready: set Hostking IMAP credentials to poll Inbox & Sent folders in read-only mode.',
          });
        }
      }

      // Phase 2 Stub 3: Lead Sorter AI Vision Extraction Endpoint
      if (pathname === '/api/agent/sort-leads') {
        if (req.method === 'POST') {
          const raw = await readBody(req);
          const body = raw ? JSON.parse(raw) : {};
          const files = Array.isArray(body.files) ? body.files : [];
          return sendJson(res, 200, {
            provider: process.env.VISION_AI_PROVIDER || 'local-phase1-extractor',
            liveAiConfigured: Boolean(process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY),
            processedCount: files.length,
            status: 'ready',
            note: 'Phase 2 ready: provide GEMINI_API_KEY or OPENAI_API_KEY for live OCR/Vision profile extraction.',
          });
        }
      }

      // Phase 2 Stub 4: Google Calendar Two-Way Sync
      if (pathname === '/api/calendar/sync') {
        return sendJson(res, 200, {
          provider: 'google-calendar',
          configured: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
          status: 'phase-2-stub-ready',
          note: 'Phase 2 ready: connect Google OAuth credentials for automatic two-way meeting sync.',
        });
      }

      // Static asset serving (with SPA fallback for /portal/* and sub-routes)
      const safePath = path.normalize(pathname === '/' ? '/index.html' : pathname).replace(/^(\.\.[/\\])+/, '');
      let filePath = path.join(PUBLIC_DIR, safePath);

      try {
        const stat = await fs.stat(filePath);
        if (stat.isDirectory()) {
          filePath = path.join(filePath, 'index.html');
        }
      } catch {
        // SPA fallback so deep links like /portal/proj_1 or /lead-sorter work cleanly
        filePath = path.join(PUBLIC_DIR, 'index.html');
      }

      const ext = path.extname(filePath).toLowerCase();
      const content = await fs.readFile(filePath);
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=300',
      });
      res.end(content);
    } catch (err) {
      sendJson(res, 500, { error: err?.message || 'Internal server error' });
    }
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const server = createServer();
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Greenway Solutions BOS running on http://localhost:${PORT}`);
  });
}
