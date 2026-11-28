export default function handler(req, res) {
  res.status(200).json({
    status: 'ok',
    service: 'greenway-bos',
    platform: 'vercel',
    mode: 'phase-1-local-with-phase-2-stubs',
    timestamp: new Date().toISOString(),
  });
}
