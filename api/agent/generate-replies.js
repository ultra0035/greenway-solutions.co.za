// Vercel Serverless Function — Real OpenAI GPT Personalized Outreach & Reply Generator
// Supports:
//   1. mode = "outreach_sequence": generates personalized 1st Outreach, 2nd Outreach (4-day follow-up),
//      and 3rd Outreach (loop closer) based on scraped Google Maps / TikTok / Facebook lead intelligence.
//   2. mode = "reply": generates 3 tailored responses after the founder pastes what the lead replied.
// Env vars: OPENAI_API_KEY (required), OPENAI_MODEL (optional, default: "gpt-4o-mini")

export const config = {
  maxDuration: 30,
};

const OUTREACH_SEQUENCE_PROMPT = `You are the Founder Outreach Writer for Greenway Solutions (South Africa — tagline: "Bringing ideas to life").
We build fast, high-converting websites, WhatsApp quote/booking flows, and lead systems for SA businesses in ZAR (Non-VAT).
We send messages manually on WhatsApp or Email (never automated spam).

Your job: Using the scraped lead details (location, star rating, review count, business hours, customer review snippet, website gap, Google Ads activity, or DIY builder site), write 3 hyper-personalized, natural South African outreach messages:
1. "first" (1st Outreach — warm opener referencing something specific & genuine from their scraped data + clear low-friction question)
2. "second" (2nd Outreach — friendly 4-day follow-up bump adding a quick practical value point)
3. "third" (3rd Outreach — polite, zero-pressure loop closer)

Keep WhatsApp messages short & human (2-3 sentences max). Keep Emails crisp with natural subject lines. Never sound robotic or salesy.

Return STRICT JSON:
{
  "sequence": {
    "first": { "label": "1st Outreach · Personalized Opener", "tone": "2-4 word angle", "subject": "Email subject (empty string if whatsapp)", "body": "..." },
    "second": { "label": "2nd Outreach · 4-Day Follow-Up", "tone": "2-4 word angle", "subject": "...", "body": "..." },
    "third": { "label": "3rd Outreach · Polite Loop-Closer", "tone": "2-4 word angle", "subject": "...", "body": "..." }
  }
}`;

const REPLY_SYSTEM_PROMPT = `You are the Founder Sales Copilot for Greenway Solutions (South Africa — tagline: "Bringing ideas to life").
The founder reaches out manually on WhatsApp or Email and pastes the customer's reply here.
Greenway Solutions bills in ZAR (South African Rand), Non-VAT (no tax), offering:
- Once-Off Projects (Admin/Onboarding Fee + optional Software Setup Fee + Project Fee paid in stages)
- Monthly Retainers (Admin/Onboarding Fee + Software Setup Fee + recurring Monthly Fee)

Write 3 distinct, natural, human-sounding reply options the founder can copy and send directly.
Keep WhatsApp replies punchy (2-4 sentences). Keep Emails crisp with clear subject lines.

Return STRICT JSON:
{
  "replies": [
    { "id": "gpt_1", "label": "1 · Short & Direct", "tone": "Brief angle", "subject": "", "body": "..." },
    { "id": "gpt_2", "label": "2 · Value & Proof Angle", "tone": "Brief angle", "subject": "", "body": "..." },
    { "id": "gpt_3", "label": "3 · Low-Friction Next Step", "tone": "Brief angle", "subject": "", "body": "..." }
  ]
}`;

function formatLeadDossier(contact = {}) {
  return `Lead Dossier:
- Contact Name: ${contact.name || 'Not listed (address team/business)'}
- Business / Company: ${contact.company || 'Unknown'}
- Niche / Industry: ${contact.industry || 'General'}
- Source Platform: ${contact.platform || 'Google Maps'} ${contact.handle ? `(${contact.handle})` : ''}
- Location / Address: ${contact.location || 'South Africa'}
- Google Rating & Reviews: ${contact.rating ? `${contact.rating}★ (${contact.reviewCount || 0} reviews)` : 'Not listed'}
- Business Hours: ${contact.businessHours || 'Not listed'}
- Website: ${contact.website || 'NONE (No website opportunity)'}
- Opportunity Flags: ${(contact.opportunityFlags || []).join(', ') || 'None'}
- Real Customer Review Quote: ${contact.reviewSnippet ? `"${contact.reviewSnippet}"` : 'None'}
- Scraped Summary / Notes: ${contact.extractedInfo || contact.notes || 'None'}
- Current Pipeline Stage: ${contact.stage || 'Uncontacted'}`;
}

