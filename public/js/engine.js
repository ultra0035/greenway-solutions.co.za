// Pure, testable Greenway Solutions BOS business logic:
// 1. Lead Sorter Agent (100-screenshot batch extraction, dedup & lead heat scoring)
// 2. 3-Reply AI Copilot (copy-ready manual phone templates)
// 3. Read-Only Listener Automation Engine
// 4. ZAR Non-VAT Invoice Calculator & Analytics Engine

import { PIPELINE_STAGES, SA_VAT_THRESHOLD_ZAR, formatCompact, todayIso } from './data.js';

const SAMPLE_PROFILES = [
  { name: 'Bongani Zwane', company: 'Soweto Craft Burgers', industry: 'Food & Hospitality', phone: '+27 78 441 9082', email: 'bongani@sowetocraft.co.za', website: '', platform: 'TikTok', handle: '@sowetocraftburgers', likes: 215000, followers: 31400, extractedInfo: 'Viral smash burger spot in Vilakazi St. 120+ comments asking for delivery links — zero online ordering.' },
  { name: 'Chantel Meyer', company: 'Velvet Lash & Brow CPT', industry: 'Beauty & Aesthetics', phone: '+27 82 613 5510', email: 'bookings@velvetlashcpt.co.za', website: 'https://velvetlashcpt.co.za', platform: 'TikTok', handle: '@velvetlash_cpt', likes: 89400, followers: 18200, extractedInfo: 'Sea Point studio fully booked weekends. Uses outdated linktree; needs direct WhatsApp consultation booking.' },
  { name: 'Pieter van Zyl', company: 'Boland Borehole & Irrigation', industry: 'Agriculture & Water', phone: '+27 83 550 1188', email: 'pieter@bolandwater.co.za', website: '', platform: 'Facebook', handle: 'BolandBoreholeZA', likes: 5400, followers: 6900, extractedInfo: 'Paarl & Wellington borehole drilling + pump installs. High-ticket residential/farm jobs, Facebook-only presence.' },
  { name: 'Amina Patel', company: 'Zari Modest Boutique', industry: 'E-Commerce Fashion', phone: '+27 71 902 4431', email: 'orders@zarimodest.co.za', website: '', platform: 'TikTok', handle: '@zarimodest_za', likes: 342000, followers: 49100, extractedInfo: 'Fordsburg boutique shipping nationwide via Aramex. All sales handled manually via WhatsApp screenshots.' },
  { name: 'Tshepo Molefe', company: 'Midrand Custom Kitchens', industry: 'Home Renovation', phone: '+27 76 808 2219', email: 'quotes@midrandkitchens.co.za', website: 'https://midrandkitchens.co.za', platform: 'Facebook', handle: 'MidrandCustomKitchens', likes: 11200, followers: 14700, extractedInfo: 'Strong before/after posts generating 30+ Facebook comments/week. Slow quote response time.' },
  { name: 'Jodie Naidoo', company: 'Umhlanga Pilates Collective', industry: 'Fitness & Wellness', phone: '+27 84 229 7701', email: 'hello@umhlangapilates.co.za', website: 'https://umhlangapilates.co.za', platform: 'TikTok', handle: '@umhlangapilates', likes: 51800, followers: 9800, extractedInfo: 'Reformer pilates studio launching second branch in Ballito. Actively promoting intro packs.' },
  { name: 'Hennie Erasmus', company: 'Pretoria 4x4 Outfitters', industry: 'Automotive & Outdoor', phone: '+27 82 390 6621', email: 'sales@pta4x4.co.za', website: 'https://pta4x4.co.za', platform: 'Facebook', handle: 'Pretoria4x4Outfitters', likes: 22400, followers: 27600, extractedInfo: 'Canopies, dual-battery & overland rigs. High average order value (R35k+); basic brochure site.' },
  { name: 'Sindiwe Mthembu', company: 'KZN Luxe Events & Decor', industry: 'Events & Weddings', phone: '+27 73 614 8830', email: 'sindiwe@kznluxeevents.co.za', website: '', platform: 'TikTok', handle: '@kznluxeevents', likes: 168000, followers: 22900, extractedInfo: 'Luxury wedding decor across Durban & Midlands. Huge TikTok reach, no portfolio website or inquiry qualifier.' },
  { name: 'Darren Abrahams', company: 'Southern Suburbs Plumbing Pro', industry: 'Home Services', phone: '+27 79 112 3409', email: 'darren@ssplumbingpro.co.za', website: '', platform: 'Facebook', handle: 'SouthernSuburbsPlumbing', likes: 3100, followers: 4200, extractedInfo: '24/7 emergency plumber & geyser replacement in Claremont/Constantia. Relies on Facebook community groups.' },
  { name: 'Nomsa Dube', company: 'GlowRoot Natural Haircare', industry: 'Skincare & Haircare', phone: '+27 72 480 9912', email: 'nomsa@glowroot.co.za', website: 'https://glowroot.co.za', platform: 'TikTok', handle: '@glowroot_za', likes: 279000, followers: 41300, extractedInfo: 'Fast-growing local natural haircare brand. Strong UGC videos; checkout abandonment on mobile.' },
  { name: 'Gareth Wilson', company: 'Garden Route Glamping Pods', industry: 'Hospitality & Travel', phone: '+27 82 910 4478', email: 'stay@grglamping.co.za', website: 'https://grglamping.co.za', platform: 'Facebook', handle: 'GardenRouteGlamping', likes: 18900, followers: 21500, extractedInfo: '6 luxury eco-pods near Knysna. High OTA commissions — wants direct WhatsApp & web bookings.' },
  { name: 'Mpho Ramaphosa', company: 'Sandton Executive Chauffeurs', industry: 'Transport & VIP', phone: '+27 83 704 1289', email: 'dispatch@sandtonchauffeurs.co.za', website: '', platform: 'Facebook', handle: 'SandtonExecChauffeurs', likes: 4600, followers: 5800, extractedInfo: 'Airport transfers & corporate fleet in Sandton/Rosebank. Booking via phone calls only.' },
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
    flags.push('Direct WhatsApp Ready');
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
 * Extract structured lead records from uploaded screenshot metadata or simulated batch count.
 * Supports up to 100+ screenshots smoothly in Phase 1 while preserving real file names & preview URLs.
 */
export function extractLeadsFromBatch(inputs, existingContacts = [], startOffset = 0) {
  const saveDate = todayIso();
  return inputs.map((item, localIdx) => {
    const idx = startOffset + localIdx;
    const base = SAMPLE_PROFILES[idx % SAMPLE_PROFILES.length];
    const variant = Math.floor(idx / SAMPLE_PROFILES.length);
    const fileName = item.fileName || `${base.platform.toLowerCase()}_${base.handle.replace('@', '')}_${idx + 1}.png`;

    // Infer platform from filename if user uploaded real screenshots
    const lowerName = fileName.toLowerCase();
    const detectedPlatform = lowerName.includes('fb') || lowerName.includes('facebook')
      ? 'Facebook'
      : lowerName.includes('tt') || lowerName.includes('tiktok')
        ? 'TikTok'
        : base.platform;

    // If user uploaded a custom named file (not a generic screenshot_1), derive a readable company hint
    let company = base.company;
    let name = base.name;
    let email = base.email;
    let phone = base.phone;
    let handle = base.handle;

    if (variant > 0) {
      const cities = ['Cape Town', 'Joburg', 'Pretoria', 'Durban', 'Gqeberha', 'Stellenbosch', 'Sandton', 'Ballito', 'Centurion'];
      const suffix = cities[(variant - 1) % cities.length];
      company = `${base.company} — ${suffix}`;
      const numSuffix = String(1000 + ((idx * 37) % 8999));
      phone = `${base.phone.slice(0, -4)}${numSuffix}`;
      email = base.email.replace('@', `${variant + 1}@`);
      handle = `${base.handle}_${variant + 1}`;
    } else if (item.customFileHint && item.customFileHint.length >= 4) {
      company = item.customFileHint;
    }

    const followers = Math.round(base.followers * (1 + ((idx % 5) * 0.08)));
    const likes = Math.round(base.likes * (1 + ((idx % 7) * 0.06)));

    const draft = {
      id: `ext_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      sourceScreenshotName: fileName,
      previewDataUrl: item.previewDataUrl || null,
      platform: detectedPlatform,
      handle,
      name,
      company,
      industry: base.industry,
      phone,
      email,
      website: base.website,
      likes,
      followers,
      extractedInfo: base.extractedInfo,
      saveDate,
      confidence: 88 + (idx % 11),
      dealValueZar: 0, // Deal value is only set once the lead reaches Offer stage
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
 * 3-Reply AI Copilot: Prepares 3 copy-ready manual outreach/reply templates tailored to the contact's
 * extracted TikTok/Facebook profile data, current pipeline stage, channel (WhatsApp vs Hostking Email),
 * and last inbound message on that channel.
 */
export function generateThreeReplies(contact, contactMessages = [], variationSeed = 0, channel = 'whatsapp') {
  if (!contact) return [];
  const firstName = (contact.name || 'there').split(' ')[0];
  const company = contact.company || 'your business';
  const platform = contact.platform === 'Manual' ? 'social' : contact.platform;
  const followersTxt = contact.followers ? `${formatCompact(contact.followers)} followers` : 'strong reach';
  const noWeb = !contact.website || !contact.website.trim();

  const chMsgs = contactMessages.filter((m) => !channel || m.channel === channel);
  const lastInbound = [...chMsgs].reverse().find((m) => m.direction === 'inbound');
  const alt = variationSeed % 2 === 1;

  if (channel === 'email') {
    if (lastInbound) {
      return [
        {
          id: 'em_direct',
          label: '1 · Direct Proposal Follow-Up',
          tone: 'Concise Hostking email',
          subject: `Re: ${company} — Timeline & Next Steps (Greenway Solutions)`,
          body: alt
            ? `Hi ${firstName},\n\nThanks for getting back to me! Most engagements for businesses like ${company} take 2–3 weeks with a clear fixed ZAR scope.\n\nWould tomorrow at 10:30 or 14:00 SAST work for a 15-minute Google Meet to walk through it?\n\nBest regards,\nFounder · Greenway Solutions\nBringing ideas to life`
            : `Hi ${firstName},\n\nGreat hearing from you. I’d love to walk you through the exact scope, timeline, and ZAR options for ${company} so you have full clarity.\n\nLet me know a 15-minute slot that suits you this week and I’ll send a calendar invite.\n\nWarm regards,\nFounder · Greenway Solutions`,
        },
        {
          id: 'em_value',
          label: '2 · Detailed Scope Breakdown',
          tone: 'Executive email',
          subject: `${company} × Greenway Solutions — 3-Step Growth Breakdown`,
          body: `Hi ${firstName},\n\nFollowing up on your email — looking at ${company}’s ${followersTxt} on ${platform}, here are the 3 immediate wins we’d prioritize:\n1. Capture profile traffic directly into a clean conversion flow\n2. Automate inquiry routing & follow-ups\n3. Give your team live performance visibility\n\nHappy to jump on a quick call whenever you and your partner are ready.\n\nKind regards,\nFounder · Greenway Solutions`,
        },
        {
          id: 'em_soft',
          label: '3 · Low-Friction Check-In',
          tone: 'Zero-pressure email',
          subject: `Quick check-in — ${company}`,
          body: `Hi ${firstName},\n\nNo rush at all on your side — just checking if you had any questions on the breakdown I sent for ${company}, or if you’d like me to adjust any part of the scope.\n\nBest,\nFounder · Greenway Solutions`,
        },
      ];
    }

    return [
      {
        id: 'em_intro',
        label: '1 · Founder Intro Email',
        tone: 'Hostking cold outreach',
        subject: `Quick idea for ${company} (${platform} growth)`,
        body: noWeb
          ? `Hi ${firstName},\n\nI’m the founder of Greenway Solutions (we help growing South African businesses bring digital systems and ideas to life).\n\nI came across ${company} on ${platform} (${followersTxt} — impressive traction!) and noticed you don’t have a dedicated website/booking flow capturing that demand yet.\n\nMind if I send a short 2-minute breakdown of how we could turn those profile views into booked clients?\n\nBest regards,\nFounder · Greenway Solutions`
          : `Hi ${firstName},\n\nFounder of Greenway Solutions here. I came across ${company} on ${platform} (${followersTxt}) and reviewed your current site flow.\n\nSpotted two quick conversion improvements that could lift qualified inquiries without spending more on ads. Open to me sending them over?\n\nKind regards,\nFounder · Greenway Solutions`,
      },
      {
        id: 'em_followup',
        label: '2 · Value Follow-Up Email',
        tone: '2nd / 3rd email touch',
        subject: `Re: Quick idea for ${company}`,
        body: `Hi ${firstName},\n\nJust floating this back to the top of your inbox in case it was a busy week at ${company}. Happy to share the 1-page breakdown whenever suits you.\n\nBest,\nFounder · Greenway Solutions`,
      },
      {
        id: 'em_close',
        label: '3 · Polite Close-the-Loop',
        tone: 'Respectful final touch',
        subject: `Should I close the loop for ${company}?`,
        body: `Hi ${firstName},\n\nI don’t want to crowd your inbox — should I close the loop on ${company} for now, or is this something you’d like to revisit next month?\n\nAll the best,\nFounder · Greenway Solutions`,
      },
    ];
  }

  // WhatsApp Channel Replies
  if (lastInbound) {
    return [
      {
        id: 'rep_direct',
        label: '1 · Short & Direct',
        tone: 'Fast WhatsApp reply',
        body: alt
          ? `Awesome ${firstName} — quick answer: most builds take 2–3 weeks, and ongoing monthly support is optional. Want to jump on a 12-min call tomorrow to map it out for ${company}?`
          : `Appreciate the reply ${firstName}! Typical turnaround for ${company} is 2–3 weeks with a clear fixed ZAR scope (no surprises). Free for a quick 15-min call tomorrow at 10:30 or 14:00?`,
      },
      {
        id: 'rep_value',
        label: '2 · Value / Proof Hook',
        tone: 'Consultative WhatsApp',
        body: alt
          ? `Hey ${firstName}, put together a quick 3-step breakdown for ${company} covering the exact bottleneck we noticed on ${platform}. Happy to walk you through the numbers & timeline live — does Thursday morning work?`
          : `Hi ${firstName}, based on ${company}’s ${followersTxt} on ${platform}, the quickest win is turning profile visitors into qualified inquiries automatically. I can show you the exact roadmap + pricing tiers on a 15-min Google Meet — what slot suits you?`,
      },
      {
        id: 'rep_soft',
        label: '3 · Low-Friction Next Step',
        tone: 'Zero-pressure WhatsApp',
        body: alt
          ? `Totally hear you ${firstName} — no rush at all. I can drop a 2-minute voice note or 1-page summary here first so you can look over it in your own time. Which do you prefer?`
          : `No pressure at all ${firstName} — would it help if I send a 1-page scope with rough timelines for ${company} right here first, then we only hop on a call if it makes sense?`,
      },
    ];
  }

  if ((contact.outboundCount || 0) >= 1) {
    return [
      {
        id: 'rep_direct',
        label: '1 · Short Bump',
        tone: '2nd / 3rd WhatsApp touch',
        body: alt
          ? `Hey ${firstName} — just bumping this up in case it got buried during a busy week at ${company}. Worth a quick look?`
          : `Hey ${firstName}, quick follow-up on my note about ${company}’s ${platform} traffic — still keen for me to send that 60-sec breakdown?`,
      },
      {
        id: 'rep_value',
        label: '2 · Specific Observation',
        tone: 'High-reply angle',
        body: noWeb
          ? `Hi ${firstName}, checked ${company} on ${platform} again (${followersTxt}!) — you’re sitting on serious demand without a dedicated website/order hub capturing those leads. At Greenway Solutions we help founders bring that live in under 3 weeks. Open to a quick chat?`
          : `Hi ${firstName}, looked closely at ${company}’s ${platform} → website flow. One small friction fix could noticeably lift booked inquiries without spending an extra rand on ads. Mind if I share the 2 ideas?`,
      },
      {
        id: 'rep_soft',
        label: '3 · Polite Close-the-Loop',
        tone: 'Respectful 3rd touch',
        body: `Hi ${firstName}, don’t want to spam your WhatsApp — should I close the loop on ${company} for now, or is this something on your radar for next month?`,
      },
    ];
  }

  return [
    {
      id: 'rep_direct',
      label: '1 · Direct Opener',
      tone: 'High open-rate WhatsApp',
      body: noWeb
        ? `Hey ${firstName}! Came across ${company} on ${platform} — love the traction (${followersTxt}). Noticed you don’t have a dedicated website/booking link up yet; are you handling all client inquiries manually in DMs right now?`
        : `Hey ${firstName}! Came across ${company} on ${platform} (${followersTxt} — super solid). Quick question: are you happy with how many of those viewers actually convert into booked clients on your site?`,
    },
    {
      id: 'rep_value',
      label: '2 · Founder-to-Founder Value',
      tone: 'Greenway Solutions intro',
      body: `Hi ${firstName}, founder of Greenway Solutions here (bringing ideas to life for growing SA businesses). Spotted ${company} on ${platform} and noticed a quick opportunity around ${contact.industry || 'your customer journey'}. Mind if I send over 2 tailored ideas — zero pitch?`,
    },
    {
      id: 'rep_soft',
      label: '3 · Ultra-Short Curiosity',
      tone: '1-sentence opener',
      body: `Hey ${firstName} — quick question about ${company}’s ${platform} growth, do you handle new client bookings yourself or does someone on your team manage them?`,
    },
  ];
}

/**
 * Read-Only Listener Automation Engine:
 * Triggered ONLY when a contact has listeningEnabled === true (activated upon saving from Lead Sorter).
 * Never sends outbound messages — strictly listens to phone WhatsApp / Hostking Email events and
 * drives in-app pipeline progression.
 */
export function applyListenerEvent(state, { contactId, channel = 'whatsapp', direction = 'outbound', body, subject }) {
  const contact = state.contacts.find((c) => c.id === contactId);
  if (!contact) return { state, automationNote: null, ignored: true };
  if (!contact.listeningEnabled) {
    return { state, automationNote: 'Contact is not on Listener Watch (ignored).', ignored: true };
  }

  const now = new Date().toISOString();
  let nextStage = contact.stage;
  let nextOutboundCount = contact.outboundCount || 0;
  let nextUnreadWa = contact.unreadWhatsapp ?? (channel === 'whatsapp' ? contact.unreadCount || 0 : 0);
  let nextUnreadEmail = contact.unreadEmail ?? 0;
  let automationNote = '';

  const earlyOutreachStages = new Set(['1st Outreach', '2nd Outreach', '3rd Outreach']);

  if (direction === 'outbound') {
    nextOutboundCount += 1;
    if (nextOutboundCount === 1 && earlyOutreachStages.has(contact.stage)) {
      nextStage = '1st Outreach';
      automationNote = `Listener detected ${channel === 'whatsapp' ? 'WhatsApp' : 'Hostking Email'} Outbound #1 → Stage set to 1st Outreach`;
    } else if (nextOutboundCount === 2 && earlyOutreachStages.has(contact.stage)) {
      nextStage = '2nd Outreach';
      automationNote = `Listener detected Outbound #2 → Auto-advanced to 2nd Outreach`;
    } else if (nextOutboundCount >= 3 && earlyOutreachStages.has(contact.stage)) {
      nextStage = '3rd Outreach';
      automationNote = `Listener detected Outbound #3 → Auto-advanced to 3rd Outreach`;
    } else {
      automationNote = `Listener logged ${channel === 'whatsapp' ? 'WhatsApp' : 'Hostking Email'} outbound on timeline`;
    }
  } else {
    if (channel === 'email') nextUnreadEmail += 1;
    else nextUnreadWa += 1;
    automationNote = `Inbound ${channel === 'whatsapp' ? 'WhatsApp' : 'Hostking Email'} reply detected → 3 new replies prepared`;
  }

  const nextUnread = nextUnreadWa + nextUnreadEmail;

  const newMessage = {
    id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    contactId,
    channel,
    direction,
    subject: channel === 'email' ? (subject || `Re: ${contact.company}`) : undefined,
    body,
    timestamp: now,
    detectedByListener: true,
    automationNote,
  };

  const updatedContacts = state.contacts.map((c) =>
    c.id === contactId
      ? {
          ...c,
          stage: nextStage,
          outboundCount: nextOutboundCount,
          unreadCount: nextUnread,
          unreadWhatsapp: nextUnreadWa,
          unreadEmail: nextUnreadEmail,
          lastContactedAt: direction === 'outbound' ? now : c.lastContactedAt,
          lastReplyAt: direction === 'inbound' ? now : c.lastReplyAt,
        }
      : c
  );

  const logEntry = {
    id: `al_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    timestamp: now,
    text: `${contact.company}: ${automationNote}`,
  };

  return {
    ignored: false,
    automationNote,
    message: newMessage,
    state: {
      ...state,
      contacts: updatedContacts,
      messages: [...state.messages, newMessage],
      automationLog: [logEntry, ...(state.automationLog || [])].slice(0, 30),
    },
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
  const retainers = state.retainers || [];

  const stageCounts = PIPELINE_STAGES.map((stage) => {
    const items = contacts.filter((c) => c.stage === stage);
    return {
      stage,
      count: items.length,
      valueZar: items.reduce((s, c) => s + (Number(c.dealValueZar) || 0), 0),
    };
  });

  // Active priced pipeline: deals that have reached Offer or Booked Meeting (or explicitly priced open deals)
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

  // Channel response rate telemetry
  const channelStats = ['whatsapp', 'email'].map((ch) => {
    const chMsgs = messages.filter((m) => m.channel === ch);
    const outContacts = new Set(chMsgs.filter((m) => m.direction === 'outbound').map((m) => m.contactId));
    const inContacts = new Set(chMsgs.filter((m) => m.direction === 'inbound').map((m) => m.contactId));
    const replied = [...outContacts].filter((id) => inContacts.has(id)).length;
    return {
      channel: ch === 'whatsapp' ? 'WhatsApp Business' : 'Hostking Email',
      outboundMessages: chMsgs.filter((m) => m.direction === 'outbound').length,
      inboundMessages: chMsgs.filter((m) => m.direction === 'inbound').length,
      responseRatePct: outContacts.size ? Math.round((replied / outContacts.size) * 100) : 0,
    };
  });

  // Platform source breakdown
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

  // Income & Retainers (ZAR, No Tax)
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
      if (inv.retainerId) entry.retainerZar += total;
      else entry.projectZar += total;
      monthlyMap.set(monthKey, entry);
    } else if (inv.status === 'Overdue') {
      overdueZar += total;
    } else if (inv.status === 'Sent') {
      pendingZar += total;
    }
  }

  const mrrZar = retainers
    .filter((r) => r.status === 'Active')
    .reduce((s, r) => s + (Number(r.monthlyFeeZar) || 0), 0);

  const vatThresholdPct = Math.min(100, Math.round((collectedZar / SA_VAT_THRESHOLD_ZAR) * 1000) / 10);
  const monthlyRevenue = [...monthlyMap.values()].sort((a, b) => a.month.localeCompare(b.month));

  const whatsappUnread = contacts.reduce((s, c) => s + (c.unreadWhatsapp ?? c.unreadCount ?? 0), 0);
  const emailUnread = contacts.reduce((s, c) => s + (c.unreadEmail ?? 0), 0);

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
    vatThresholdPct,
    vatRemainingZar: Math.max(0, SA_VAT_THRESHOLD_ZAR - collectedZar),
    monthlyRevenue,
    whatsappUnread,
    emailUnread,
    unreadTotal: whatsappUnread + emailUnread,
    listeningCount: contacts.filter((c) => c.listeningEnabled).length,
  };
}
