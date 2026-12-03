// Vercel Serverless Function — Real OpenAI GPT Vision Lead Sorter + Optional CSV Hook Polisher
// Extracts structured business profile fields from TikTok / Facebook / Google Maps screenshots
// OR polishes scraped Google Maps CSV leads into sharp personalized outreach hooks.
// Env vars: OPENAI_API_KEY (required), OPENAI_MODEL (optional, default: "gpt-4o-mini")

export const config = {
  maxDuration: 60,
};

const VISION_SYSTEM_PROMPT = `You are the Lead Sorter Agent for Greenway Solutions (South Africa).
You inspect screenshots of TikTok, Facebook, or Google Maps business profiles and extract clean, accurate CRM lead data.

Return STRICT JSON matching this exact object shape:
{
  "name": "Owner or contact person name if visible, otherwise empty string",
  "company": "Business / page / brand name",
  "industry": "Concise industry/niche category (e.g. Plumber, Laundromat, Dog Groomer, Beauty & Aesthetics, Solar, E-Commerce)",
  "phone": "Phone or WhatsApp number if visible (normalize SA numbers like +27 ... when clear), else empty string",
  "email": "Email address if visible, else empty string",
  "website": "Full https:// website URL if visible, else empty string",
  "platform": "TikTok" or "Facebook" or "Google Maps",
  "handle": "@handle or page slug if visible, else empty string",
  "location": "City, suburb, or street address if visible, else empty string",
  "rating": number 0-5 (0 if not visible),
  "reviewCount": integer (0 if not visible),
  "businessHours": "Opening hours if visible (e.g. Open 24 hours), else empty string",
  "reviewSnippet": "Notable customer review quote if visible, else empty string",
  "likes": integer (0 if not visible; convert 12.4K -> 12400, 1.2M -> 1200000),
  "followers": integer (0 if not visible; convert 12.4K -> 12400, 1.2M -> 1200000),
  "extractedInfo": "2-sentence sharp summary of location, reviews/traction, offer, and biggest digital/sales gap or personalized outreach hook",
  "confidence": integer 0-100
}

Rules:
- Never invent a phone number, email, website, rating, or review that is NOT in the screenshot. Leave empty string "" or 0 if missing.
- Convert shorthand numbers (K / M) accurately to integers.
- Always return valid JSON only.`;

const POLISH_CSV_PROMPT = `You are the Lead Intelligence Analyst for Greenway Solutions (South Africa — web design, booking & WhatsApp lead systems in ZAR, no VAT).
Given a JSON array of scraped Google Maps leads (with company, industry, location, rating, reviewCount, businessHours, website, reviewSnippet, opportunityFlags), write a sharp 1-2 sentence personalized sales insight & outreach hook ("extractedInfo") for each lead.
Highlight interesting facts (e.g., running Google Ads, high reviews with a DIY/missing site, 24h emergency service, specific review praise, or low rating trust gap).
Return STRICT JSON: { "hooks": [ { "id": "...", "extractedInfo": "..." } ] }`;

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
      max_tokens: 700,
      messages: [
        { role: 'system', content: VISION_SYSTEM_PROMPT },
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: `Extract all business lead details (including location, rating, reviews, hours, and interesting hooks if visible) from this screenshot (filename: ${fileName || 'screenshot.jpg'}). Return valid JSON only.`,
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
  const validPlat = ['TikTok', 'Facebook', 'Google Maps'].includes(parsed.platform) ? parsed.platform : 'TikTok';

  return {
    sourceScreenshotName: fileName || 'screenshot.jpg',
    name: String(parsed.name || '').trim(),
    company: String(parsed.company || fileName || 'Unnamed Business').trim(),
    industry: String(parsed.industry || 'General').trim(),
    phone: String(parsed.phone || '').trim(),
    email: String(parsed.email || '').trim(),
    website: String(parsed.website || '').trim(),
    platform: validPlat,
    handle: String(parsed.handle || '').trim(),
    location: String(parsed.location || '').trim(),
    rating: Math.min(5, Math.max(0, Number(parsed.rating) || 0)),
    reviewCount: Math.max(0, Math.round(Number(parsed.reviewCount) || 0)),
    businessHours: String(parsed.businessHours || '').trim(),
    reviewSnippet: String(parsed.reviewSnippet || '').trim(),
    likes: Math.max(0, Math.round(Number(parsed.likes) || 0)),
    followers: Math.max(0, Math.round(Number(parsed.followers) || 0)),
    extractedInfo: String(parsed.extractedInfo || '').trim(),
    confidence: Math.min(100, Math.max(0, Math.round(Number(parsed.confidence) || 85))),
  };
}

async function polishCsvHooks(leads, apiKey, model) {
  const compact = leads.slice(0, 20).map((l) => ({
    id: l.id,
    company: l.company,
    industry: l.industry,
    location: l.location,
    rating: l.rating,
    reviewCount: l.reviewCount,
    businessHours: l.businessHours,
    website: l.website || 'NONE',
    reviewSnippet: l.reviewSnippet,
    opportunityFlags: l.opportunityFlags || [],
  }));

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      response_format: { type: 'json_object' },
      temperature: 0.4,
      max_tokens: 1400,
      messages: [
        { role: 'system', content: POLISH_CSV_PROMPT },
        { role: 'user', content: JSON.stringify(compact) },
      ],
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`OpenAI API error (${response.status}): ${errText.slice(0, 220)}`);
  }

  const data = await response.json();
  const parsed = JSON.parse(data?.choices?.[0]?.message?.content || '{}');
  return Array.isArray(parsed.hooks) ? parsed.hooks : [];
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

    // Optional CSV hook polishing mode
    if (body.mode === 'polish-csv') {
      const leads = Array.isArray(body.leads) ? body.leads : [];
      if (!leads.length) return res.status(400).json({ error: 'No leads provided to polish.' });
      const hooks = await polishCsvHooks(leads, apiKey, model);
      return res.status(200).json({ configured: true, provider: 'openai-gpt', model, hooks });
    }

    const images = Array.isArray(body.images) ? body.images : [];
    if (!images.length) {
      return res.status(400).json({ error: 'No images provided in request body.' });
    }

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
