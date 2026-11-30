// Vercel Serverless Function — Real OpenAI GPT Vision Lead Sorter
// Extracts structured business profile fields from TikTok / Facebook screenshots.
// Env vars (set in Vercel -> Project Settings -> Environment Variables):
//   OPENAI_API_KEY (required)
//   OPENAI_MODEL   (optional, default: "gpt-4o-mini", or set "gpt-4o" for max accuracy)

export const config = {
  maxDuration: 60,
};

const SYSTEM_PROMPT = `You are the Lead Sorter Agent for Greenway Solutions (South Africa).
You inspect screenshots of TikTok or Facebook business profiles and extract clean, accurate CRM lead data.

Return STRICT JSON matching this exact object shape:
{
  "name": "Owner or contact person name if visible, otherwise empty string",
  "company": "Business / page / brand name",
  "industry": "Concise industry category (e.g. Beauty & Aesthetics, Hospitality, Solar, E-Commerce Apparel)",
  "phone": "Phone or WhatsApp number if visible (normalize SA numbers like +27 ... when clear), else empty string",
  "email": "Email address if visible, else empty string",
  "website": "Full https:// website URL if visible, else empty string",
  "platform": "TikTok" or "Facebook",
  "handle": "@handle or page slug if visible, else empty string",
  "likes": integer (0 if not visible; convert 12.4K -> 12400, 1.2M -> 1200000),
  "followers": integer (0 if not visible; convert 12.4K -> 12400, 1.2M -> 1200000),
  "extractedInfo": "2-sentence sharp summary of bio, location, offer, and biggest digital/sales gap or opportunity",
  "confidence": integer 0-100
}

Rules:
- Never invent a phone number, email, or website that is NOT in the screenshot. Leave empty string "" if missing.
- Convert shorthand numbers (K / M) accurately to integers.
- Always return valid JSON only.`;

async function extractOneScreenshot({ fileName, dataUrl }, apiKey, model) {
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      response_format: { type: 'json_object' },
      temperature: 0.1,
      max_tokens: 600,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: `Extract all business lead details from this TikTok or Facebook profile screenshot (filename: ${fileName || 'screenshot.jpg'}). Return valid JSON only.`,
            },
            {
              type: 'image_url',
              image_url: {
                url: dataUrl,
                detail: 'high',
              },
            },
          ],
        },
      ],
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`OpenAI API error (${response.status}): ${errText.slice(0, 220)}`);
  }

  const data = await response.json();
  const content = data?.choices?.[0]?.message?.content || '{}';
  const parsed = JSON.parse(content);

  return {
    sourceScreenshotName: fileName || 'screenshot.jpg',
    name: String(parsed.name || '').trim(),
    company: String(parsed.company || fileName || 'Unnamed Business').trim(),
    industry: String(parsed.industry || 'General').trim(),
    phone: String(parsed.phone || '').trim(),
    email: String(parsed.email || '').trim(),
    website: String(parsed.website || '').trim(),
    platform: parsed.platform === 'Facebook' ? 'Facebook' : 'TikTok',
    handle: String(parsed.handle || '').trim(),
    likes: Math.max(0, Math.round(Number(parsed.likes) || 0)),
    followers: Math.max(0, Math.round(Number(parsed.followers) || 0)),
    extractedInfo: String(parsed.extractedInfo || '').trim(),
    confidence: Math.min(100, Math.max(0, Math.round(Number(parsed.confidence) || 85))),
  };
}

export default async function handler(req, res) {
  if (req.method === 'GET') {
    return res.status(200).json({
      provider: 'openai-vision',
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      configured: Boolean(process.env.OPENAI_API_KEY),
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';

  if (!apiKey) {
    return res.status(503).json({
      configured: false,
      error: 'OPENAI_API_KEY is not configured. Add OPENAI_API_KEY in Vercel -> Project Settings -> Environment Variables and redeploy.',
    });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const images = Array.isArray(body.images) ? body.images : [];

    if (!images.length) {
      return res.status(400).json({ error: 'No images provided in request body.' });
    }

    // Process up to 5 screenshots per serverless invocation in parallel
    const batch = images.slice(0, 5);
    const results = await Promise.all(
      batch.map(async (img) => {
        try {
          return { ok: true, lead: await extractOneScreenshot(img, apiKey, model) };
        } catch (err) {
          return {
            ok: false,
            fileName: img.fileName || 'screenshot.jpg',
            error: err?.message || 'Extraction failed',
          };
        }
      })
    );

    return res.status(200).json({
      configured: true,
      provider: 'openai-vision',
      model,
      results,
    });
  } catch (err) {
    return res.status(500).json({
      configured: true,
      error: err?.message || 'Lead Sorter GPT Vision failed',
    });
  }
}