export default async function handler(req, res) {
  if (req.method === 'GET') {
    return res.status(200).json({
      provider: 'openai-gpt',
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
      error: 'OPENAI_API_KEY is not configured in Vercel Environment Variables.',
    });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const { contact = {}, messages = [], customerReply = '', channel = 'whatsapp', mode = 'reply' } = body;

    if (mode === 'outreach_sequence') {
      const userPrompt = `Channel: ${channel.toUpperCase()}\n\n${formatLeadDossier(contact)}\n\nWrite personalized 1st Outreach, 2nd Outreach (4-day follow-up), and 3rd Outreach messages based specifically on this scraped data. Return valid JSON only.`;

      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          response_format: { type: 'json_object' },
          temperature: 0.7,
          max_tokens: 950,
          messages: [
            { role: 'system', content: OUTREACH_SEQUENCE_PROMPT },
            { role: 'user', content: userPrompt },
          ],
        }),
      });

      if (!response.ok) {
        const errText = await response.text();
        return res.status(502).json({ configured: true, error: `OpenAI API error (${response.status}): ${errText.slice(0, 220)}` });
      }

      const data = await response.json();
      const parsed = JSON.parse(data?.choices?.[0]?.message?.content || '{}');
      if (!parsed.sequence?.first) {
        return res.status(502).json({ configured: true, error: 'OpenAI returned incomplete outreach sequence' });
      }
      return res.status(200).json({
        configured: true,
        provider: 'openai-gpt',
        model,
        sequence: parsed.sequence,
      });
    }

    // Customer Reply mode
    const historyText = (Array.isArray(messages) ? messages : [])
      .slice(-6)
      .map((m) => `${m.direction === 'inbound' ? 'CUSTOMER REPLY' : 'FOUNDER SENT'}: ${m.body}`)
      .join('\n');

    const replySnippet = customerReply ? `LATEST CUSTOMER REPLY:\n"${customerReply}"` : (historyText || '(No reply text pasted yet — draft 3 helpful follow-up responses.)');

    const userPrompt = `Channel: ${channel.toUpperCase()}\n\n${formatLeadDossier(contact)}\n\n${replySnippet}\n\nReturn valid JSON with exactly 3 tailored replies.`;

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        response_format: { type: 'json_object' },
        temperature: 0.7,
        max_tokens: 900,
        messages: [
          { role: 'system', content: REPLY_SYSTEM_PROMPT },
          { role: 'user', content: userPrompt },
        ],
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      return res.status(502).json({ configured: true, error: `OpenAI API error (${response.status}): ${errText.slice(0, 220)}` });
    }

    const data = await response.json();
    const parsed = JSON.parse(data?.choices?.[0]?.message?.content || '{}');
    const replies = Array.isArray(parsed.replies) ? parsed.replies.slice(0, 3) : [];
    if (!replies.length) {
      return res.status(502).json({ configured: true, error: 'OpenAI returned empty replies list' });
    }

    return res.status(200).json({
      configured: true,
      provider: 'openai-gpt',
      model,
      replies: replies.map((r, idx) => ({
        id: r.id || `gpt_${idx + 1}`,
        label: String(r.label || `${idx + 1} · Reply Option`),
        tone: String(r.tone || 'OpenAI GPT'),
        subject: channel === 'email' ? String(r.subject || `Re: ${contact.company || 'Greenway Solutions'}`) : undefined,
        body: String(r.body || '').trim(),
      })),
    });
  } catch (err) {
    return res.status(500).json({
      configured: true,
      error: err?.message || 'GPT generation failed',
    });
  }
}
