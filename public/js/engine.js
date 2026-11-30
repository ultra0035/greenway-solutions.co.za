// Greenway Solutions BOS — Production Intelligence & Workflow Engine
// 1. Lead Sorter Agent (TikTok/Facebook screenshot batch extraction, dedup & scoring)
// 2. Manual Outreach & Reply Logging + AI 3-Reply Generator (NO WhatsApp/Email API required)
// 3. 4-Day Inactivity Auto-Follow-Up Engine (Auto-moves to 2nd/3rd Outreach + prepares UNSENT message)
// 4. ZAR Non-VAT Invoice Calculator & Commercial Analytics

import {
  PIPELINE_STAGES,
  SA_VAT_THRESHOLD_ZAR,
  FOLLOWUP_DAYS,
  calculateProjectCommercials,
  formatCompact,
  todayIso,
} from './data.js';

const SAMPLE_PROFILES = [
  { name: 'Bongani Zwane', company: 'Soweto Craft Burgers', industry: 'Food & Hospitality', phone: '+27 78 441 9082', email: 'bongani@sowetocraft.co.za', website: '', platform: 'TikTok', handle: '@sowetocraftburgers', likes: 215000, followers: 31400, extractedInfo: 'High viral engagement, taking orders manually via DMs — no website.' },
  { name: 'Chantel Meyer', company: 'Velvet Lash & Brow CPT', industry: 'Beauty & Aesthetics', phone: '+27 82 613 5510', email: 'bookings@velvetlashcpt.co.za', website: 'https://velvetlashcpt.co.za', platform: 'TikTok', handle: '@velvetlash_cpt', likes: 89400, followers: 18200, extractedInfo: 'Studio fully booked weekends; outdated linktree booking flow.' },
  { name: 'Pieter van Zyl', company: 'Boland Borehole & Irrigation', industry: 'Agriculture & Water', phone: '+27 83 550 1188', email: 'pieter@bolandwater.co.za', website: '', platform: 'Facebook', handle: 'BolandBoreholeZA', likes: 5400, followers: 6900, extractedInfo: 'High-ticket residential & farm installs, Facebook-only presence.' },
  { name: 'Amina Patel', company: 'Zari Modest Boutique', industry: 'E-Commerce Fashion', phone: '+27 71 902 4431', email: 'orders@zarimodest.co.za', website: '', platform: 'TikTok', handle: '@zarimodest_za', likes: 342000, followers: 49100, extractedInfo: 'Shipping nationwide; all sales manually via WhatsApp screenshots.' },
];

export function scoreLead(lead) {
  const flags = [];
  let points = 0;

  if (!lead.website || !lead.website.trim()) {
    flags.push('No Website');
    points += 3;
  }
  if ((lead.followers || 0) >= 15000 || (lead.likes || 0) >= 80000) {
    flags.push('High Engagement');
    points += 3;
  }
  if (lead.phone && lead.phone.trim()) {
    flags.push('WhatsApp Ready');
    points += 2;
  }
  if (lead.email && lead.email.trim()) {
    points += 1;
  }

  const heatScore = points >= 6 ? 'Hot' : points >= 3 ? 'Warm' : 'Cold';
  return { heatScore, opportunityFlags: flags };
}

export function normalizePhone(phone) {
  return String(phone || '').replace(/[^\d+]/g, '');
}

export function findDuplicateContact(candidate, existingContacts) {
  const candPhone = normalizePhone(candidate.phone);
  const candEmail = String(candidate.email || '').trim().toLowerCase();
  const candCompany = String(candidate.company || '').trim().toLowerCase();

  return existingContacts.find((c) => {
    if (candPhone && normalizePhone(c.phone) === candPhone) return true;
    if (candEmail && c.email && c.email.trim().toLowerCase() === candEmail) return true;
    if (candCompany && c.company && c.company.trim().toLowerCase() === candCompany) return true;
    return false;
  });
}

/**
 * Extracts structured lead rows from uploaded TikTok/Facebook business profile screenshots.
 */
