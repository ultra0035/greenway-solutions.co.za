// Vercel Serverless Function — Lead Sorter Vision AI Extraction Stub

export default function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(200).json({
      provider: process.env.VISION_AI_PROVIDER || 'local-phase1-extractor',
      liveAiConfigured: Boolean(process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY),
      status: 'ready',
    });
  }
  const files = Array.isArray(req.body?.files) ? req.body.files : [];
  return res.status(200).json({
    provider: process.env.VISION_AI_PROVIDER || 'local-phase1-extractor',
    liveAiConfigured: Boolean(process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY),
    processedCount: files.length,
    status: 'ready',
    note: 'Phase 2 ready: add GEMINI_API_KEY or OPENAI_API_KEY in Vercel Environment Variables.',
  });
}
