// Vercel Serverless Function — Real OpenAI GPT 3-Reply Copilot
// Reads the contact dossier + founder's initial message + manually logged customer reply
// and returns 3 tailored WhatsApp or Email reply drafts for Greenway Solutions.
// Env vars: OPENAI_API_KEY (required), OPENAI_MODEL (optional, default: "gpt-4o-mini")

export const config = {
  maxDuration: 30,
};

const SYSTEM_PROMPT = `You are the Founder Sales Copilot for Greenway Solutions (South Africa — tagline: "Bringing ideas to life").
The founder reaches out to leads manually on WhatsApp or Email and logs the customer's reply here.
Greenway Solutions bills in ZAR (South African Rand), Non-VAT (no tax), offering either:
- Once-Off Projects (Admin/Onboarding Fee + optional Software Setup Fee + Project Fee paid in stages)
- Monthly Retainers (Admin/Onboarding Fee + Software Setup Fee + recurring Monthly Fee)

Your job: Write 3 distinct, natural, human-sounding reply options the founder can copy and paste directly.
Never sound robotic, pushy, or overly corporate. Keep WhatsApp replies punchy and conversational (2-4 sentences). Keep Emails crisp and executive with clear subject lines.

Return STRICT JSON with this exact shape:
{
  "replies": [
    {
      "id": "gpt_1",
      "label": "1 · Short & Direct",
      "tone": "Brief label of angle (2-4 words)",
      "subject": "Email subject line (ONLY include when channel is email, otherwise omit or empty string)",
      "body": "Exact ready-to-send message text"
    },
    {
      "id": "gpt_2",
      "label": "2 · Value & Proof Angle",
      "tone": "Brief label",
      "subject": "...",
      "body": "..."
    },
    {
      "id": "gpt_3",
      "label": "3 · Low-Friction Next Step",
      "tone": "Brief label",
      "subject": "...",
      "body": "..."
    }
  ]
}`;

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
    const { contact = {}, messages = [], channel = 'whatsapp', mode = 'reply' } = body;

    const historyText = (Array.isArray(messages) ? messages : [])
      .slice(-10)
      .map((m) => {
        const who = m.direction === 'inbound' ? 'CUSTOMER REPLY' : 'FOUNDER SENT';
        const subj = m.subject ? ` [Subject: ${m.subject}]` : '';
        return `${who} (${m.channel || channel})${subj}: ${m.body}`;
      })
      .join('\n');

    const userPrompt = `Channel: ${channel.toUpperCase()}
Goal: ${mode === 'followup' ? 'Write 3 follow-up options after 4 days of no reply.' : 'Write 3 tailored reply/outreach options based on the lead dossier and conversation below.'}

Lead Dossier:
- Name: ${contact.name || 'Unknown'}
- Company: ${contact.company || 'Unknown'}
- Industry: ${contact.industry || 'General'}
- Platform: ${contact.platform || 'Manual'} (${contact.handle || ''})
- Followers: ${contact.followers || 0}, Likes: ${contact.likes || 0}
- Website: ${contact.website || 'NONE (opportunity)'}
- Current Pipeline Stage: ${contact.stage || '1st Outreach'}
- Notes / Profile Summary: ${contact.extractedInfo || contact.notes || 'None'}

Logged Conversation History:
${historyText || '(No messages logged yet — draft 3 high-converting initial outreach openers.)'}

Return valid JSON with exactly 3 replies.`;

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
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userPrompt },
        ],
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      return res.status(502).json({
        configured: true,
        error: `OpenAI API error (${response.status}): ${errText.slice(0, 220)}`,
      });
    }

    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content || '{}';
    const parsed = JSON.parse(content);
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
      error: err?.message || 'GPT reply generation failed',
    });
  }
}
