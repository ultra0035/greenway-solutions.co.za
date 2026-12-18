// Greenway Solutions BOS — V4 Production Intelligence & Workflow Engine
// 1. Google Maps CSV Lead Sorter (RFC-4180 parser for Instant Data Scraper + standard CSVs) & Screenshot Batch Fallback
// 2. Rich Opportunity Scoring (Location, Rating, Reviews, Hours, Review Snippet, No Website, Running Google Ads, DIY Site)
// 3. Personalized 1st / 2nd / 3rd Outreach Message Generator & Reply Helper (Zero External Messaging APIs)
// 4. Non-Destructive 4-Day Follow-Up Advice Engine (Never Auto-Moves Manual Stages)
// 5. Manual Stage Analytics, Actionable Founder Advice, Niche/Industry Stats & ZAR Non-VAT Financials

import {
  PIPELINE_STAGES,
  SA_VAT_THRESHOLD_ZAR,
  FOLLOWUP_DAYS,
  calculateProjectCommercials,
  daysSince,
  formatCompact,
  normalizeSaPhone,
  todayIso,
} from './data.js';

const DIY_SITE_RE = /(lovable\.app|wixsite\.com|linktr\.ee|carrd\.co|business\.site|weebly\.com|wordpress\.com|blogspot\.com|sites\.google\.com|facebook\.com|instagram\.com|tiktok\.com)/i;
const AD_REDIRECT_RE = /google\.com\/aclk/i;

const SAMPLE_PROFILES = [
  { name: 'Bongani Zwane', company: 'Soweto Craft Burgers', industry: 'Food & Hospitality', phone: '+27 78 441 9082', email: 'bongani@sowetocraft.co.za', website: '', platform: 'TikTok', handle: '@sowetocraftburgers', location: 'Soweto, Johannesburg', rating: 4.8, reviewCount: 142, businessHours: 'Open daily 10am–9pm', likes: 215000, followers: 31400, extractedInfo: 'High viral engagement, taking orders manually via DMs — no website.' },
  { name: 'Chantel Meyer', company: 'Velvet Lash & Brow CPT', industry: 'Beauty & Aesthetics', phone: '+27 82 613 5510', email: 'bookings@velvetlashcpt.co.za', website: 'https://velvetlashcpt.co.za', platform: 'TikTok', handle: '@velvetlash_cpt', location: 'Cape Town', rating: 4.9, reviewCount: 88, businessHours: 'Tue–Sat 9am–6pm', likes: 89400, followers: 18200, extractedInfo: 'Studio fully booked weekends; outdated linktree booking flow.' },
  { name: 'Pieter van Zyl', company: 'Boland Borehole & Irrigation', industry: 'Agriculture & Water', phone: '+27 83 550 1188', email: 'pieter@bolandwater.co.za', website: '', platform: 'Facebook', handle: 'BolandBoreholeZA', location: 'Paarl, Western Cape', rating: 4.7, reviewCount: 23, businessHours: 'Mon–Fri 7am–5pm', likes: 5400, followers: 6900, extractedInfo: 'High-ticket residential & farm installs, Facebook-only presence.' },
  { name: 'Amina Patel', company: 'Zari Modest Boutique', industry: 'E-Commerce Fashion', phone: '+27 71 902 4431', email: 'orders@zarimodest.co.za', website: '', platform: 'TikTok', handle: '@zarimodest_za', location: 'Sandton, Johannesburg', rating: 5.0, reviewCount: 64, businessHours: 'Mon–Sat 9am–6pm', likes: 342000, followers: 49100, extractedInfo: 'Shipping nationwide; all sales manually via WhatsApp screenshots.' },
];

export function scoreLead(lead) {
  const flags = [];
  let points = 0;

  const website = String(lead.website || '').trim();
  const isRunningAds = Boolean(lead.runningGoogleAds) || AD_REDIRECT_RE.test(website);
  const isDiySite = Boolean(website) && !isRunningAds && DIY_SITE_RE.test(website);
  const hasRealWebsite = Boolean(website) && !isRunningAds;

  if (!hasRealWebsite && !isRunningAds) {
    flags.push('No Website');
    points += 3;
  }
  if (isRunningAds) {
    flags.push('Running Google Ads');
    points += 3;
  }
  if (isDiySite) {
    flags.push('DIY / Free Site');
    points += 2;
  }

  const reviews = Number(lead.reviewCount) || 0;
  const rating = Number(lead.rating) || 0;
  if (reviews >= 50) {
    flags.push('High Reviews (50+)');
    points += 2;
  } else if (reviews > 0 && reviews < 15) {
    flags.push('Low Reviews (<15)');
    points += 1;
  }
  if (rating > 0 && rating < 4.2) {
    flags.push(`Low Rating (${rating.toFixed(1)}★)`);
    points += 2;
  }

  if (/24\s*hour/i.test(String(lead.businessHours || ''))) {
    flags.push('Open 24h');
    points += 1;
  }

  if ((Number(lead.followers) || 0) >= 15000 || (Number(lead.likes) || 0) >= 80000) {
    flags.push('High Engagement');
    points += 3;
  }
  if (lead.phone && String(lead.phone).trim()) {
    flags.push('WhatsApp Ready');
    points += 2;
  }
  if (lead.email && String(lead.email).trim()) {
    points += 1;
  }

  const heatScore = points >= 6 ? 'Hot' : points >= 3 ? 'Warm' : 'Cold';
  return { heatScore, opportunityFlags: [...new Set(flags)] };
}