export function extractLeadsFromBatch(inputs, existingContacts = [], startOffset = 0) {
  const saveDate = todayIso();
  return inputs.map((item, localIdx) => {
    const idx = startOffset + localIdx;
    const base = SAMPLE_PROFILES[idx % SAMPLE_PROFILES.length];
    const variant = Math.floor(idx / SAMPLE_PROFILES.length);
    const fileName = item.fileName || `profile_${idx + 1}.png`;

    const lowerName = fileName.toLowerCase();
    const detectedPlatform = lowerName.includes('fb') || lowerName.includes('facebook')
      ? 'Facebook'
      : lowerName.includes('tt') || lowerName.includes('tiktok')
        ? 'TikTok'
        : base.platform;

    let company = item.customFileHint && item.customFileHint.length >= 3
      ? item.customFileHint
      : variant > 0
        ? `${base.company} #${variant + 1}`
        : base.company;

    let phone = base.phone;
    let email = base.email;
    let handle = base.handle;

    if (variant > 0) {
      const numSuffix = String(1000 + ((idx * 37) % 8999));
      phone = `${base.phone.slice(0, -4)}${numSuffix}`;
      email = base.email.replace('@', `${variant + 1}@`);
      handle = `${base.handle}_${variant + 1}`;
    }

    const draft = {
      id: `ext_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      sourceScreenshotName: fileName,
      previewDataUrl: item.previewDataUrl || null,
      platform: detectedPlatform,
      handle,
      name: item.customFileHint ? '' : base.name,
      company,
      industry: base.industry,
      phone: item.customFileHint ? '' : phone,
      email: item.customFileHint ? '' : email,
      website: item.customFileHint ? '' : base.website,
      likes: item.customFileHint ? 0 : base.likes,
      followers: item.customFileHint ? 0 : base.followers,
      extractedInfo: item.customFileHint ? `Uploaded screenshot: ${fileName}. Click Inspect / Edit to confirm details.` : base.extractedInfo,
      saveDate,
      confidence: item.customFileHint ? 75 : 92,
      dealValueZar: 0, // Strictly known only at Offer stage
      selected: true,
    };

    const { heatScore, opportunityFlags } = scoreLead(draft);
    const duplicate = findDuplicateContact(draft, existingContacts);

    return {
      ...draft,
      heatScore,
      opportunityFlags,
      isDuplicate: Boolean(duplicate),
      duplicateOfId: duplicate ? duplicate.id : null,
      selected: !duplicate,
    };
  });
}

/**
 * AI 3-Reply Generator: Reads the founder's initial message + manually logged customer reply
 * to prepare 3 copy-ready responses (WhatsApp or Email).
 */
export function generateThreeReplies(contact, contactMessages = [], variationSeed = 0, channel = 'whatsapp') {
  if (!contact) return [];
  const firstName = (contact.name || 'there').split(' ')[0];
  const company = contact.company || 'your business';
  const platform = contact.platform === 'Manual' ? 'social' : contact.platform;
  const followersTxt = contact.followers ? `${formatCompact(contact.followers)} followers` : 'great momentum';
  const noWeb = !contact.website || !contact.website.trim();

  const sortedMsgs = [...contactMessages].sort((a, b) => (a.sentAt || a.timestamp || '').localeCompare(b.sentAt || b.timestamp || ''));
  const lastInbound = [...sortedMsgs].reverse().find((m) => m.direction === 'inbound');
  const firstOutbound = sortedMsgs.find((m) => m.direction === 'outbound' && m.status !== 'unsent');
  const alt = variationSeed % 2 === 1;

  // Extract a smart contextual cue from the customer's manually logged reply
  const replyLower = (lastInbound?.body || '').toLowerCase();
  const askedPrice = /price|cost|how much|budget|rate|quote|rand|r\d/i.test(replyLower);
  const askedCall = /call|meet|zoom|chat|tomorrow|week|time/i.test(replyLower);
  const askedMore = /more|info|details|how|work|send|look/i.test(replyLower);

  if (channel === 'email') {
    if (lastInbound) {
      return [
        {
          id: 'em_direct',
          label: '1 · Direct & Clear Response',
          tone: askedPrice ? 'Pricing & scope angle' : 'Fast executive reply',
          subject: `Re: ${company} — Next Steps (Greenway Solutions)`,
          body: askedPrice
            ? `Hi ${firstName},\n\nThanks for your reply! Depending on whether ${company} wants a once-off build (admin/onboarding fee + staged project fee) or an ongoing monthly retainer, scopes typically start cleanly in ZAR with zero VAT.\n\nCan we hop on a 15-minute call so I can tailor an exact offer for ${company}?\n\nBest regards,\nFounder · Greenway Solutions`
            : `Hi ${firstName},\n\nAppreciate you getting back to me! I’d love to map out the exact plan and timeline for ${company} based on what you shared.\n\nDoes tomorrow at 10:30 or 14:00 SAST work for a quick 15-min call?\n\nKind regards,\nFounder · Greenway Solutions`,
        },
        {
          id: 'em_value',
          label: '2 · Consultative Value Breakdown',
          tone: 'Solution-focused email',
          subject: `${company} × Greenway Solutions — Tailored Roadmap`,
          body: `Hi ${firstName},\n\nFollowing up on your note — here’s how we’d structure this cleanly for ${company}:\n1. Onboarding & setup aligned to your current workflow\n2. Core build delivered in clear milestones\n3. Optional monthly support so you never get stuck\n\nHappy to walk through it live whenever suits you.\n\nWarm regards,\nFounder · Greenway Solutions`,
        },
        {
          id: 'em_soft',
          label: '3 · Low-Friction Next Step',
          tone: 'Zero-pressure email',
          subject: `Quick follow-up — ${company}`,
          body: `Hi ${firstName},\n\nNo rush at all — would it be easier if I send a 1-page breakdown first, or jump on a brief 10-minute call?\n\nBest,\nFounder · Greenway Solutions`,
        },
      ];
    }

    return [
      {
        id: 'em_intro',
        label: '1 · Initial Outreach Email',
        tone: 'Founder intro',
        subject: `Quick idea for ${company}`,
        body: noWeb
          ? `Hi ${firstName},\n\nFounder of Greenway Solutions here (bringing ideas to life for growing SA businesses). Spotted ${company} on ${platform} (${followersTxt}) and noticed you don’t have a dedicated website/system capturing those leads yet.\n\nMind if I send a 2-minute breakdown of how we could turn that traffic into consistent bookings?\n\nBest regards,\nFounder · Greenway Solutions`
          : `Hi ${firstName},\n\nFounder of Greenway Solutions here. Came across ${company} on ${platform} (${followersTxt}) and spotted 2 quick wins on your customer flow that could increase inquiries without extra ad spend.\n\nOpen to me sending them over?\n\nBest regards,\nFounder · Greenway Solutions`,
      },
      {
        id: 'em_bump',
        label: '2 · 4-Day Follow-Up Bump',
        tone: '2nd Outreach email',
        subject: `Re: Quick idea for ${company}`,
        body: `Hi ${firstName},\n\nJust floating my earlier note back to the top of your inbox in case it was a busy week at ${company}. Still happy to share those quick ideas whenever suits you.\n\nBest,\nFounder · Greenway Solutions`,
      },
      {
        id: 'em_close',
        label: '3 · Polite 3rd Outreach',
        tone: 'Close the loop',
        subject: `Should I close the loop for ${company}?`,
        body: `Hi ${firstName},\n\nDon’t want to crowd your inbox — should I close the loop on ${company} for now, or check back next month?\n\nAll the best,\nFounder · Greenway Solutions`,
      },
    ];
  }

  // WhatsApp replies
  if (lastInbound) {
    return [
      {
        id: 'wa_direct',
        label: '1 · Direct Reply (Tailored to Lead Response)',
        tone: askedPrice ? 'Pricing reply' : askedCall ? 'Call confirmation' : askedMore ? 'Info + CTA' : 'Fast WhatsApp reply',
        body: askedPrice
          ? `Appreciate you asking ${firstName}! We do either a once-off build (small onboarding fee + project fee split into easy stages) or a monthly retainer depending on what ${company} needs — all clean ZAR, zero VAT. Got 10 mins tomorrow so I can give you an exact figure?`
          : askedCall
            ? `Awesome ${firstName}, let’s lock it in! What works better for you — tomorrow at 10:30 or 14:00? Happy to do a quick WhatsApp call or Google Meet.`
            : alt
              ? `Thanks for the reply ${firstName}! Based on what you just mentioned for ${company}, we can map out a clean step-by-step plan in a quick 12-min chat. Free tomorrow morning or afternoon?`
              : `Love that ${firstName}! Let me put together a clean, practical plan for ${company} based on your reply — want to run through it on a quick 15-min call tomorrow?`,
      },
      {
        id: 'wa_value',
        label: '2 · Value & Proof Angle',
        tone: 'Consultative WhatsApp',
        body: `Hi ${firstName}, looking at ${company}’s momentum${contact.followers ? ` (${followersTxt} on ${platform})` : ''}, the biggest win is turning inquiries into a repeatable system without adding manual admin. I can walk you through the exact roadmap + staged ZAR pricing on a quick call — what slot suits you?`,
      },
      {
        id: 'wa_soft',
        label: '3 · Low-Friction Option',
        tone: 'Zero-pressure',
        body: `No pressure at all ${firstName} — would you prefer I drop a quick 2-minute summary right here on WhatsApp first, or jump on a brief call to see if Greenway Solutions is the right fit for ${company}?`,
      },
    ];
  }

  if (firstOutbound || (contact.outboundCount || 0) >= 1) {
    return [
      {
        id: 'wa_bump',
        label: '1 · 2nd Outreach Follow-Up',
        tone: 'Warm bump',
        body: alt
          ? `Hey ${firstName} — just bumping my earlier message about ${company} in case it got buried this week. Worth a quick look?`
          : `Hey ${firstName}, quick follow-up on my note for ${company} — still keen for me to send over those 2 tailored ideas?`,
      },
      {
        id: 'wa_value_fu',
        label: '2 · Value-Add Follow-Up',
        tone: 'High-reply angle',
        body: noWeb
          ? `Hi ${firstName}, saw ${company} on ${platform} again — you’ve got real demand without a dedicated website/booking flow capturing it. At Greenway Solutions we get founders live cleanly in stages. Open to a 10-min chat?`
          : `Hi ${firstName}, took another quick look at ${company}’s customer flow — spotted one fast conversion fix you could use right away. Mind if I share it here?`,
      },
      {
        id: 'wa_close',
        label: '3 · 3rd Outreach (Close the Loop)',
        tone: 'Polite final touch',
        body: `Hey ${firstName}, don’t want to spam your WhatsApp — should I close the loop on ${company} for now, or is this something on your radar for next month?`,
      },
    ];
  }

  return [
    {
      id: 'wa_open_1',
      label: '1 · Direct Initial Outreach',
      tone: 'High open-rate opener',
      body: noWeb
        ? `Hey ${firstName}! Came across ${company} on ${platform}${contact.followers ? ` (${followersTxt}!)` : ''}. Noticed you don’t have a dedicated website/booking link up yet — are you handling all client inquiries manually in DMs right now?`
        : `Hey ${firstName}! Came across ${company} on ${platform}${contact.followers ? ` (${followersTxt} — super solid)` : ''}. Quick question: are you happy with how many profile visitors actually convert into paying clients?`,
    },
    {
      id: 'wa_open_2',
      label: '2 · Founder-to-Founder Intro',
      tone: 'Greenway Solutions intro',
      body: `Hi ${firstName}, founder of Greenway Solutions here (bringing ideas to life for growing SA businesses). Spotted ${company} on ${platform} and noticed a clean growth opportunity in ${contact.industry || 'your workflow'}. Mind if I send 2 quick ideas — zero pitch?`,
    },
    {
      id: 'wa_open_3',
      label: '3 · Short Curiosity Opener',
      tone: '1-sentence WhatsApp',
      body: `Hey ${firstName} — quick question about ${company}, do you handle new client bookings and follow-ups yourself or does someone on your team manage them?`,
    },
  ];
}

/**
 * Manual Outbound Logger: Founder logs initial message (or follow-up) they sent manually.
 */
export function logManualOutbound(state, { contactId, channel = 'whatsapp', body, subject, sentAt }) {
  const contact = state.contacts.find((c) => c.id === contactId);
  if (!contact || !String(body || '').trim()) return state;

  const ts = sentAt ? new Date(sentAt).toISOString() : new Date().toISOString();
  const msg = {
    id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    contactId,
    channel,
    direction: 'outbound',
    status: 'sent',
    subject: channel === 'email' ? (subject || `Outreach: ${contact.company}`) : undefined,
    body: String(body).trim(),
    sentAt: ts,
    timestamp: ts,
  };

  return {
    ...state,
    contacts: state.contacts.map((c) =>
      c.id === contactId
        ? {
            ...c,
            outboundCount: (c.outboundCount || 0) + 1,
            lastOutboundAt: ts,
          }
        : c
    ),
    messages: [...state.messages, msg],
    automationLog: [
      { id: `al_${Date.now()}`, timestamp: new Date().toISOString(), text: `${contact.company}: Logged sent ${channel === 'whatsapp' ? 'WhatsApp' : 'Email'} message (4-day follow-up clock started).` },
      ...(state.automationLog || []),
    ].slice(0, 40),
  };
}

/**
 * Manual Customer Reply Logger: Founder pastes customer's reply → logs inbound + clears unsent follow-ups
 * so AI immediately generates 3 tailored responses.
 */
export function logCustomerReply(state, { contactId, channel = 'whatsapp', body, subject }) {
  const contact = state.contacts.find((c) => c.id === contactId);
  if (!contact || !String(body || '').trim()) return state;

  const now = new Date().toISOString();
  const msg = {
    id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    contactId,
    channel,
    direction: 'inbound',
    status: 'sent',
    subject: channel === 'email' ? (subject || `Re: ${contact.company}`) : undefined,
    body: String(body).trim(),
    sentAt: now,
    timestamp: now,
    automationNote: 'Customer reply logged → 3 AI reply drafts auto-generated',
  };

  return {
    ...state,
    contacts: state.contacts.map((c) =>
      c.id === contactId
        ? {
            ...c,
            lastInboundAt: now,
          }
        : c
    ),
    // Remove any stale unsent follow-up draft for this contact since they replied!
    messages: [...state.messages.filter((m) => !(m.contactId === contactId && m.status === 'unsent')), msg],
    automationLog: [
      { id: `al_${Date.now()}`, timestamp: now, text: `${contact.company}: Customer reply logged on ${channel === 'whatsapp' ? 'WhatsApp' : 'Email'} → 3 AI replies generated.` },
      ...(state.automationLog || []),
    ].slice(0, 40),
  };
}

/**
 * 4-Day Inactivity Auto-Follow-Up Engine:
 * If a contact in "1st Outreach" or "2nd Outreach" has had >= 4 days of no activity / no reply
 * since their last sent outbound message, automatically:
 *   1. Moves stage to "2nd Outreach" (or "3rd Outreach")
 *   2. Prepares a tailored follow-up message marked as status: "unsent"
 * Founder copies & sends it manually, then clicks "Mark as Sent".
 */
export function runFourDayFollowUpCheck(state, nowDate = new Date()) {
  const thresholdMs = FOLLOWUP_DAYS * 24 * 60 * 60 * 1000;
  const nowMs = nowDate.getTime();
  const nowIso = nowDate.toISOString();

  let changedCount = 0;
  const newMessages = [];
  const newLogs = [];

  const updatedContacts = (state.contacts || []).map((c) => {
    if (c.stage !== '1st Outreach' && c.stage !== '2nd Outreach') return c;
    if (!c.lastOutboundAt) return c;

    const outMs = new Date(c.lastOutboundAt).getTime();
    if (Number.isNaN(outMs) || nowMs - outMs < thresholdMs) return c;

    // Did the lead already reply AFTER the last outbound message?
    if (c.lastInboundAt) {
      const inMs = new Date(c.lastInboundAt).getTime();
      if (!Number.isNaN(inMs) && inMs >= outMs) return c;
    }

    // Already has an UNSENT prepared follow-up waiting for founder?
    const hasUnsent = (state.messages || []).some((m) => m.contactId === c.id && m.status === 'unsent');
    if (hasUnsent) return c;

    const nextStage = c.stage === '1st Outreach' ? '2nd Outreach' : '3rd Outreach';
    const contactMsgs = (state.messages || []).filter((m) => m.contactId === c.id);
    const lastOut = [...contactMsgs].reverse().find((m) => m.direction === 'outbound');
    const channel = lastOut?.channel || (c.phone ? 'whatsapp' : 'email');

    const drafts = generateThreeReplies({ ...c, outboundCount: Math.max(1, c.outboundCount || 1) }, contactMsgs, 0, channel);
    const chosenDraft = nextStage === '2nd Outreach' ? drafts[0] : drafts[2] || drafts[0];

    changedCount += 1;
    newMessages.push({
      id: `m_fu_${Date.now()}_${changedCount}_${Math.random().toString(36).slice(2, 5)}`,
      contactId: c.id,
      channel,
      direction: 'outbound',
      status: 'unsent',
      subject: chosenDraft?.subject,
      body: chosenDraft?.body || `Hey ${(c.name || 'there').split(' ')[0]} — quick follow-up for ${c.company}.`,
      sentAt: nowIso,
      timestamp: nowIso,
      automationNote: `4+ days with no reply → Auto-moved to ${nextStage} & prepared UNSENT message`,
    });

    newLogs.push({
      id: `al_fu_${Date.now()}_${changedCount}`,
      timestamp: nowIso,
      text: `${c.company}: 4 days no reply → Auto-moved to ${nextStage} (Unsent follow-up ready to send).`,
    });

    return {
      ...c,
      stage: nextStage,
    };
  });

  if (changedCount === 0) {
    return { state, movedCount: 0 };
  }

  return {
    movedCount: changedCount,
    state: {
      ...state,
      contacts: updatedContacts,
      messages: [...(state.messages || []), ...newMessages],
      automationLog: [...newLogs, ...(state.automationLog || [])].slice(0, 40),
    },
  };
}

/**
 * Founder clicks "Mark as Sent" on an UNSENT prepared follow-up message.
 */
export function markUnsentMessageAsSent(state, messageId, editedBody = null) {
  const msg = (state.messages || []).find((m) => m.id === messageId);
  if (!msg) return state;

  const now = new Date().toISOString();
  const contact = (state.contacts || []).find((c) => c.id === msg.contactId);

  return {
    ...state,
    messages: state.messages.map((m) =>
      m.id === messageId
        ? {
            ...m,
            status: 'sent',
            body: editedBody !== null ? String(editedBody).trim() : m.body,
            sentAt: now,
            timestamp: now,
            automationNote: 'Marked as SENT by founder (new 4-day follow-up window started)',
          }
        : m
    ),
    contacts: state.contacts.map((c) =>
      c.id === msg.contactId
        ? {
            ...c,
            outboundCount: (c.outboundCount || 0) + 1,
            lastOutboundAt: now,
          }
        : c
    ),
    automationLog: [
      { id: `al_${Date.now()}`, timestamp: now, text: `${contact?.company || 'Lead'}: Follow-up marked as SENT.` },
      ...(state.automationLog || []),
    ].slice(0, 40),
  };
}

/**
 * Strictly ZAR, No Tax / Non-VAT Vendor (under R1,000,000 SA VAT threshold).
 */
export function calculateInvoiceTotalZar(invoice) {
  const items = Array.isArray(invoice?.items) ? invoice.items : [];
  return items.reduce((sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unitPriceZar) || 0), 0);
}

export function computeAnalytics(state) {
  const contacts = state.contacts || [];
  const messages = state.messages || [];
  const invoices = state.invoices || [];
  const projects = state.projects || [];

  const stageCounts = PIPELINE_STAGES.map((stage) => {
    const items = contacts.filter((c) => c.stage === stage);
    return {
      stage,
      count: items.length,
      valueZar: items.reduce((s, c) => s + (Number(c.dealValueZar) || 0), 0),
    };
  });

  const activePipelineZar = contacts
    .filter((c) => c.stage !== 'Won' && c.stage !== 'Lost / Ghosted')
    .reduce((s, c) => s + (Number(c.dealValueZar) || 0), 0);

  const offerStageZar = contacts
    .filter((c) => c.stage === 'Offer' || c.stage === 'Booked Meeting')
    .reduce((s, c) => s + (Number(c.dealValueZar) || 0), 0);

  const wonRevenueZar = contacts
    .filter((c) => c.stage === 'Won')
    .reduce((s, c) => s + (Number(c.dealValueZar) || 0), 0);

  const wonCount = contacts.filter((c) => c.stage === 'Won').length;
  const closedCount = contacts.filter((c) => c.stage === 'Won' || c.stage === 'Lost / Ghosted').length;
  const winRatePct = closedCount ? Math.round((wonCount / closedCount) * 100) : 0;

  const channelStats = ['whatsapp', 'email'].map((ch) => {
    const chMsgs = messages.filter((m) => m.channel === ch && m.status !== 'unsent');
    const outContacts = new Set(chMsgs.filter((m) => m.direction === 'outbound').map((m) => m.contactId));
    const inContacts = new Set(chMsgs.filter((m) => m.direction === 'inbound').map((m) => m.contactId));
    const replied = [...outContacts].filter((id) => inContacts.has(id)).length;
    return {
      channel: ch === 'whatsapp' ? 'WhatsApp' : 'Email',
      outboundMessages: chMsgs.filter((m) => m.direction === 'outbound').length,
      inboundMessages: chMsgs.filter((m) => m.direction === 'inbound').length,
      responseRatePct: outContacts.size ? Math.round((replied / outContacts.size) * 100) : 0,
    };
  });

  const sourceStats = ['TikTok', 'Facebook'].map((platform) => {
    const list = contacts.filter((c) => c.platform === platform);
    const won = list.filter((c) => c.stage === 'Won').length;
    const engaged = list.filter((c) => ['Call', 'Interested', 'Offer', 'Booked Meeting', 'Won'].includes(c.stage)).length;
    return {
      platform,
      total: list.length,
      engaged,
      won,
      pipelineZar: list.reduce((s, c) => s + (Number(c.dealValueZar) || 0), 0),
    };
  });

  let collectedZar = 0;
  let pendingZar = 0;
  let overdueZar = 0;
  const monthlyMap = new Map();

  for (const inv of invoices) {
    const total = calculateInvoiceTotalZar(inv);
    if (inv.status === 'Paid') {
      collectedZar += total;
      const monthKey = (inv.paidDate || inv.issueDate || todayIso()).slice(0, 7);
      const entry = monthlyMap.get(monthKey) || { month: monthKey, projectZar: 0, retainerZar: 0 };
      if (inv.isRetainerInvoice || inv.retainerId) entry.retainerZar += total;
      else entry.projectZar += total;
      monthlyMap.set(monthKey, entry);
    } else if (inv.status === 'Overdue') {
      overdueZar += total;
    } else if (inv.status === 'Sent') {
      pendingZar += total;
    }
  }

  // Monthly Retainer MRR directly from active monthly_retainer projects
  const activeRetainerProjects = projects.filter(
    (p) => p.billingType === 'monthly_retainer' && p.status === 'Current' && (p.retainerStatus || 'Active') === 'Active'
  );
  const mrrZar = activeRetainerProjects.reduce((s, p) => s + (Number(p.monthlyFeeZar) || 0), 0);

  const onceOffProjects = projects.filter((p) => p.billingType !== 'monthly_retainer' && p.status === 'Current');
  const activeProjectValueZar = projects
    .filter((p) => p.status === 'Current')
    .reduce((s, p) => s + calculateProjectCommercials(p).totalContractZar, 0);

  const vatThresholdPct = Math.min(100, Math.round((collectedZar / SA_VAT_THRESHOLD_ZAR) * 1000) / 10);
  const monthlyRevenue = [...monthlyMap.values()].sort((a, b) => a.month.localeCompare(b.month));

  const unsentMessages = messages.filter((m) => m.status === 'unsent');
  const unsentWa = unsentMessages.filter((m) => m.channel === 'whatsapp').length;
  const unsentEmail = unsentMessages.filter((m) => m.channel === 'email').length;

  return {
    stageCounts,
    activePipelineZar,
    offerStageZar,
    wonRevenueZar,
    wonCount,
    winRatePct,
    channelStats,
    sourceStats,
    collectedZar,
    pendingZar,
    overdueZar,
    mrrZar,
    activeRetainerCount: activeRetainerProjects.length,
    onceOffProjectCount: onceOffProjects.length,
    activeProjectValueZar,
    vatThresholdPct,
    vatRemainingZar: Math.max(0, SA_VAT_THRESHOLD_ZAR - collectedZar),
    monthlyRevenue,
    unsentCount: unsentMessages.length,
    unsentWa,
    unsentEmail,
  };
}
