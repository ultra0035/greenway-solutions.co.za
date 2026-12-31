export default function handler(req, res) {
  res.status(200).json({
    status: 'ok',
    service: 'greenway-bos',
    platform: 'vercel',
    openaiConfigured: Boolean(process.env.OPENAI_API_KEY),
    openaiModel: process.env.OPENAI_MODEL || 'gpt-4o-mini',
    timestamp: new Date().toISOString(),
  });
}