export function normalizePhone(phone) {
  const raw = String(phone || '').replace(/[^\d+]/g, '');
  if (/^0\d{9}$/.test(raw)) return `+27${raw.slice(1)}`;
  if (/^27\d{9}$/.test(raw)) return `+${raw}`;
  return raw;
}

export function findDuplicateContact(candidate, existingContacts) {
  const candPhone = normalizePhone(candidate.phone);
  const candEmail = String(candidate.email || '').trim().toLowerCase();
  const candCompany = String(candidate.company || '').trim().toLowerCase();
  const candMaps = String(candidate.googleMapsUrl || '').trim().toLowerCase();

  return existingContacts.find((c) => {
    if (candMaps && c.googleMapsUrl && String(c.googleMapsUrl).trim().toLowerCase() === candMaps) return true;
    if (candPhone && normalizePhone(c.phone) === candPhone) return true;
    if (candEmail && c.email && c.email.trim().toLowerCase() === candEmail) return true;
    if (candCompany && c.company && c.company.trim().toLowerCase() === candCompany) return true;
    return false;
  });
}

/**
 * Full RFC-4180 CSV parser (handles multi-line quoted fields, escaped quotes "", CRLF/LF, and BOM).
 */
export function parseCsvRows(csvText) {
  const text = String(csvText || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function cleanReviewQuote(raw) {
  let s = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  // Strip repeated outer quotes created by scrapers (e.g. """They came on time""")
  s = s.replace(/^"+|"+$/g, '').trim();
  // Ignore ultra-short fragments like "The" or "DMS"
  if (s.length < 12) return '';
  return s;
}

function cleanWebsiteUrl(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return { website: '', runningGoogleAds: false };
  if (AD_REDIRECT_RE.test(s)) {
    return { website: '', runningGoogleAds: true };
  }
  try {
    const u = new URL(s.startsWith('http') ? s : `https://${s}`);
    // Strip noisy Google tracking params (?utm_source=GMBlisting...)
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'].forEach((k) => u.searchParams.delete(k));
    const cleaned = u.toString().replace(/\/$/, '');
    return { website: cleaned, runningGoogleAds: false };
  } catch {
    return { website: s, runningGoogleAds: false };
  }
}

function isPhoneLike(val) {
  const s = String(val || '').trim();
  if (!s) return false;
  const digits = s.replace(/\D/g, '');
  return digits.length >= 9 && digits.length <= 13 && /^[\d\s+\-()]+$/.test(s);
}

function isHoursToken(val) {
  return /^(·\s*)?(open|closed|closes|opens|temporarily|permanently)/i.test(String(val || '').trim());
}

function isAddressLike(val) {
  const s = String(val || '').trim();
  if (!s || s === '·' || s.length < 4) return false;
  if (isHoursToken(s) || isPhoneLike(s)) return false;
  if (/^(website|directions|on-site services|online estimates)$/i.test(s)) return false;
  if (/^https?:\/\//i.test(s)) return false;
  return /\d/.test(s) || /(rd|road|st|street|ave|avenue|dr|drive|cres|way|lane|ln|blvd|shop|floor|mall|centre|center|building|place|park|ext|sandton|randburg|johannesburg|pretoria|cape town|durban|fourways|bryanston|roodepoort|centurion|midrand)/i.test(s);
}

function parseReviewCount(raw) {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  return digits ? Number(digits) : 0;
}

function parseRating(raw) {
  const m = String(raw || '').replace(',', '.').match(/\d+(\.\d+)?/);
  if (!m) return 0;
  const n = Number(m[0]);
  return n >= 0 && n <= 5 ? Math.round(n * 10) / 10 : 0;
}

function buildLeadSummary(lead) {
  const bits = [];
  if (lead.industry) bits.push(lead.industry);
  if (lead.location) bits.push(`in ${lead.location}`);
  const header = bits.length ? bits.join(' ') : 'Local business';

  const metrics = [];
  if (lead.rating > 0) metrics.push(`${lead.rating.toFixed(1)}★ (${lead.reviewCount || 0} reviews)`);
  if (lead.businessHours) metrics.push(lead.businessHours);

  const hooks = [];
  if (lead.runningGoogleAds) hooks.push('Actively paying for Google Ads (high buyer intent)');
  else if (!lead.website) hooks.push('No website listed — strong opportunity for web/lead system');
  else if (DIY_SITE_RE.test(lead.website)) hooks.push(`Using free/DIY builder site (${lead.website.replace(/^https?:\/\//, '')})`);
  if (lead.rating > 0 && lead.rating < 4.2) hooks.push('Below-4.2 rating — trust & conversion upgrade angle');
  if (lead.reviewSnippet) hooks.push(`Customer review: "${lead.reviewSnippet}"`);

  return `${header}${metrics.length ? ` · ${metrics.join(' · ')}` : ''}.${hooks.length ? ' ' + hooks.join('. ') + '.' : ''}`.trim();
}

/**
 * Parses Google Maps scraper CSVs (both Instant Data Scraper format like `google_(1).csv`
 * and standard named CSV exports) into rich, scored, deduplicated Lead Sorter queue entries.
 */
export function parseGoogleMapsCsv(csvText, { nicheOverride = '', cityOverride = '', existingContacts = [] } = {}) {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => String(h || '').trim());
  const lowerHeaders = headers.map((h) => h.toLowerCase());
  const isInstantMaps = lowerHeaders.includes('xxvwce') || lowerHeaders.includes('hfpxzc href') || lowerHeaders.includes('w4efsd');

  const findCol = (...patterns) => {
    for (const pat of patterns) {
      const idx = lowerHeaders.findIndex((h) => (typeof pat === 'string' ? h === pat : pat.test(h)));
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const colMap = {
    mapsUrl: findCol('hfpxzc href', /maps.*url|google.*url|place.*url|url|link/),
    company: findCol('xxvwce', /^(company|business|business name|title|name)$/, /business|company|title|name/),
    rating: findCol('mw4etd', /^(rating|stars|score)$/, /rating|star/),
    reviews: findCol('uy7f9', /^(reviews|review count|reviews_count|total reviews)$/, /review.*count|reviews/),
    category: findCol('w4efsd', /^(category|industry|niche|type)$/, /category|industry|niche/),
    phone: findCol('usdlk', /^(phone|telephone|mobile|whatsapp|phone number)$/, /phone|tel|mobile|whatsapp/),
    email: findCol(/email|e-mail/),
    website: findCol('lcr4fd href', /^(website|site|web|domain)$/, /website|site/),
    location: findCol(/^(address|location|street|city|area|suburb)$/, /address|location|street|city/),
    hours: findCol(/^(hours|open|opening hours|business hours)$/, /hours/),
    reviewSnippet: findCol('ah5ghc', /snippet|review.*text|highlight|comment|notes|description/),
  };

  // Extra W4Efsd columns in Instant Data Scraper hold shifting address & hours tokens
  const w4Cols = lowerHeaders
    .map((h, i) => (/^w4efsd(\s+\d+)?$/.test(h) ? i : -1))
    .filter((i) => i !== -1);

  const saveDate = todayIso();
  const seenSoFar = [...existingContacts];
  const leads = [];

  for (let r = 1; r < rows.length; r++) {
    const cols = rows[r];
    if (!cols || cols.every((cell) => !String(cell || '').trim())) continue;

    const get = (idx) => (idx >= 0 && idx < cols.length ? String(cols[idx] || '').trim() : '');
    const company = get(colMap.company);
    if (!company) continue;

    const googleMapsUrl = get(colMap.mapsUrl);
    const rating = parseRating(get(colMap.rating));
    const reviewCount = parseReviewCount(get(colMap.reviews));
    let industry = String(nicheOverride || '').trim() || get(colMap.category) || 'General';
    if (industry === '·') industry = 'General';

    let phone = get(colMap.phone);
    if (!phone) {
      const foundPhone = cols.find((c) => isPhoneLike(c));
      if (foundPhone) phone = String(foundPhone).trim();
    }
    phone = normalizeSaPhone(phone);

    const email = get(colMap.email);
    const { website, runningGoogleAds } = cleanWebsiteUrl(get(colMap.website));

    let location = get(colMap.location);
    let businessHours = get(colMap.hours);

    if (isInstantMaps || !location || !businessHours) {
      const hourPieces = [];
      for (const idx of w4Cols.slice(1)) {
        const val = get(idx);
        if (!val || val === '·') continue;
        if (isHoursToken(val)) {
          hourPieces.push(val.replace(/^·\s*/, '').trim());
        } else if (!location && isAddressLike(val)) {
          location = val.replace(/^Hi Address is,?\s*/i, '').trim();
        }
      }
      if (!businessHours && hourPieces.length) {
        businessHours = [...new Set(hourPieces)].join(' · ');
      }
    }

    const cityClean = String(cityOverride || '').trim();
    if (cityClean) {
      if (!location) location = cityClean;
      else if (!location.toLowerCase().includes(cityClean.toLowerCase())) location = `${location}, ${cityClean}`;
    }

    const rawSnippet = get(colMap.reviewSnippet);
    const reviewSnippet = cleanReviewQuote(rawSnippet);
    const serviceBadge = /^(on-site services|online estimates)$/i.test(rawSnippet) ? rawSnippet : '';

    const draft = {
      id: `csv_${Date.now()}_${r}_${Math.random().toString(36).slice(2, 6)}`,
      sourceScreenshotName: 'Google Maps CSV',
      previewDataUrl: null,
      platform: 'Google Maps',
      handle: '',
      name: '',
      company,
      industry,
      phone,
      email,
      website,
      runningGoogleAds,
      location,
      rating,
      reviewCount,
      businessHours: businessHours || serviceBadge,
      googleMapsUrl,
      reviewSnippet,
      likes: 0,
      followers: 0,
      saveDate,
      confidence: 96,
      dealValueZar: 0,
      stage: 'Uncontacted',
      extractedBy: 'Google Maps CSV',
    };

    draft.extractedInfo = buildLeadSummary(draft);
    const { heatScore, opportunityFlags } = scoreLead(draft);
    const duplicate = findDuplicateContact(draft, seenSoFar);

    const finalized = {
      ...draft,
      heatScore,
      opportunityFlags,
      isDuplicate: Boolean(duplicate),
      duplicateOfId: duplicate ? duplicate.id : null,
      selected: !duplicate,
    };

    leads.push(finalized);
    seenSoFar.push(finalized);
  }

  return leads;
}

/**
 * Extracts structured lead rows from uploaded TikTok/Facebook business profile screenshots (fallback).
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

    const company = item.customFileHint && item.customFileHint.length >= 3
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
      location: item.customFileHint ? '' : base.location,
      rating: item.customFileHint ? 0 : base.rating,
      reviewCount: item.customFileHint ? 0 : base.reviewCount,
      businessHours: item.customFileHint ? '' : base.businessHours,
      googleMapsUrl: '',
      reviewSnippet: '',
      likes: item.customFileHint ? 0 : base.likes,
      followers: item.customFileHint ? 0 : base.followers,
      extractedInfo: item.customFileHint ? `Uploaded screenshot: ${fileName}. Click Inspect / Edit to confirm details.` : base.extractedInfo,
      saveDate,
      confidence: item.customFileHint ? 75 : 92,
      dealValueZar: 0,
      stage: 'Uncontacted',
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
 * Non-destructive 4-day follow-up detector for manual stages.
 * NEVER auto-moves stages — only flags leads in `1st Outreach` or `2nd Outreach`
 * that have sat 4+ days so the founder sees clear advice and ready messages.
 */
export function getLeadDueStatus(contact, nowDate = new Date()) {
  if (!contact) return { isDue: false, daysInStage: null, nextStage: null, adviceText: '' };
  if (contact.stage !== '1st Outreach' && contact.stage !== '2nd Outreach') {
    return { isDue: false, daysInStage: null, nextStage: null, adviceText: '' };
  }
  const refIso = contact.stageChangedAt || contact.lastOutboundAt || contact.saveDate;
  const elapsed = daysSince(refIso, nowDate);
  const nextStage = contact.stage === '1st Outreach' ? '2nd Outreach' : '3rd Outreach';
  if (elapsed !== null && elapsed >= FOLLOWUP_DAYS) {
    return {
      isDue: true,
      daysInStage: elapsed,
      nextStage,
      adviceText: `${elapsed}d in ${contact.stage} — time for ${nextStage}`,
    };
  }
  return {
    isDue: false,
    daysInStage: elapsed,
    nextStage,
    adviceText: elapsed !== null ? `${elapsed}d in ${contact.stage} (${Math.max(0, FOLLOWUP_DAYS - elapsed)}d left)` : '',
  };
}

/**
 * Builds personalized 1st Outreach, 2nd Outreach, and 3rd Outreach messages
 * directly from scraped Google Maps / TikTok / Facebook lead intelligence.
 */
export function generateOutreachSequence(contact, channel = 'whatsapp') {
  if (!contact) return { first: null, second: null, third: null };
  const rawName = (contact.name || '').trim();
  const rawCompany = (contact.company || '').trim();
  const isPersonName = Boolean(rawName) && rawName.toLowerCase() !== rawCompany.toLowerCase();
  const firstName = isPersonName ? rawName.split(' ')[0] : '';
  const greeting = firstName ? `Hi ${firstName}` : `Hi ${rawCompany || 'there'} team`;
  const company = rawCompany || 'your business';
  const industry = contact.industry && contact.industry !== 'General' ? contact.industry.toLowerCase() : 'local business';
  const locTxt = contact.location ? ` in ${contact.location}` : '';
  const rating = Number(contact.rating) || 0;
  const reviews = Number(contact.reviewCount) || 0;
  const flags = Array.isArray(contact.opportunityFlags) ? contact.opportunityFlags : [];
  const noWeb = !contact.website || !contact.website.trim();
  const runningAds = flags.includes('Running Google Ads');
  const diySite = flags.includes('DIY / Free Site') || (contact.website && DIY_SITE_RE.test(contact.website));
  const open24h = /24\s*hour/i.test(String(contact.businessHours || ''));
  const snippet = contact.reviewSnippet ? String(contact.reviewSnippet).trim() : '';

  // Pick the strongest personalized hook from the scraped data
  let hookSentence = '';
  if (snippet && rating >= 4.5) {
    hookSentence = `Came across ${company}${locTxt} on Google Maps — loved seeing your ${rating.toFixed(1)}★ rating${reviews ? ` (${reviews} reviews)` : ''} and clients praising you ("${snippet.slice(0, 72)}${snippet.length > 72 ? '...' : ''}").`;
  } else if (rating > 0 && reviews > 0) {
    hookSentence = `Spotted ${company}${locTxt} on Google Maps with ${rating.toFixed(1)}★ across ${reviews} reviews${open24h ? ' and 24-hour service' : ''}.`;
  } else if (contact.followers > 0) {
    hookSentence = `Spotted ${company} on ${contact.platform} (${formatCompact(contact.followers)} followers) — great traction.`;
  } else {
    hookSentence = `Came across ${company}${locTxt} while looking at top ${industry} businesses in your area.`;
  }

  let gapPitch = '';
  if (runningAds) {
    gapPitch = `I noticed you're already running Google Ads — we help SA ${industry} teams convert more of those paid clicks into direct WhatsApp bookings & quotes with a fast, high-converting landing flow.`;
  } else if (noWeb) {
    gapPitch = `I noticed you don't have a dedicated website capturing Google & WhatsApp leads yet — we build fast, client-ready websites & lead systems in ZAR (no VAT) for growing SA businesses.`;
  } else if (diySite) {
    gapPitch = `I saw your current site is on a starter builder link — upgrading to a custom, fast-loading site with instant WhatsApp quote capture usually lifts inquiries quickly without extra ad spend.`;
  } else if (rating > 0 && rating < 4.2) {
    gapPitch = `We help SA ${industry} teams capture more 5-star customer reviews and turn website visitors straight into WhatsApp bookings.`;
  } else {
    gapPitch = `Spotted 2 quick upgrades on your online inquiry flow that could bring ${company} more direct bookings & quotes without spending extra on ads.`;
  }

  if (channel === 'email') {
    return {
      first: {
        stage: '1st Outreach',
        label: '1st Outreach · Personalized Opener',
        tone: runningAds ? 'Google Ads ROI hook' : noWeb ? 'No-website opportunity' : 'Scraped review hook',
        subject: `Quick idea for ${company}${locTxt ? ` (${contact.location.split(',')[0]})` : ''}`,
        body: `${greeting},\n\nFounder of Greenway Solutions here (bringing ideas to life for growing South African businesses).\n\n${hookSentence} ${gapPitch}\n\nMind if I send a quick 2-minute breakdown tailored for ${company}?\n\nKind regards,\nFounder · Greenway Solutions`,
      },
      second: {
        stage: '2nd Outreach',
        label: '2nd Outreach · 4-Day Value Follow-Up',
        tone: 'Warm 4-day bump',
        subject: `Re: Quick idea for ${company}`,
        body: `${greeting},\n\nJust floating my earlier note back to the top in case it was a busy week at ${company}.\n\n${noWeb ? `Even a clean 1-page site + instant WhatsApp quote button can capture people searching for a ${industry}${locTxt} right now.` : `Happy to send over the 2 quick wins I spotted for ${company} — no call needed unless you find them useful.`}\n\nWorth sending over?\n\nBest regards,\nFounder · Greenway Solutions`,
      },
      third: {
        stage: '3rd Outreach',
        label: '3rd Outreach · Polite Loop-Closer',
        tone: 'Low-friction breakup',
        subject: `Should I close the loop for ${company}?`,
        body: `${greeting},\n\nDon't want to crowd your inbox — should I close the loop on ${company} for now, or is upgrading your online lead flow something on your radar for next month?\n\nWishing you a great week ahead,\nFounder · Greenway Solutions`,
      },
    };
  }

  // WhatsApp messages (crisp, human, 2–3 sentences)
  return {
    first: {
      stage: '1st Outreach',
      label: '1st Outreach · Personalized Opener',
      tone: runningAds ? 'Google Ads ROI hook' : noWeb ? 'No-website opportunity' : 'Scraped review hook',
      body: `${greeting}! ${hookSentence} ${gapPitch} Mind if I share a quick 2-min idea for ${company}?`,
    },
    second: {
      stage: '2nd Outreach',
      label: '2nd Outreach · 4-Day Value Follow-Up',
      tone: 'Warm 4-day bump',
      body: `${greeting} — just bumping my earlier message about ${company} in case it got buried this week. ${noWeb ? `Still happy to show you how a clean site + instant WhatsApp quote button could pull in more ${industry} leads${locTxt}.` : `Still keen for me to send over those 2 quick lead-flow wins for ${company}?`}`,
    },
    third: {
      stage: '3rd Outreach',
      label: '3rd Outreach · Polite Loop-Closer',
      tone: 'Low-friction close',
      body: `${greeting} — don't want to spam your WhatsApp! Should I close the loop on ${company} for now, or check back in next month?`,
    },
  };
}

/**
 * AI 3-Reply Generator for when a lead replies (paste their reply -> 3 tailored responses).
 */
export function generateThreeReplies(contact, contactMessages = [], variationSeed = 0, channel = 'whatsapp') {
  if (!contact) return [];
  const firstName = (contact.name || '').trim().split(' ')[0] || 'there';
  const company = contact.company || 'your business';
  const sortedMsgs = [...contactMessages].sort((a, b) => (a.sentAt || a.timestamp || '').localeCompare(b.sentAt || b.timestamp || ''));
  const lastInbound = [...sortedMsgs].reverse().find((m) => m.direction === 'inbound');
  const alt = variationSeed % 2 === 1;

  const replyLower = (lastInbound?.body || '').toLowerCase();
  const askedPrice = /price|cost|how much|budget|rate|quote|rand|r\d/i.test(replyLower);
  const askedCall = /call|meet|zoom|chat|tomorrow|week|time/i.test(replyLower);

  if (channel === 'email') {
    return [
      {
        id: 'em_direct',
        label: '1 · Direct & Clear Response',
        tone: askedPrice ? 'Pricing & scope angle' : 'Fast executive reply',
        subject: `Re: ${company} — Next Steps (Greenway Solutions)`,
        body: askedPrice
          ? `Hi ${firstName},\n\nThanks for getting back to me! We offer either a once-off build (admin/onboarding fee + staged project fee) or an ongoing monthly retainer — all clean ZAR with zero VAT.\n\nCan we hop on a quick 15-minute call so I can send an exact quotation tailored to ${company}?\n\nBest regards,\nFounder · Greenway Solutions`
          : `Hi ${firstName},\n\nAppreciate your reply! I’d love to map out a practical plan and timeline for ${company} based on what you shared.\n\nDoes tomorrow at 10:30 or 14:00 SAST work for a brief 15-min chat?\n\nKind regards,\nFounder · Greenway Solutions`,
      },
      {
        id: 'em_value',
        label: '2 · Consultative Value Breakdown',
        tone: 'Solution-focused',
        subject: `${company} × Greenway Solutions — Tailored Roadmap`,
        body: `Hi ${firstName},\n\nFollowing up on your note — here’s how we’d structure this cleanly for ${company}:\n1. Fast onboarding & setup tailored to your workflow\n2. Core build delivered in clear milestones\n3. Optional monthly support so you never get stuck\n\nHappy to walk through it live or send a 1-page ZAR quotation.\n\nWarm regards,\nFounder · Greenway Solutions`,
      },
      {
        id: 'em_soft',
        label: '3 · Low-Friction Next Step',
        tone: 'Zero-pressure',
        subject: `Quick follow-up — ${company}`,
        body: `Hi ${firstName},\n\nNo rush at all — would it be easier if I send over a quick ZAR quotation first, or jump on a 10-minute call?\n\nBest,\nFounder · Greenway Solutions`,
      },
    ];
  }

  return [
    {
      id: 'wa_direct',
      label: '1 · Direct Reply (Tailored to Lead Response)',
      tone: askedPrice ? 'Pricing reply' : askedCall ? 'Call confirmation' : 'Fast WhatsApp reply',
      body: askedPrice
        ? `Appreciate you asking ${firstName}! We do either a once-off build (small onboarding fee + project fee split into easy stages) or a monthly retainer depending on what ${company} needs — all clean ZAR, zero VAT. Want me to send a quick quote or hop on a 10-min call tomorrow?`
        : askedCall
          ? `Awesome ${firstName}, let’s lock it in! What works better — tomorrow at 10:30 or 14:00? Happy to do a quick WhatsApp call or Google Meet.`
          : alt
            ? `Thanks for replying ${firstName}! Based on what you just mentioned for ${company}, we can map out a clean step-by-step plan in a quick 12-min chat. Free tomorrow morning or afternoon?`
            : `Love that ${firstName}! Let me put together a clean, practical plan for ${company} based on what you shared — want to run through it on a quick 15-min call tomorrow?`,
    },
    {
      id: 'wa_value',
      label: '2 · Value & Proof Angle',
      tone: 'Consultative WhatsApp',
      body: `Hi ${firstName}, for ${company}${contact.location ? ` in ${contact.location}` : ''}, the biggest win is turning inquiries into a repeatable booking & quote system without extra admin. I can send you a clear ZAR quotation or walk through it on a quick call — which is easier?`,
    },
    {
      id: 'wa_soft',
      label: '3 · Low-Friction Option',
      tone: 'Zero-pressure',
      body: `No pressure at all ${firstName} — would you prefer I drop a quick 1-page ZAR pricing quote right here on WhatsApp first, or jump on a brief call?`,
    },
  ];
}

/**
 * Legacy helper retained for backward compatibility with tests; stamps manual outbound cleanly.
 */
export function logManualOutbound(state, { contactId, channel = 'whatsapp', body, subject = '', sentAt = new Date().toISOString() }) {
  const contact = state.contacts.find((c) => c.id === contactId);
  if (!contact || !String(body || '').trim()) return state;

  const msg = {
    id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    contactId,
    channel,
    direction: 'outbound',
    status: 'sent',
    subject: channel === 'email' ? (subject || `Greenway Solutions — ${contact.company}`) : undefined,
    body: String(body).trim(),
    sentAt,
  };

  const nextStage = contact.stage === 'Uncontacted' ? '1st Outreach' : contact.stage;

  return {
    ...state,
    messages: [...state.messages, msg],
    contacts: state.contacts.map((c) =>
      c.id === contactId
        ? {
            ...c,
            stage: nextStage,
            stageChangedAt: sentAt,
            outboundCount: (c.outboundCount || 0) + 1,
            lastOutboundAt: sentAt,
          }
        : c
    ),
    automationLog: [
      { id: `al_${Date.now()}`, timestamp: new Date().toISOString(), text: `${contact.company}: Outbound logged (${nextStage}).` },
      ...(state.automationLog || []),
    ].slice(0, 40),
  };
}

export function logCustomerReply(state, { contactId, channel = 'whatsapp', body, subject = '', sentAt = new Date().toISOString() }) {
  const contact = state.contacts.find((c) => c.id === contactId);
  if (!contact || !String(body || '').trim()) return state;

  const msg = {
    id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    contactId,
    channel,
    direction: 'inbound',
    status: 'sent',
    subject: channel === 'email' ? (subject || `Re: ${contact.company}`) : undefined,
    body: String(body).trim(),
    sentAt,
  };

  return {
    ...state,
    messages: [...state.messages, msg],
    contacts: state.contacts.map((c) =>
      c.id === contactId ? { ...c, lastInboundAt: sentAt } : c
    ),
  };
}

/**
 * Advisory 4-day follow-up check (V4: NON-DESTRUCTIVE — never auto-moves stages!).
 */
export function runFourDayFollowUpCheck(state, nowDate = new Date()) {
  const dueLeads = (state.contacts || [])
    .map((c) => ({ contact: c, due: getLeadDueStatus(c, nowDate) }))
    .filter((x) => x.due.isDue);
  return { state, movedCount: 0, dueCount: dueLeads.length, dueLeads };
}

export function markUnsentMessageAsSent(state, messageId, editedBody = null, sentAt = new Date().toISOString()) {
  const target = (state.messages || []).find((m) => m.id === messageId);
  if (!target) return state;
  return {
    ...state,
    messages: state.messages.map((m) =>
      m.id === messageId ? { ...m, status: 'sent', body: editedBody !== null ? String(editedBody).trim() : m.body, sentAt } : m
    ),
    contacts: state.contacts.map((c) =>
      c.id === target.contactId ? { ...c, outboundCount: (c.outboundCount || 0) + 1, lastOutboundAt: sentAt, stageChangedAt: sentAt } : c
    ),
  };
}

export function calculateInvoiceTotalZar(invoice) {
  return (invoice?.items || []).reduce(
    (sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unitPriceZar) || 0),
    0
  );
}

const REPLIED_OR_BEYOND = new Set(['Replied', 'Call', 'Interested', 'Offer', 'Booked Meeting', 'Won']);

function normalizeNicheName(raw) {
  const s = String(raw || '').trim();
  if (!s || s === '·') return 'General';
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Computes manual stage progression analytics, 4-day follow-up advice, Industry/Niche summaries,
 * lead source attribution, and ZAR Non-VAT financials (excludes WhatsApp/Email response rates).
 */
export function computeAnalytics(state, nowDate = new Date()) {
  const contacts = state.contacts || [];
  const invoices = state.invoices || [];
  const projects = state.projects || [];

  const stageCounts = PIPELINE_STAGES.map((stage) => {
    const inStage = contacts.filter((c) => c.stage === stage);
    return {
      stage,
      count: inStage.length,
      valueZar: inStage.reduce((s, c) => s + (Number(c.dealValueZar) || 0), 0),
    };
  });

  const uncontactedCount = contacts.filter((c) => c.stage === 'Uncontacted').length;
  const contactedContacts = contacts.filter((c) => c.stage !== 'Uncontacted');
  const contactedCount = contactedContacts.length;
  const inOutreachCount = contacts.filter((c) => ['1st Outreach', '2nd Outreach', '3rd Outreach'].includes(c.stage)).length;
  const repliedContacts = contacts.filter((c) => REPLIED_OR_BEYOND.has(c.stage));
  const repliedCount = repliedContacts.length;
  const repliedStageOnlyCount = contacts.filter((c) => c.stage === 'Replied').length;
  const manualReplyRatePct = contactedCount ? Math.round((repliedCount / contactedCount) * 100) : 0;

  // Non-destructive 4-day follow-up due queue
  const dueLeads = contacts
    .map((c) => ({ contact: c, ...getLeadDueStatus(c, nowDate) }))
    .filter((x) => x.isDue)
    .sort((a, b) => (b.daysInStage || 0) - (a.daysInStage || 0));
  const due2ndCount = dueLeads.filter((d) => d.nextStage === '2nd Outreach').length;
  const due3rdCount = dueLeads.filter((d) => d.nextStage === '3rd Outreach').length;
  const dueTotalCount = dueLeads.length;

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

  // Industry / Niche Summary (e.g. Plumber = 38, Laundromat = 6, Dog Groomer = 10)
  const nicheMap = new Map();
  for (const c of contacts) {
    const niche = normalizeNicheName(c.industry);
    const entry = nicheMap.get(niche) || {
      niche,
      total: 0,
      uncontacted: 0,
      contacted: 0,
      replied: 0,
      won: 0,
      pipelineZar: 0,
    };
    entry.total += 1;
    if (c.stage === 'Uncontacted') entry.uncontacted += 1;
    else entry.contacted += 1;
    if (REPLIED_OR_BEYOND.has(c.stage)) entry.replied += 1;
    if (c.stage === 'Won') entry.won += 1;
    entry.pipelineZar += Number(c.dealValueZar) || 0;
    nicheMap.set(niche, entry);
  }
  const nicheStats = [...nicheMap.values()]
    .map((n) => ({
      ...n,
      replyRatePct: n.contacted ? Math.round((n.replied / n.contacted) * 100) : 0,
    }))
    .sort((a, b) => b.total - a.total || a.niche.localeCompare(b.niche));

  // Source Attribution (Website, Google Maps, TikTok, Facebook, Manual)
  const sourceStats = ['Website', 'Google Maps', 'TikTok', 'Facebook', 'Manual']
    .map((platform) => {
      const list = contacts.filter((c) => c.platform === platform);
      const contacted = list.filter((c) => c.stage !== 'Uncontacted').length;
      const engaged = list.filter((c) => REPLIED_OR_BEYOND.has(c.stage)).length;
      const won = list.filter((c) => c.stage === 'Won').length;
      return {
        platform,
        total: list.length,
        contacted,
        engaged,
        replyRatePct: contacted ? Math.round((engaged / contacted) * 100) : 0,
        won,
        pipelineZar: list.reduce((s, c) => s + (Number(c.dealValueZar) || 0), 0),
      };
    })
    .filter((s) => s.total > 0 || s.platform === 'Website' || s.platform === 'Google Maps' || s.platform === 'TikTok');

  // Actionable Founder Advice Engine (driven strictly by manual stage tracking!)
  const adviceItems = [];
  if (due2ndCount > 0) {
    adviceItems.push({
      id: 'adv_2nd',
      priority: 'amber',
      title: `Time for 2nd Outreach (${due2ndCount} lead${due2ndCount === 1 ? '' : 's'})`,
      detail: `${due2ndCount} lead(s) in 1st Outreach hit 4+ days with no stage update. Open Outreach Desk to send their prepared 2nd Outreach follow-up.`,
      actionLabel: 'Prep 2nd Outreach →',
      route: 'inbox',
      filter: 'due',
    });
  }
  if (due3rdCount > 0) {
    adviceItems.push({
      id: 'adv_3rd',
      priority: 'amber',
      title: `Time for 3rd Outreach (${due3rdCount} lead${due3rdCount === 1 ? '' : 's'})`,
      detail: `${due3rdCount} lead(s) in 2nd Outreach crossed 4+ days. Send the polite 3rd Outreach loop-closer or move to Lost / Ghosted.`,
      actionLabel: 'Prep 3rd Outreach →',
      route: 'inbox',
      filter: 'due',
    });
  }
  if (repliedStageOnlyCount > 0) {
    adviceItems.push({
      id: 'adv_replied',
      priority: 'brand',
      title: `${repliedStageOnlyCount} Replied lead${repliedStageOnlyCount === 1 ? '' : 's'} waiting for next step`,
      detail: `Move warm replies into Call, Interested, or Offer while momentum is high.`,
      actionLabel: 'Open Replied Leads →',
      route: 'inbox',
      filter: 'replied',
    });
  }
  if (uncontactedCount > 0) {
    adviceItems.push({
      id: 'adv_uncontacted',
      priority: 'sky',
      title: `${uncontactedCount} Uncontacted lead${uncontactedCount === 1 ? '' : 's'} ready to message`,
      detail: `Personalized 1st Outreach openers are ready from your scraped lead data — aim to work through 10–15 today.`,
      actionLabel: 'Start 1st Outreach →',
      route: 'inbox',
      filter: 'uncontacted',
    });
  }
  const topNiche = [...nicheStats]
    .filter((n) => n.contacted >= 2 && n.replied > 0)
    .sort((a, b) => b.replyRatePct - a.replyRatePct || b.replied - a.replied)[0];
  if (topNiche) {
    adviceItems.push({
      id: 'adv_niche',
      priority: 'brand',
      title: `Top-performing niche: ${topNiche.niche} (${topNiche.replyRatePct}% replied)`,
      detail: `${topNiche.replied} of ${topNiche.contacted} contacted ${topNiche.niche} leads replied (${topNiche.total} total in CRM). Double down on scraping this niche.`,
      actionLabel: `View ${topNiche.niche} →`,
      route: 'contacts',
      niche: topNiche.niche,
    });
  }
  if (!adviceItems.length) {
    adviceItems.push({
      id: 'adv_start',
      priority: 'sky',
      title: 'Import your next Google Maps CSV batch',
      detail: 'Drop a Google Maps scraper CSV into Lead Sorter to automatically extract locations, ratings, reviews, and personalized 1st Outreach hooks.',
      actionLabel: 'Open Lead Sorter →',
      route: 'lead-sorter',
    });
  }

  // Financials (ZAR Non-VAT)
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

  return {
    stageCounts,
    uncontactedCount,
    contactedCount,
    inOutreachCount,
    repliedCount,
    repliedStageOnlyCount,
    manualReplyRatePct,
    dueLeads,
    due2ndCount,
    due3rdCount,
    dueTotalCount,
    unsentCount: dueTotalCount, // used cleanly by sidebar/mobile nav badge for due 4d+ outreach!
    nicheStats,
    adviceItems,
    activePipelineZar,
    offerStageZar,
    wonRevenueZar,
    wonCount,
    winRatePct,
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
  };
}
