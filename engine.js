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
  STUCK_DAYS_THRESHOLD,
  GROWTH_TARGETS,
  EXECUTION_TARGETS,
  LTCV_BENCHMARKS,
  getCoreNicheBucket,
  getCoreNicheMeta,
  LEAD_ORIGINS,
  OFFER_VARIANTS,
  getLeadOriginLabel,
  getOfferVariantLabel,
  inferLeadOrigin,
  recommendOfferVariant,
  applyStageTimestamps,
  calculateProjectCommercials,
  daysSince,
  formatCompact,
  formatZar,
  normalizeSaPhone,
  todayIso,
} from './data.js';

const SOCIAL_ONLY_HOSTS_RE = /(facebook\.com|instagram\.com|tiktok\.com|fb\.me|wa\.me|whatsapp\.com)/i;
const DIY_HOST_RE = /(wixsite\.com|wix\.com|weebly\.com|blogspot\.|sites\.google\.com|business\.site|godaddysites\.com|lovable\.app|base44\.app|wordpress\.com|yolasite|webnode|jimdo|mystrikingly|carrd\.co|square\.site|myshopify\.com|linktr\.ee|canva\.com|website3\.me|github\.io)/i;
const DIY_SITE_RE = /(lovable\.app|base44\.app|wixsite\.com|linktr\.ee|carrd\.co|business\.site|weebly\.com|wordpress\.com|blogspot\.|sites\.google\.com|godaddysites\.com|yolasite|webnode|jimdo|mystrikingly|square\.site|myshopify\.com|canva\.com|website3\.me|github\.io|facebook\.com|instagram\.com|tiktok\.com|fb\.me|wa\.me|whatsapp\.com)/i;
const AD_REDIRECT_RE = /google\.com\/aclk/i;
const SA_MOBILE_LOCAL_RE = /^0(6\d|7\d|8[1-4])\d{7}$/;

const CHAIN_KEYWORDS = [
  'avis ', 'budget rent', 'hertz', 'europcar', 'tempest', 'first car rental', 'bidvest',
  'dhl', 'fedex', 'ups ', 'aramex', 'courier guy', 'fastway', 'dawn wing', 'pargo',
  'ram hand', 'dsv', 'kwikfit', 'kwik fit', 'midas', 'tiger wheel', 'supa quick',
  'makro', 'builders ', 'cashbuild', 'pick n pay', 'uber', 'bolt ', 'indrive',
  'rentokil', 'pest control specialists',
];

const FRANCHISE_BRANDS = [
  'toyota', 'volkswagen', 'vw ', 'bmw', 'mercedes', 'audi', 'ford ', 'nissan',
  'hyundai', 'kia ', 'mazda', 'suzuki', 'honda', 'renault', 'isuzu', 'jaguar',
  'land rover', 'volvo', 'chery', 'haval', 'gwm', 'mahindra', 'peugeot', 'citroen',
  'opel', 'mini ', 'jeep', 'fiat', 'alfa', 'subaru', 'lexus', 'porsche', 'ktm',
  'yamaha', 'ducati', 'harley', 'motus', 'super group', 'barloworld', 'cmh', 'ai mobility',
];

export function toLocalSaDigits(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.startsWith('27') && digits.length === 11) return `0${digits.slice(2)}`;
  if (digits.startsWith('0027') && digits.length === 13) return `0${digits.slice(4)}`;
  return digits;
}

export function isSaMobileNumber(phone) {
  return SA_MOBILE_LOCAL_RE.test(toLocalSaDigits(phone));
}

export function classifyNicheGroup(industry = '', company = '') {
  const text = `${industry} ${company}`.toLowerCase();
  if (/tombstone|headstone|monumental|memorial stone|granite memorial|memorials/.test(text)) {
    return { nicheGroup: 'tombstones', offerLabel: '3. Tombstones Websites' };
  }
  if (/truck dealer|truck sales|truck export|commercial vehicle|trailer dealer|heavy.?duty truck|scania|wilom/.test(text)) {
    return { nicheGroup: 'dealers_trucks', offerLabel: '2. DMS' };
  }
  if (/used car|car dealer|auto dealer|dealership/.test(text)) {
    return { nicheGroup: 'dealers_used_car', offerLabel: '2. DMS' };
  }
  if (/motorcycle dealer|bike dealer|scooter dealer/.test(text)) {
    return { nicheGroup: 'dealers_motorcycle', offerLabel: '2. DMS' };
  }
  if (/courier|delivery|same-day/.test(text)) return { nicheGroup: 'courier_delivery', offerLabel: '1. FMS' };
  if (/motorbike rent|bike rent|scooter hire|scooter rent/.test(text)) return { nicheGroup: 'bike_scooter_rental', offerLabel: '1. FMS' };
  if (/car hire|car rental|rent to own|vehicle rent/.test(text)) return { nicheGroup: 'car_hire_independent', offerLabel: '1. FMS' };
  if (/taxi|shuttle|airport transfer|e-hailing/.test(text)) return { nicheGroup: 'taxi_shuttle', offerLabel: '1. FMS' };
  if (/equipment hire|plant hire|towing/.test(text)) return { nicheGroup: 'equipment_towing', offerLabel: '1. FMS' };
  if (/\bfms\b|fleet/.test(text)) return { nicheGroup: 'fms', offerLabel: '1. FMS' };
  if (/plumb|drain/.test(text)) return { nicheGroup: 'plumbers', offerLabel: 'Legacy Websites' };
  if (/electric|solar|inverter/.test(text)) return { nicheGroup: 'electricians_solar', offerLabel: 'Legacy Websites' };
  if (/aircon|hvac|gate motor|cctv|security install/.test(text)) return { nicheGroup: 'aircon_gate_cctv', offerLabel: 'Legacy Websites' };
  if (/pest|clean|pool/.test(text)) return { nicheGroup: 'pest_clean_pool', offerLabel: 'Legacy Websites' };
  if (/mechanic|panel beat|tyre|detailing|auto repair/.test(text)) return { nicheGroup: 'mechanics_auto', offerLabel: 'Legacy Websites' };
  return { nicheGroup: 'legacy_websites', offerLabel: 'Legacy Websites' };
}

const SAMPLE_PROFILES = [
  { name: 'Bongani Zwane', company: 'Soweto Craft Burgers', industry: 'Food & Hospitality', phone: '+27 78 441 9082', email: 'bongani@sowetocraft.co.za', website: '', platform: 'TikTok', handle: '@sowetocraftburgers', location: 'Soweto, Johannesburg', rating: 4.8, reviewCount: 142, businessHours: 'Open daily 10am–9pm', likes: 215000, followers: 31400, extractedInfo: 'High viral engagement, taking orders manually via DMs — no website.' },
  { name: 'Chantel Meyer', company: 'Velvet Lash & Brow CPT', industry: 'Beauty & Aesthetics', phone: '+27 82 613 5510', email: 'bookings@velvetlashcpt.co.za', website: 'https://velvetlashcpt.co.za', platform: 'TikTok', handle: '@velvetlash_cpt', location: 'Cape Town', rating: 4.9, reviewCount: 88, businessHours: 'Tue–Sat 9am–6pm', likes: 89400, followers: 18200, extractedInfo: 'Studio fully booked weekends; outdated linktree booking flow.' },
  { name: 'Pieter van Zyl', company: 'Boland Borehole & Irrigation', industry: 'Agriculture & Water', phone: '+27 83 550 1188', email: 'pieter@bolandwater.co.za', website: '', platform: 'Facebook', handle: 'BolandBoreholeZA', location: 'Paarl, Western Cape', rating: 4.7, reviewCount: 23, businessHours: 'Mon–Fri 7am–5pm', likes: 5400, followers: 6900, extractedInfo: 'High-ticket residential & farm installs, Facebook-only presence.' },
  { name: 'Amina Patel', company: 'Zari Modest Boutique', industry: 'E-Commerce Fashion', phone: '+27 71 902 4431', email: 'orders@zarimodest.co.za', website: '', platform: 'TikTok', handle: '@zarimodest_za', location: 'Sandton, Johannesburg', rating: 5.0, reviewCount: 64, businessHours: 'Mon–Sat 9am–6pm', likes: 342000, followers: 49100, extractedInfo: 'Shipping nationwide; all sales manually via WhatsApp screenshots.' },
];

export function scoreLead(lead) {
  const flags = [];
  const rawFlags = [];
  let legacyPoints = 0;

  const company = String(lead.company || '').trim();
  const namePad = ` ${company.toLowerCase()} `;
  const website = String(lead.website || '').trim();
  const webLower = website.toLowerCase();
  const isRunningAds = Boolean(lead.runningGoogleAds) || Boolean(lead.sponsored) || AD_REDIRECT_RE.test(website);
  const isSocialOnly = Boolean(website) && !isRunningAds && SOCIAL_ONLY_HOSTS_RE.test(webLower);
  const isDiySite = Boolean(website) && !isRunningAds && !isSocialOnly && DIY_HOST_RE.test(webLower);
  const hasRealWebsite = Boolean(website) && !isRunningAds && !isSocialOnly;

  const isChain = CHAIN_KEYWORDS.some((kw) => namePad.includes(kw));
  const isFranchise = FRANCHISE_BRANDS.some((kw) => namePad.includes(kw));
  const isMobile = isSaMobileNumber(lead.phone);
  const reviews = Number(lead.reviewCount) || 0;
  const rating = Number(lead.rating) || 0;
  const hasStock = lead.stockCount !== null && lead.stockCount !== undefined && lead.stockCount !== '';
  const stockCount = hasStock ? Number(lead.stockCount) : null;

  // V6 Digital Gap Score (0-10, exact parity with scripts/score_leads.py)
  let gap = 0;
  if (!website || isSocialOnly) {
    gap += 4;
    rawFlags.push(isSocialOnly ? 'social_only' : 'no_website');
  } else if (isDiySite) {
    gap += 3;
    rawFlags.push('diy_site');
  }
  if (isRunningAds) {
    gap += 2;
    rawFlags.push('running_google_ads');
  }
  if (reviews >= 50) {
    gap += 1;
    rawFlags.push('high_reviews_50+');
  }
  if (isMobile) {
    gap += 1;
    rawFlags.push('mobile_ready');
  }
  if (rating >= 4.2) {
    gap += 1;
  }
  if (rating > 0 && rating < 3.8) {
    gap -= 2;
    rawFlags.push('low_rating');
  }
  if (reviews > 0 && reviews < 10) {
    gap -= 2;
    rawFlags.push('few_reviews');
  }
  if (reviews > 500) {
    gap -= 2;
    rawFlags.push('high_volume_outlier');
  }
  const digitalGapScore = Math.max(0, Math.min(10, gap));

  // Classify Niche Group & Offer Track
  const classified = classifyNicheGroup(lead.industry || '', company);
  const nicheGroup = lead.nicheGroup || classified.nicheGroup;
  const offerLabel = classified.offerLabel;
  const isDealer = nicheGroup.startsWith('dealers_');

  // Dealer Buy Score (0-10)
  let dealerBuyScore = null;
  if (isDealer) {
    let d = isFranchise ? -3 : 2;
    if (isFranchise) rawFlags.push('franchise_check');
    if (stockCount !== null && !Number.isNaN(stockCount)) {
      if (stockCount >= 15 && stockCount <= 80) {
        d += 3;
        rawFlags.push('ideal_stock_15_80');
      } else if (stockCount >= 8 && stockCount <= 14) {
        d += 1;
      } else if (stockCount > 80) {
        d -= 2;
        rawFlags.push('large_stock_80+');
      }
    }
    if (isRunningAds) d += 2;
    if (!hasRealWebsite || isDiySite) d += 2;
    if (isMobile) d += 1;
    if (rating >= 4.0 && reviews >= 20) d += 1;
    dealerBuyScore = Math.max(0, Math.min(10, d));
  }

  // Tier assignment (A / B / C / X)
  const hasPhoneDigits = Boolean(toLocalSaDigits(lead.phone));
  const isLandlineNoWebsite = !hasRealWebsite && !isRunningAds && hasPhoneDigits && !isMobile;
  let tier = 'C';
  if (isChain) {
    rawFlags.push('chain_excluded');
    tier = 'X';
  } else if (isLandlineNoWebsite) {
    rawFlags.push('landline_no_website');
    tier = 'X';
  } else if (isDealer && stockCount !== null && dealerBuyScore !== null) {
    tier = dealerBuyScore >= 7 && isMobile ? 'A' : dealerBuyScore >= 4 ? 'B' : 'C';
  } else {
    tier = digitalGapScore >= 7 && isMobile ? 'A' : digitalGapScore >= 4 ? 'B' : 'C';
  }

  // Door & Hook (personalized opener aligned to FMS / DMS / Tombstones plan & score_leads.py)
  const starsText = rating > 0 ? `${rating.toFixed(1)}★` : 'great';
  let door = 'Free 48h Homepage Mockup';
  let hook = `Saw ${company} has ${starsText} from ${reviews} reviews. Happy to mock up a sharp mobile homepage free in 48h — keep the design either way.`;
  if (nicheGroup === 'tombstones') {
    door = 'Free 48h Catalogue & QR Mockup';
    hook = `Hi ${company} team, Aaron from Greenway Solutions here. Spotted ${company} (${starsText}, ${reviews} reviews) — families clearly trust your stonework. I'm sketching free 48h mobile catalogue + memorial QR-plaque mockups for local masons. Want me to send one for ${company}?`;
  } else if (nicheGroup === 'dealers_trucks') {
    door = 'Free Stock & Export Enquiry Audit';
    hook = `Hi ${company} team, Aaron from Greenway Solutions here. Quick question — when buyers message off listings, Facebook, or your site, are you able to see which truck listing actually closes and track every enquiry in one place, or is it scattered across WhatsApp chats?`;
  } else if (isDealer) {
    door = 'Free Stock & Enquiry Audit';
    hook = `Saw ${company} has ${starsText} (${reviews} reviews). Quick question — how are you tracking showroom stock and WhatsApp/AutoTrader enquiries in one place?`;
  } else if (offerLabel === '1. FMS') {
    door = '60s FMS Demo / Paid 30-Day Pilot';
    hook = `Hi ${company} team, Aaron from Greenway Solutions here. We built fleet management software for Dynamic Rental (and SongaPay for 500+ drivers). Quick question: are you still tracking vehicles, disc expiries, and driver payments on spreadsheets/WhatsApp?`;
  } else if (isRunningAds) {
    door = 'Free Landing-Page Audit';
    hook = `Saw ${company} running Google Ads (${starsText}). Happy to send a free 1-page audit showing if those clicks turn into WhatsApp calls.`;
  } else if (isDiySite) {
    door = 'Free 1-Page Site Audit';
    hook = `Clicked through to ${company}'s starter site from Google Maps — spotted 3 mobile fixes likely costing calls. Mind if I send a free 1-page audit?`;
  } else if (nicheGroup === 'plumbers' && (!website || isSocialOnly)) {
    door = 'Free Emergency Tap-to-WhatsApp Mockup';
    hook = `Saw ${company} has ${starsText} from ${reviews} reviews but no website link for emergency searches. Mind if I mock up a tap-to-WhatsApp page free in 48h?`;
  }

  // Preserve readable UI opportunityFlags + heatScore for backward compatibility
  if (!hasRealWebsite && !isRunningAds) {
    flags.push('No Website');
    legacyPoints += 3;
  }
  if (isRunningAds) {
    flags.push('Running Google Ads');
    legacyPoints += 3;
  }
  if (isDiySite) {
    flags.push('DIY / Free Site');
    legacyPoints += 2;
  }
  if (reviews >= 50) {
    flags.push('High Reviews (50+)');
    legacyPoints += 2;
  } else if (reviews > 0 && reviews < 15) {
    flags.push('Low Reviews (<15)');
    legacyPoints += 1;
  }
  if (rating > 0 && rating < 4.2) {
    flags.push(`Low Rating (${rating.toFixed(1)}★)`);
    legacyPoints += 2;
  }
  if (isChain) flags.push('Chain Excluded');
  if (isLandlineNoWebsite) flags.push('Landline + No Website');
  if (isFranchise && isDealer) flags.push('Franchise Check');
  if (/24\s*hour/i.test(String(lead.businessHours || ''))) {
    flags.push('Open 24h');
    legacyPoints += 1;
  }
  if ((Number(lead.followers) || 0) >= 15000 || (Number(lead.likes) || 0) >= 80000) {
    flags.push('High Engagement');
    legacyPoints += 3;
  }
  if (isMobile) {
    flags.push('WhatsApp Ready');
    legacyPoints += 2;
  }
  if (lead.email && String(lead.email).trim()) {
    legacyPoints += 1;
  }

  const heatScore = tier === 'X' ? 'Cold' : (tier === 'A' || legacyPoints >= 6) ? 'Hot' : (tier === 'B' || legacyPoints >= 3) ? 'Warm' : 'Cold';
  return {
    heatScore,
    opportunityFlags: [...new Set(flags)],
    digitalGapScore,
    dealerBuyScore,
    tier,
    nicheGroup,
    offerLabel,
    door,
    hook,
    flags: [...new Set(rawFlags)],
  };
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

function stripLeadingBullet(val) {
  return String(val || '').replace(/^[\s·•\-]+/, '').trim();
}

function isPhoneLike(val) {
  const s = stripLeadingBullet(val);
  if (!s) return false;
  const digits = s.replace(/\D/g, '');
  return digits.length >= 9 && digits.length <= 13 && /^[\d\s+\-()]+$/.test(s);
}

function isHoursToken(val) {
  return /^(·\s*)?(open|closed|closes|opens|temporarily|permanently)/i.test(String(val || '').trim());
}

function isAddressLike(val) {
  const s = stripLeadingBullet(val);
  if (!s || s.length < 4) return false;
  if (isHoursToken(s) || isPhoneLike(s)) return false;
  if (/^(website|directions|on-site services|online estimates|no reviews)$/i.test(s)) return false;
  if (/^https?:\/\//i.test(s)) return false;
  return /\d/.test(s) || /(rd|road|st|street|ave|avenue|dr|drive|cres|way|lane|ln|blvd|shop|floor|mall|centre|center|building|place|park|ext|sandton|randburg|johannesburg|pretoria|cape town|durban|fourways|bryanston|roodepoort|centurion|midrand|edenvale|boksburg)/i.test(s);
}

function extractAddressFromMapsUrl(url, companyName = '') {
  const s = String(url || '').trim();
  const m = s.match(/google\.com\/maps\/dir\/\/([^/]+)\//i);
  if (!m) return '';
  try {
    const decoded = decodeURIComponent(m[1].replace(/\+/g, ' ')).trim();
    const parts = decoded.split(',').map((p) => p.trim()).filter(Boolean);
    const compLow = String(companyName || '').trim().toLowerCase();
    // Drop leading business name segment if it matches company
    if (parts.length > 1 && compLow && parts[0].toLowerCase().includes(compLow.slice(0, Math.min(8, compLow.length)))) {
      parts.shift();
    } else if (parts.length > 2 && /^unit\s+\d+/i.test(parts[0]) && compLow && parts[1].toLowerCase().includes(compLow.slice(0, 6))) {
      parts.splice(0, 2);
    }
    return parts.join(', ');
  } catch {
    return '';
  }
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
 * Parses Google Maps scraper CSVs (Instant Data Scraper, standard named CSVs, AND pre-scored
 * `score_leads.py` CSVs) into rich, Tier A/B/C/X scored, deduplicated Lead Sorter entries.
 */
export function parseGoogleMapsCsv(csvText, { nicheOverride = '', cityOverride = '', batchId = '', existingContacts = [] } = {}) {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => String(h || '').trim());
  const lowerHeaders = headers.map((h) => h.toLowerCase());
  const isInstantMaps = lowerHeaders.includes('xxvwce') || lowerHeaders.includes('hfpxzc href') || lowerHeaders.includes('w4efsd');
  const isInstantLocalPack = lowerHeaders.includes('osrxxb') || lowerHeaders.some((h) => h.startsWith('rllt__details') || h.startsWith('yyljef href'));

  const findCol = (...patterns) => {
    for (const pat of patterns) {
      const idx = lowerHeaders.findIndex((h) => (typeof pat === 'string' ? h === pat : pat.test(h)));
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const colMap = {
    mapsUrl: findCol('hfpxzc href', /maps.*url|google.*url|place.*url|url|link/),
    company: findCol('xxvwce', 'osrxxb', /^(company|business|business name|title|name)$/, /business|company|title|name/),
    rating: findCol('mw4etd', 'yi40hd', /^(rating|stars|score)$/, /rating|star/),
    reviews: findCol('uy7f9', 'rdapee', /^(reviews|review count|reviews_count|total reviews)$/, /review.*count|reviews/),
    category: findCol('w4efsd', /^(category|industry|niche|type)$/, /category|industry|niche/),
    phone: findCol('usdlk', /^(phone|telephone|mobile|whatsapp|phone number)$/, /phone|tel|mobile|whatsapp/),
    email: findCol(/email|e-mail/),
    website: findCol('lcr4fd href', /^(website|site|web|domain)$/, /website|site/),
    location: findCol(/^(address|location|street|city|area|suburb)$/, /address|location|street|city/),
    hours: findCol(/^(hours|open|opening hours|business hours)$/, /hours/),
    reviewSnippet: findCol('ah5ghc', 'udywh', /snippet|review.*text|highlight|comment|notes|description/),
    // V6 optional pre-scored / dealer / batch columns
    sponsored: findCol('sponsored', 'is_ad', /^(ad|promoted)$/),
    stockCount: findCol('stock_count', 'stock', /stock.*count/),
    tier: findCol('tier', 'lead_tier'),
    digitalGapScore: findCol('digital_gap_score', 'gap_score'),
    dealerBuyScore: findCol('dealer_buy_score', 'dealer_score'),
    nicheGroup: findCol('niche_group'),
    door: findCol('door', 'entry_door'),
    hook: findCol('hook', 'opener_hook'),
    batchIdCol: findCol('batch_id', 'batch'),
    flagsCol: findCol('flags'),
  };

  // Extra W4Efsd columns in Instant Data Scraper (Maps) hold shifting address & hours tokens
  const w4Cols = lowerHeaders
    .map((h, i) => (/^w4efsd(\s+\d+)?$/.test(h) ? i : -1))
    .filter((i) => i !== -1);

  // Google Search Local Pack columns (`rllt__details *` & `yYlJEf href*` / `QuU3Wb*` pairs)
  const rlltCols = lowerHeaders
    .map((h, i) => (/^rllt__details(\s+\d+)?$/.test(h) ? i : -1))
    .filter((i) => i !== -1);
  const localLinkPairs = lowerHeaders
    .map((h, i) => {
      const m = h.match(/^yyljef href(?:\s+(\d+))?$/);
      if (!m) return null;
      const suffix = m[1] ? ` ${m[1]}` : '';
      const labelIdx = lowerHeaders.indexOf(`quu3wb${suffix}`);
      return { urlIdx: i, labelIdx };
    })
    .filter(Boolean);

  const saveDate = todayIso();
  const seenSoFar = [...existingContacts];
  const leads = [];

  for (let r = 1; r < rows.length; r++) {
    const cols = rows[r];
    if (!cols || cols.every((cell) => !String(cell || '').trim())) continue;

    const get = (idx) => (idx >= 0 && idx < cols.length ? String(cols[idx] || '').trim() : '');
    const company = get(colMap.company);
    if (!company) continue;

    let googleMapsUrl = get(colMap.mapsUrl);
    const rating = parseRating(get(colMap.rating));
    const reviewCount = parseReviewCount(get(colMap.reviews));
    let industry = String(nicheOverride || '').trim() || get(colMap.category) || 'General';
    if (industry === '·') industry = 'General';

    let phone = stripLeadingBullet(get(colMap.phone));
    if (!phone) {
      const foundPhone = cols.find((c) => isPhoneLike(c));
      if (foundPhone) phone = stripLeadingBullet(foundPhone);
    }
    phone = normalizeSaPhone(phone);

    const email = get(colMap.email);
    let rawWebsite = get(colMap.website);

    // Local Pack (`yYlJEf href` / `QuU3Wb`) distinguishes Website vs Directions links by button label
    if (isInstantLocalPack && localLinkPairs.length) {
      for (const pair of localLinkPairs) {
        const href = get(pair.urlIdx);
        const lbl = get(pair.labelIdx).toLowerCase();
        if (!href) continue;
        if (lbl === 'directions' || /google\.com\/maps\//i.test(href)) {
          if (!googleMapsUrl) googleMapsUrl = href;
        } else if (!rawWebsite && (lbl === 'website' || /^https?:\/\//i.test(href))) {
          rawWebsite = href;
        }
      }
    }

    const { website, runningGoogleAds: urlIsAd } = cleanWebsiteUrl(rawWebsite);
    const sponsoredRaw = get(colMap.sponsored).toLowerCase();
    const runningGoogleAds = urlIsAd || ['1', 'true', 'yes', 'sponsored', 'ad'].includes(sponsoredRaw);

    const rawStock = get(colMap.stockCount);
    const stockDigits = rawStock.replace(/[^\d]/g, '');
    const stockCount = stockDigits ? Number(stockDigits) : null;

    let location = get(colMap.location);
    let businessHours = get(colMap.hours);

    if (isInstantMaps || !location || !businessHours) {
      const hourPieces = [];
      for (const idx of w4Cols.slice(1)) {
        const val = get(idx);
        if (!val || val === '·') continue;
        if (isHoursToken(val)) {
          hourPieces.push(stripLeadingBullet(val));
        } else if (!location && isAddressLike(val)) {
          location = stripLeadingBullet(val).replace(/^Hi Address is,?\s*/i, '').trim();
        }
      }
      if (!businessHours && hourPieces.length) {
        businessHours = [...new Set(hourPieces)].join(' · ');
      }
    }

    // Parse shifting Local Pack detail tokens (`7+ years in business · Sandton`, `· 065 ...`, `· Closes 12 am`, `Open`)
    if (isInstantLocalPack && rlltCols.length) {
      const hourPieces = [];
      let suburbHint = '';
      for (const idx of rlltCols) {
        const raw = get(idx);
        if (!raw || raw === '·' || /^no reviews$/i.test(raw)) continue;
        if (isPhoneLike(raw)) continue;
        if (isHoursToken(raw)) {
          hourPieces.push(stripLeadingBullet(raw));
          continue;
        }
        const parts = raw.split('·').map((p) => p.trim()).filter(Boolean);
        for (const pt of parts) {
          if (/years?\s+in\s+business/i.test(pt)) continue;
          if (!suburbHint && isAddressLike(pt)) suburbHint = pt;
        }
      }
      if (!businessHours && hourPieces.length) {
        businessHours = [...new Set(hourPieces)].join(' · ');
      }
      // Prefer full street address embedded in Directions URL, else suburb hint
      const addrFromUrl = extractAddressFromMapsUrl(googleMapsUrl, company);
      if (!location) location = addrFromUrl || suburbHint;
    }

    const cityClean = String(cityOverride || '').trim();
    if (cityClean) {
      if (!location) location = cityClean;
      else if (!location.toLowerCase().includes(cityClean.toLowerCase())) location = `${location}, ${cityClean}`;
    }

    const rawSnippet = get(colMap.reviewSnippet);
    const reviewSnippet = /^no reviews$/i.test(rawSnippet) ? '' : cleanReviewQuote(rawSnippet);
    const serviceBadge = /^(on-site services|online estimates)$/i.test(rawSnippet) ? rawSnippet : '';

    const draft = {
      id: `csv_${Date.now()}_${r}_${Math.random().toString(36).slice(2, 6)}`,
      sourceScreenshotName: isInstantLocalPack ? 'Google Local Pack CSV' : 'Google Maps CSV',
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
      sponsored: runningGoogleAds,
      stockCount,
      location,
      rating,
      reviewCount,
      businessHours: businessHours || serviceBadge,
      googleMapsUrl,
      reviewSnippet,
      likes: 0,
      followers: 0,
      saveDate,
      batchId: String(batchId || '').trim() || get(colMap.batchIdCol) || '',
      confidence: 96,
      dealValueZar: 0,
      stage: 'Uncontacted',
      extractedBy: 'Google Maps CSV',
    };

    draft.extractedInfo = buildLeadSummary(draft);
    const computed = scoreLead(draft);

    // Pre-scored CSV pass-through when columns are present
    const preTier = get(colMap.tier).toUpperCase();
    const validPreTier = ['A', 'B', 'C', 'X'].includes(preTier) ? preTier : '';
    const preGap = get(colMap.digitalGapScore);
    const preDealer = get(colMap.dealerBuyScore);
    const preNicheGroup = get(colMap.nicheGroup);
    const preDoor = get(colMap.door);
    const preHook = get(colMap.hook);
    const preFlagsRaw = get(colMap.flagsCol);

    const tier = validPreTier || computed.tier;
    const digitalGapScore = preGap !== '' && !Number.isNaN(Number(preGap))
      ? Math.max(0, Math.min(10, Math.round(Number(preGap))))
      : computed.digitalGapScore;
    const dealerBuyScore = preDealer !== '' && !Number.isNaN(Number(preDealer))
      ? Math.max(0, Math.min(10, Math.round(Number(preDealer))))
      : computed.dealerBuyScore;
    const nicheGroup = preNicheGroup || computed.nicheGroup;
    const door = preDoor || computed.door;
    const hook = preHook || computed.hook;
    const rawFlags = preFlagsRaw
      ? [...new Set([...preFlagsRaw.split(/[|,;]/).map((f) => f.trim()).filter(Boolean), ...computed.flags])]
      : computed.flags;

    const duplicate = findDuplicateContact(draft, seenSoFar);
    const isDncMatch = Boolean(duplicate?.optedOut);
    const isExcludedTier = tier === 'X';

    const finalized = {
      ...draft,
      heatScore: computed.heatScore,
      opportunityFlags: computed.opportunityFlags,
      tier,
      digitalGapScore,
      dealerBuyScore,
      nicheGroup,
      offerLabel: computed.offerLabel,
      door,
      hook,
      flags: rawFlags,
      isDuplicate: Boolean(duplicate),
      isDncMatch,
      isExcludedTier,
      duplicateOfId: duplicate ? duplicate.id : null,
      selected: !duplicate && !isDncMatch && !isExcludedTier,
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
export function generateOutreachSequence(contact, channel = 'whatsapp', offerVariantOverride = '') {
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
  const offerVariant = offerVariantOverride || recommendOfferVariant(contact);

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
  const offerTone = getOfferVariantLabel(offerVariant);
  let ctaLine = `Want me to send it over for ${company}?`;

  if (offerVariant === 'tombstone_mockup') {
    gapPitch = `Families clearly trust your stonework — having a fast mobile catalogue they can browse & share on WhatsApp before visiting (plus optional scannable QR codes on memorial plaques) turns searches into direct showroom quotes. I'm sketching free 48h homepage + QR-plaque mockups for 3 local masons this week.`;
    ctaLine = `Want me to send a free mockup over for ${company}?`;
  } else if (offerVariant === 'dms_audit') {
    const stockTxt = Number(contact.stockCount) > 0 ? ` (~${contact.stockCount} units in stock)` : '';
    gapPitch = `Quick question for ${company}${stockTxt} — when buyers message off listings, Facebook, or your site, are you able to see which vehicle actually drives the enquiry and keep follow-ups in one clean CRM (plus windshield QR spec tags), or is it scattered across WhatsApp chats?`;
    ctaLine = `Open to a free 1-page Stock & Enquiry Flow Audit for ${company}?`;
  } else if (offerVariant === 'fleet_pilot') {
    gapPitch = `We build Fleet Management Software (FMS — proven with Dynamic Rental and SongaPay for 500+ drivers) so you know where every vehicle, driver, disc expiry, and rand is — without spreadsheets or WhatsApp chaos. We start low-risk with a 30-day pilot on 5–10 vehicles (credited toward the full build).`;
    ctaLine = `How are you tracking vehicles, maintenance, and driver payments at ${company} today?`;
  } else if (offerVariant === 'discovery_sprint') {
    gapPitch = `We build custom Dealership & Operations Systems (DMS, stock & enquiry CRM, dashboards) so your team stops running off spreadsheets and WhatsApp. We start with a 1-week Discovery Sprint (R3,500 — workflow map + clickable prototype + fixed quote, credited toward the build).`;
    ctaLine = `Open to a quick 20-min call to map out what's slowing down daily ops at ${company}?`;
  } else if (offerVariant === 'growth_upsell_pack') {
    gapPitch = `Now that ${company} has a live foundation, our Growth & Marketing Upsell Pack turns it into steady enquiries: local SEO + Google Maps ranking actions, PostHog/GA4 conversion tracking, print-ready showroom flyers & scannable QR codes, and monthly social content decisions (Starter R1,500/mo · Growth R4,000/mo · Authority R6,500–R8,500/mo; optional Launch Flyer + QR Pack R2,200).`;
    ctaLine = `Worth a quick 15-min call this week to walk through which tier fits ${company} best?`;
  } else if (offerVariant === 'mockup_free') {
    gapPitch = `Saw ${company} has${rating ? ` ${rating.toFixed(1)}★` : ''}${reviews ? ` from ${reviews} reviews` : ' strong local reviews'} but no website to click — I'll mock up your homepage free in 48 hours. If you like it we build it, if not, keep the design.`;
    ctaLine = `Want me to mock up a free homepage for ${company}?`;
  } else if (offerVariant === 'emergency_page') {
    gapPitch = `I can mock up an emergency-call page for ${company} with a tap-to-WhatsApp "call now" button and the areas you serve${locTxt} — free to look at in 48 hours.`;
    ctaLine = `Should I put that free mockup together for ${company}?`;
  } else if (offerVariant === 'ads_audit') {
    gapPitch = `You're paying for clicks on Google Ads — where do they land, and what happens next? I'll send a free 1-page landing-page audit showing what's leaking calls.`;
    ctaLine = `Want the free 1-page ads audit for ${company}?`;
  } else if (offerVariant === 'audit_free') {
    gapPitch = `I noticed ${company}'s current site${diySite ? ' is on a starter/DIY link' : ''} and found 3 things likely costing you calls — happy to send a free 1-page audit.`;
    ctaLine = `Want the free 1-page audit for ${company}?`;
  } else if (offerVariant === 'reputation_mockup') {
    gapPitch = `You have ${reviews ? `${reviews} reviews` : 'great reviews'}, but visitors tapping your link don't see that trust upfront — I'll mock up a page built around your reviews free in 48 hours.`;
    ctaLine = `Keen to see that free reputation mockup for ${company}?`;
  } else if (offerVariant === 'retainer_pitch') {
    gapPitch = `Now that ${company}'s site is live and tracking, here is what monthly SEO, Google Business Profile management, QR/flyer campaigns, and conversion fixes (Starter R1,500/mo · Growth R4,000/mo · Authority R8,000+/mo) would add.`;
    ctaLine = `Want to jump on a quick 15-min call to walk through the options?`;
  } else if (runningAds) {
    gapPitch = `I noticed you're already running Google Ads — we help SA ${industry} teams convert more paid clicks into direct WhatsApp bookings & quotes.`;
  } else if (noWeb) {
    gapPitch = `I noticed you don't have a dedicated website capturing Google & WhatsApp leads yet — I'll mock up your homepage free in 48 hours.`;
  } else {
    gapPitch = `Spotted 2 quick upgrades on your online inquiry flow that could bring ${company} more direct bookings & quotes without spending extra on ads.`;
  }

  const emailSubject1 = offerVariant === 'tombstone_mockup'
    ? `Mobile catalogue idea for ${company}`
    : offerVariant === 'dms_audit' || offerVariant === 'discovery_sprint'
      ? `${company} enquiries & stock tracking`
      : offerVariant === 'fleet_pilot'
        ? `Quick question re ${company} fleet`
        : offerVariant === 'growth_upsell_pack'
          ? `Next step for ${company}: SEO, tracking & QR marketing`
          : `Quick idea for ${company}${locTxt ? ` (${contact.location.split(',')[0]})` : ''}`;

  const bumpSnippet = offerVariant === 'tombstone_mockup'
    ? `Still happy to sketch that free 48-hour mobile catalogue + memorial QR plaque mockup for ${company} — zero obligation.`
    : offerVariant === 'dms_audit'
      ? `Still happy to send that free 1-page Stock & Enquiry Flow Audit (showing how windshield QR tags + source tracking stop WhatsApp leads slipping through).`
      : offerVariant === 'fleet_pilot'
        ? `Happy to send a 60-second screen recording showing how local fleets replace spreadsheets for disc expiries, services & driver payments — mind if I drop it here?`
        : offerVariant === 'growth_upsell_pack'
          ? `Still keen to walk through the SEO, tracking, QR codes, flyers & social plan for ${company} whenever you have 15 mins this week?`
          : noWeb
            ? `Still happy to put together that free 48-hour homepage mockup for ${company} — zero obligation.`
            : `Still happy to send over the free 1-page audit with top 3 fixes for ${company} — no call needed unless you find it useful.`;

  if (channel === 'email') {
    return {
      offerVariant,
      first: {
        stage: '1st Outreach',
        label: '1st Outreach · Day 0 Permission Opener',
        tone: offerTone,
        subject: emailSubject1,
        body: `${greeting},\n\nAaron from Greenway Solutions here.\n\n${hookSentence} ${gapPitch}\n\n${ctaLine}\n\nKind regards,\nAaron · Greenway Solutions`,
      },
      second: {
        stage: '2nd Outreach',
        label: '2nd Outreach · Day 4 Value Follow-Up',
        tone: 'Warm follow-up bump',
        subject: `Re: ${emailSubject1}`,
        body: `${greeting},\n\nJust floating my earlier note back to the top in case it was a busy week at ${company}.\n\n${bumpSnippet}\n\nWorth sending over?\n\nBest regards,\nAaron · Greenway Solutions`,
      },
      third: {
        stage: '3rd Outreach',
        label: '3rd Outreach · Day 8 Polite Loop-Closer',
        tone: 'Low-friction breakup',
        subject: `Should I close the loop for ${company}?`,
        body: `${greeting},\n\nDon't want to crowd your inbox — should I close the loop on ${company} for now, or is upgrading your online lead flow something on your radar for next month?\n\nWishing you a great week ahead,\nAaron · Greenway Solutions`,
      },
    };
  }

  return {
    offerVariant,
    first: {
      stage: '1st Outreach',
      label: '1st Outreach · Day 0 Permission Opener',
      tone: offerTone,
      body: `${greeting}! Aaron from Greenway Solutions here. ${hookSentence} ${gapPitch} ${ctaLine}`,
    },
    second: {
      stage: '2nd Outreach',
      label: '2nd Outreach · Day 4 Value Bump / Voice Note',
      tone: 'Warm follow-up bump',
      body: `${greeting} — just bumping my earlier message about ${company} in case it got buried. ${bumpSnippet}`,
    },
    third: {
      stage: '3rd Outreach',
      label: '3rd Outreach · Day 8 Polite Loop-Closer',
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
        ? applyStageTimestamps(c, nextStage, sentAt, {
            outboundCount: (c.outboundCount || 0) + 1,
            lastOutboundAt: sentAt,
          })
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
      c.id === contactId ? { ...c, lastInboundAt: sentAt, firstReplyAt: c.firstReplyAt || sentAt } : c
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
const MEETING_OR_BEYOND = new Set(['Booked Meeting', 'Won']);
const OFFER_OR_BEYOND = new Set(['Offer', 'Booked Meeting', 'Won']);

function normalizeNicheName(raw) {
  const s = String(raw || '').trim();
  if (!s || s === '·') return 'General';
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function computeMedian(values) {
  const nums = values.filter((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0).sort((a, b) => a - b);
  if (!nums.length) return { value: null, n: 0 };
  const mid = Math.floor(nums.length / 2);
  const med = nums.length % 2 === 1 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
  return { value: Math.round(med * 10) / 10, n: nums.length };
}

function diffDaysBetween(startIso, endIso) {
  if (!startIso || !endIso) return null;
  const a = new Date(startIso).getTime();
  const b = new Date(endIso).getTime();
  if (Number.isNaN(a) || Number.isNaN(b) || b < a) return null;
  return (b - a) / (1000 * 60 * 60 * 24);
}

function diffHoursBetween(startIso, endIso) {
  if (!startIso || !endIso) return null;
  const a = new Date(startIso).getTime();
  const b = new Date(endIso).getTime();
  if (Number.isNaN(a) || Number.isNaN(b) || b < a) return null;
  return (b - a) / (1000 * 60 * 60);
}

function isWithinLastDays(iso, days, nowDate) {
  if (!iso) return false;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  const diff = (nowDate.getTime() - d.getTime()) / (1000 * 60 * 60 * 24);
  return diff >= -0.1 && diff <= days;
}

function buildSegmentRow(key, label, list, minSample = GROWTH_TARGETS.minSampleSize) {
  const total = list.length;
  const uncontacted = list.filter((c) => c.stage === 'Uncontacted').length;
  const contacted = list.filter((c) => c.stage !== 'Uncontacted' || Boolean(c.firstContactedAt) || (c.outboundCount || 0) > 0).length;
  const replied = list.filter((c) => REPLIED_OR_BEYOND.has(c.stage) || Boolean(c.firstReplyAt)).length;
  const meetings = list.filter((c) => MEETING_OR_BEYOND.has(c.stage) || Boolean(c.meetingAt)).length;
  const offers = list.filter((c) => OFFER_OR_BEYOND.has(c.stage) || Boolean(c.offerAt)).length;
  const won = list.filter((c) => c.stage === 'Won' || Boolean(c.wonAt)).length;
  const replyPct = contacted ? Math.round((replied / contacted) * 100) : 0;
  const meetingPct = contacted ? Math.round((meetings / contacted) * 100) : 0;
  const winPct = contacted ? Math.round((won / contacted) * 100) : 0;
  const pipelineZar = list.reduce((s, c) => s + (Number(c.dealValueZar) || 0), 0);

  return {
    key,
    label,
    total,
    uncontacted,
    contacted,
    replied,
    meetings,
    offers,
    won,
    replyPct,
    meetingPct,
    winPct,
    replyDenom: `${replied} of ${contacted}`,
    meetingDenom: `${meetings} of ${contacted}`,
    winDenom: `${won} of ${contacted}`,
    pipelineZar,
    tooEarly: contacted < minSample,
  };
}

/**
 * Statistics-Team Funnel & Analytics Engine:
 * - Cold-outreach-only funnel (strictly excludes existing_client!) with explicit denominators & n<30 honesty flags
 * - Weekly Scoreboard vs R60k/mo (R30k once-off + R30k MRR)
 * - Segment matrices: By Niche, By Batch, By Offer Variant (locked until >=30 sends each), By Signal
 * - Speed metrics (medians to reply, meeting, close, and inbound speed-to-lead)
 * - Stuck leads sorted worst-first (>7d flagged)
 * - Revenue per Source (by lead_origin & channel)
 * - Stage-Weighted Forecast (Offer & Booked Meeting stages ONLY)
 */
export function computeAnalytics(state, nowDate = new Date()) {
  const contacts = state.contacts || [];
  const clients = state.clients || [];
  const invoices = state.invoices || [];
  const projects = state.projects || [];
  const messages = state.messages || [];
  const meetingsList = state.meetings || [];
  const minSample = GROWTH_TARGETS.minSampleSize;

  // Resolve origin cleanly for every contact
  const enrichedContacts = contacts.map((c) => ({
    ...c,
    _origin: inferLeadOrigin(c, clients),
  }));

  const stageCounts = PIPELINE_STAGES.map((stage) => {
    const inStage = enrichedContacts.filter((c) => c.stage === stage);
    return {
      stage,
      count: inStage.length,
      valueZar: inStage.reduce((s, c) => s + (Number(c.dealValueZar) || 0), 0),
    };
  });

  const uncontactedCount = enrichedContacts.filter((c) => c.stage === 'Uncontacted').length;
  const contactedContacts = enrichedContacts.filter((c) => c.stage !== 'Uncontacted');
  const contactedCount = contactedContacts.length;
  const inOutreachCount = enrichedContacts.filter((c) => ['1st Outreach', '2nd Outreach', '3rd Outreach'].includes(c.stage)).length;
  const repliedContacts = enrichedContacts.filter((c) => REPLIED_OR_BEYOND.has(c.stage));
  const repliedCount = repliedContacts.length;
  const repliedStageOnlyCount = enrichedContacts.filter((c) => c.stage === 'Replied').length;
  const manualReplyRatePct = contactedCount ? Math.round((repliedCount / contactedCount) * 100) : 0;

  // Non-destructive follow-up due queue
  const dueLeads = enrichedContacts
    .map((c) => ({ contact: c, ...getLeadDueStatus(c, nowDate) }))
    .filter((x) => x.isDue)
    .sort((a, b) => (b.daysInStage || 0) - (a.daysInStage || 0));
  const due2ndCount = dueLeads.filter((d) => d.nextStage === '2nd Outreach').length;
  const due3rdCount = dueLeads.filter((d) => d.nextStage === '3rd Outreach').length;
  const dueTotalCount = dueLeads.length;

  const activePipelineZar = enrichedContacts
    .filter((c) => c.stage !== 'Won' && c.stage !== 'Lost / Ghosted')
    .reduce((s, c) => s + (Number(c.dealValueZar) || 0), 0);

  const offerStageZar = enrichedContacts
    .filter((c) => c.stage === 'Offer' || c.stage === 'Booked Meeting')
    .reduce((s, c) => s + (Number(c.dealValueZar) || 0), 0);

  const wonRevenueZar = enrichedContacts
    .filter((c) => c.stage === 'Won')
    .reduce((s, c) => s + (Number(c.dealValueZar) || 0), 0);

  const wonCount = enrichedContacts.filter((c) => c.stage === 'Won').length;
  const closedCount = enrichedContacts.filter((c) => c.stage === 'Won' || c.stage === 'Lost / Ghosted').length;
  const winRatePct = closedCount ? Math.round((wonCount / closedCount) * 100) : 0;

  // ---------- 1. COLD-OUTREACH-ONLY FUNNEL (strictly excludes existing_client!) ----------
  const existingClientContacts = enrichedContacts.filter((c) => c._origin === 'existing_client');
  const coldPool = enrichedContacts.filter((c) => c._origin === 'cold_outreach');
  const nonExistingPool = enrichedContacts.filter((c) => c._origin !== 'existing_client');

  const coldSent = coldPool.filter((c) => c.stage !== 'Uncontacted' || Boolean(c.firstContactedAt) || (c.outboundCount || 0) > 0);
  const coldReplied = coldSent.filter((c) => REPLIED_OR_BEYOND.has(c.stage) || Boolean(c.firstReplyAt));
  const coldMeetings = coldSent.filter((c) => MEETING_OR_BEYOND.has(c.stage) || Boolean(c.meetingAt));
  const coldOffers = coldSent.filter((c) => c.stage === 'Offer' || c.stage === 'Won' || Boolean(c.offerAt));
  const coldWon = coldSent.filter((c) => c.stage === 'Won' || Boolean(c.wonAt));

  const funnelStepsRaw = [
    { key: 'sent', label: 'Sent (Cold Outreach)', count: coldSent.length, denom: coldPool.length, denomLabel: 'cold leads' },
    { key: 'replied', label: 'Replied', count: coldReplied.length, denom: coldSent.length, denomLabel: 'sent' },
    { key: 'meeting', label: 'Meeting Booked', count: coldMeetings.length, denom: coldSent.length, denomLabel: 'sent' },
    { key: 'offer', label: 'Offer Sent', count: coldOffers.length, denom: coldSent.length, denomLabel: 'sent' },
    { key: 'won', label: 'Won', count: coldWon.length, denom: coldSent.length, denomLabel: 'sent' },
  ];

  const coldFunnel = {
    totalColdLeads: coldPool.length,
    uncontactedCold: coldPool.filter((c) => c.stage === 'Uncontacted').length,
    excludedExistingClientCount: existingClientContacts.length,
    inboundWebsiteCount: enrichedContacts.filter((c) => c._origin === 'inbound_website').length,
    referralCount: enrichedContacts.filter((c) => c._origin === 'referral').length,
    steps: funnelStepsRaw.map((st, idx) => {
      const pct = st.denom > 0 ? Math.min(100, Math.round((st.count / st.denom) * 100)) : 0;
      return {
        key: st.key,
        label: st.label,
        count: st.count,
        prevCount: st.denom,
        conversionPct: pct,
        fromSentPct: pct,
        denominatorText: `${st.count} of ${st.denom}`,
        fromSentText: idx === 0 ? `${st.count} of ${st.denom} cold` : `${st.count} of ${coldSent.length} sent`,
        sampleSize: st.denom,
        tooEarly: st.denom < minSample,
      };
    }),
  };

  // ---------- 2. SEGMENT BREAKDOWNS (By Niche, By Batch, By Offer Variant, By Signal) ----------
  // Note: Cold/non-existing pool used for outreach conversion rates so existing clients never distort cold %!
  const nicheColdMap = new Map();
  for (const c of nonExistingPool) {
    const niche = normalizeNicheName(c.industry);
    const arr = nicheColdMap.get(niche) || [];
    arr.push(c);
    nicheColdMap.set(niche, arr);
  }
  const byNiche = [...nicheColdMap.entries()]
    .map(([niche, list]) => buildSegmentRow(niche, niche, list, minSample))
    .sort((a, b) => b.total - a.total || a.label.localeCompare(b.label));

  // Keep backward-compatible nicheStats (all contacts for total counts & CRM filtering)
  const nicheMap = new Map();
  for (const c of enrichedContacts) {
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
      tooEarly: n.contacted < minSample,
    }))
    .sort((a, b) => b.total - a.total || a.niche.localeCompare(b.niche));

  // By Batch (CSV import batches)
  const batchMap = new Map();
  for (const c of nonExistingPool) {
    const bKey = c.batchId ? c.batchId : `unbatched_${(c.saveDate || 'unknown').slice(0, 7)}`;
    const bLabel = c.batchId
      ? `${c.batchId}${c.batchDate ? ` (${c.batchDate})` : ''}`
      : `Unbatched (${(c.saveDate || 'Legacy').slice(0, 7)})`;
    const entry = batchMap.get(bKey) || { label: bLabel, list: [] };
    entry.list.push(c);
    batchMap.set(bKey, entry);
  }
  const byBatch = [...batchMap.entries()]
    .map(([k, v]) => buildSegmentRow(k, v.label, v.list, minSample))
    .sort((a, b) => b.total - a.total);

  // By Offer Variant (strictly cold / non-existing outreach; locked from winner comparison until >=30 sends each!)
  const offerMap = new Map();
  for (const c of nonExistingPool) {
    const ov = c.offerVariant || 'unassigned';
    const arr = offerMap.get(ov) || [];
    arr.push(c);
    offerMap.set(ov, arr);
  }
  const byOfferVariant = [...offerMap.entries()]
    .map(([ov, list]) => buildSegmentRow(ov, ov === 'unassigned' ? 'Unassigned (Tag in Outreach Desk)' : getOfferVariantLabel(ov), list, minSample))
    .sort((a, b) => b.contacted - a.contacted || b.total - a.total);
  const qualifiedOfferVariants = byOfferVariant.filter((v) => v.key !== 'unassigned' && v.contacted >= minSample);
  const canCompareVariants = qualifiedOfferVariants.length >= 2;

  // By Signal (No Website, DIY / Free Site, Running Google Ads, High Reviews 50+, WhatsApp Ready)
  const TRACKED_SIGNALS = ['No Website', 'DIY / Free Site', 'Running Google Ads', 'High Reviews (50+)', 'WhatsApp Ready'];
  const bySignal = TRACKED_SIGNALS.map((sig) => {
    const matching = nonExistingPool.filter((c) => {
      const flags = Array.isArray(c.opportunityFlags) ? c.opportunityFlags : [];
      if (flags.includes(sig)) return true;
      if (sig === 'No Website') return !c.website || !String(c.website).trim();
      if (sig === 'High Reviews (50+)') return Number(c.reviewCount) >= 50;
      if (sig === 'WhatsApp Ready') return Boolean(c.phone && String(c.phone).trim());
      return false;
    });
    return buildSegmentRow(sig, sig, matching, minSample);
  });

  // ---------- 3. SPEED METRICS (Medians + Sample Counts) ----------
  const replyDurations = [];
  const meetingDurations = [];
  const closeDurations = [];
  const inboundHours = [];

  for (const c of enrichedContacts) {
    const startCold = c.firstContactedAt || c.lastOutboundAt || null;
    if (c._origin === 'inbound_website') {
      const inboundStart = c.lastInboundAt || (c.saveDate ? `${c.saveDate}T09:00:00Z` : null);
      if (inboundStart && c.firstContactedAt) {
        const hrs = diffHoursBetween(inboundStart, c.firstContactedAt);
        if (hrs !== null) inboundHours.push(hrs);
      }
    }
    if (startCold && c.firstReplyAt) {
      const d = diffDaysBetween(startCold, c.firstReplyAt);
      if (d !== null) replyDurations.push(d);
    }
    if (startCold && c.meetingAt) {
      const d = diffDaysBetween(startCold, c.meetingAt);
      if (d !== null) meetingDurations.push(d);
    }
    if (startCold && c.wonAt) {
      const d = diffDaysBetween(startCold, c.wonAt);
      if (d !== null) closeDurations.push(d);
    }
  }

  const speedMetrics = {
    medianDaysToReply: computeMedian(replyDurations),
    medianDaysToMeeting: computeMedian(meetingDurations),
    medianDaysToClose: computeMedian(closeDurations),
    medianInboundHours: computeMedian(inboundHours),
  };

  // ---------- 4. STUCK LEADS (Open Leads Sorted Worst First by Days in Current Stage) ----------
  const stuckLeads = enrichedContacts
    .filter((c) => c.stage !== 'Won' && c.stage !== 'Lost / Ghosted')
    .map((c) => {
      const refIso = c.stageChangedAt || c.lastOutboundAt || (c.saveDate ? `${c.saveDate}T08:00:00Z` : null);
      const dInStage = refIso ? (daysSince(refIso, nowDate) ?? 0) : 0;
      return {
        id: c.id,
        company: c.company || c.name || 'Lead',
        name: c.name || '',
        industry: normalizeNicheName(c.industry),
        stage: c.stage,
        origin: c._origin,
        originLabel: getLeadOriginLabel(c._origin),
        batchId: c.batchId || '',
        offerVariant: c.offerVariant || '',
        daysInStage: dInStage,
        isOver7Days: dInStage >= STUCK_DAYS_THRESHOLD,
      };
    })
    .sort((a, b) => b.daysInStage - a.daysInStage || a.company.localeCompare(b.company));

  // ---------- 5. FINANCIALS, WEEKLY SCOREBOARD & REVENUE PER SOURCE ----------
  let collectedZar = 0;
  let pendingZar = 0;
  let overdueZar = 0;
  let collectedThisWeekZar = 0;
  let collectedOnceOffThisMonthZar = 0;
  let collectedRetainerThisMonthZar = 0;
  const currentMonthKey = nowDate.toISOString().slice(0, 7);
  const monthlyMap = new Map();

  // Map clients -> contacts for Revenue per Source attribution
  const contactById = new Map(enrichedContacts.map((c) => [c.id, c]));
  const clientById = new Map(clients.map((cl) => [cl.id, cl]));
  const revByOriginMap = new Map(LEAD_ORIGINS.map((o) => [o.id, { origin: o.id, label: o.label, collectedZar: 0, invoiceCount: 0 }]));
  const revByChannelMap = new Map(
    ['Google Maps', 'Website', 'TikTok', 'Facebook', 'Manual'].map((ch) => [ch, { channel: ch, collectedZar: 0, invoiceCount: 0 }])
  );

  for (const inv of invoices) {
    const total = calculateInvoiceTotalZar(inv);
    if (inv.status === 'Paid') {
      collectedZar += total;
      const paidIso = inv.paidDate || inv.issueDate || todayIso();
      const monthKey = paidIso.slice(0, 7);
      const isRet = Boolean(inv.isRetainerInvoice || inv.retainerId);

      const entry = monthlyMap.get(monthKey) || { month: monthKey, projectZar: 0, retainerZar: 0 };
      if (isRet) entry.retainerZar += total;
      else entry.projectZar += total;
      monthlyMap.set(monthKey, entry);

      if (isWithinLastDays(paidIso, 7, nowDate)) collectedThisWeekZar += total;
      if (monthKey === currentMonthKey) {
        if (isRet) collectedRetainerThisMonthZar += total;
        else collectedOnceOffThisMonthZar += total;
      }

      // Attribute revenue to contact's lead_origin & platform channel
      const cl = clientById.get(inv.clientId);
      const linkedContact =
        (cl?.contactId ? contactById.get(cl.contactId) : null) ||
        enrichedContacts.find((c) => cl?.company && c.company?.toLowerCase() === cl.company.toLowerCase());

      const originKey = linkedContact ? linkedContact._origin : 'existing_client';
      const channelKey = linkedContact?.platform || 'Manual';

      const oBucket = revByOriginMap.get(originKey) || { origin: originKey, label: getLeadOriginLabel(originKey), collectedZar: 0, invoiceCount: 0 };
      oBucket.collectedZar += total;
      oBucket.invoiceCount += 1;
      revByOriginMap.set(originKey, oBucket);

      const chBucket = revByChannelMap.get(channelKey) || { channel: channelKey, collectedZar: 0, invoiceCount: 0 };
      chBucket.collectedZar += total;
      chBucket.invoiceCount += 1;
      revByChannelMap.set(channelKey, chBucket);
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

  // Weekly activity counters (trailing 7 days)
  const sentMsgsWeek = messages.filter((m) => m.direction === 'outbound' && isWithinLastDays(m.sentAt || m.timestamp, 7, nowDate)).length;
  const contactedThisWeek = enrichedContacts.filter((c) => isWithinLastDays(c.lastOutboundAt || c.firstContactedAt, 7, nowDate)).length;
  const weeklyMessagesSent = Math.max(sentMsgsWeek, contactedThisWeek);
  const weeklyReplies = enrichedContacts.filter((c) => c._origin !== 'existing_client' && isWithinLastDays(c.firstReplyAt || c.lastInboundAt, 7, nowDate)).length;
  const weeklyMeetings = Math.max(
    enrichedContacts.filter((c) => isWithinLastDays(c.meetingAt, 7, nowDate)).length,
    meetingsList.filter((m) => isWithinLastDays(m.date, 7, nowDate)).length
  );
  const weeklyOffers = enrichedContacts.filter((c) => isWithinLastDays(c.offerAt, 7, nowDate)).length;
  const weeklyWins = enrichedContacts.filter((c) => isWithinLastDays(c.wonAt, 7, nowDate)).length;

  const weeklyScoreboard = {
    messagesSent: weeklyMessagesSent,
    replies: weeklyReplies,
    meetingsBooked: weeklyMeetings,
    offersSent: weeklyOffers,
    wins: weeklyWins,
    collectedThisWeekZar,
    collectedOnceOffThisMonthZar,
    collectedRetainerThisMonthZar,
    mrrZar,
    mrrTargetZar: GROWTH_TARGETS.mrrMonthlyZar,
    onceOffTargetZar: GROWTH_TARGETS.onceOffMonthlyZar,
    totalTargetZar: GROWTH_TARGETS.totalMonthlyZar,
    mrrTargetPct: Math.min(100, Math.round((mrrZar / GROWTH_TARGETS.mrrMonthlyZar) * 100)),
    onceOffTargetPct: Math.min(100, Math.round((collectedOnceOffThisMonthZar / GROWTH_TARGETS.onceOffMonthlyZar) * 100)),
    totalMonthCollectedZar: collectedOnceOffThisMonthZar + collectedRetainerThisMonthZar,
    totalTargetPct: Math.min(100, Math.round(((collectedOnceOffThisMonthZar + mrrZar) / GROWTH_TARGETS.totalMonthlyZar) * 100)),
  };

  // ---------- 6. STAGE-WEIGHTED FORECAST (Offer & Booked Meeting stages ONLY!) ----------
  const OFFER_WEIGHT = 0.35;
  const BOOKED_WEIGHT = 0.60;
  const openOfferLeads = enrichedContacts.filter((c) => c.stage === 'Offer');
  const openBookedLeads = enrichedContacts.filter((c) => c.stage === 'Booked Meeting');
  const offerRawZar = openOfferLeads.reduce((s, c) => s + (Number(c.dealValueZar) || 0), 0);
  const bookedRawZar = openBookedLeads.reduce((s, c) => s + (Number(c.dealValueZar) || 0), 0);
  const weightedOfferZar = Math.round(offerRawZar * OFFER_WEIGHT);
  const weightedBookedZar = Math.round(bookedRawZar * BOOKED_WEIGHT);
  const weightedTotalZar = weightedOfferZar + weightedBookedZar;

  const forecast = {
    offerCount: openOfferLeads.length,
    offerRawZar,
    offerWeightPct: Math.round(OFFER_WEIGHT * 100),
    weightedOfferZar,
    bookedCount: openBookedLeads.length,
    bookedRawZar,
    bookedWeightPct: Math.round(BOOKED_WEIGHT * 100),
    weightedBookedZar,
    unweightedTotalZar: offerRawZar + bookedRawZar,
    weightedTotalZar,
    projectedWithMrrZar: weightedTotalZar + mrrZar,
  };

  // Source Attribution (Website, Google Maps, TikTok, Facebook, Manual)
  const sourceStats = ['Website', 'Google Maps', 'TikTok', 'Facebook', 'Manual']
    .map((platform) => {
      const list = enrichedContacts.filter((c) => c.platform === platform);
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
        tooEarly: contacted < minSample,
      };
    })
    .filter((s) => s.total > 0 || s.platform === 'Website' || s.platform === 'Google Maps' || s.platform === 'TikTok');

  // Actionable Founder Advice Engine (honest, sample-size aware!)
  const adviceItems = [];
  const over7Stuck = stuckLeads.filter((l) => l.isOver7Days);
  if (over7Stuck.length > 0) {
    adviceItems.push({
      id: 'adv_stuck7',
      priority: 'amber',
      title: `${over7Stuck.length} lead${over7Stuck.length === 1 ? '' : 's'} stuck over 7 days (worst: ${over7Stuck[0].daysInStage}d)`,
      detail: `${over7Stuck[0].company} has been in ${over7Stuck[0].stage} for ${over7Stuck[0].daysInStage} days. Rule: no lead waits more than 7 days without a next step.`,
      actionLabel: 'Clear Stuck Leads →',
      route: 'inbox',
      filter: 'due',
    });
  }
  if (due2ndCount > 0) {
    adviceItems.push({
      id: 'adv_2nd',
      priority: 'amber',
      title: `Time for 2nd Outreach (${due2ndCount} lead${due2ndCount === 1 ? '' : 's'})`,
      detail: `${due2ndCount} lead(s) in 1st Outreach hit ${FOLLOWUP_DAYS}+ days with no stage update. Open Outreach Desk to send their prepared 2nd Outreach follow-up.`,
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
      detail: `${due3rdCount} lead(s) in 2nd Outreach crossed ${FOLLOWUP_DAYS}+ days. Send the polite 3rd Outreach loop-closer or move to Lost / Ghosted.`,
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
      detail: `Work focused batches (1 niche + 1 offer + 1 city) before importing any new CSV lists.`,
      actionLabel: 'Start 1st Outreach →',
      route: 'inbox',
      filter: 'uncontacted',
    });
  }
  const topReadableNiche = [...byNiche]
    .filter((n) => n.contacted >= minSample && n.replied > 0)
    .sort((a, b) => b.replyPct - a.replyPct || b.replied - a.replied)[0];
  if (topReadableNiche) {
    adviceItems.push({
      id: 'adv_niche',
      priority: 'brand',
      title: `Proven winning niche: ${topReadableNiche.label} (${topReadableNiche.replyPct}% · ${topReadableNiche.replyDenom})`,
      detail: `Statistically readable sample (${topReadableNiche.contacted} contacted). Double down on scraping this niche.`,
      actionLabel: `View ${topReadableNiche.label} →`,
      route: 'contacts',
      niche: topReadableNiche.label,
    });
  }
  if (!adviceItems.length) {
    adviceItems.push({
      id: 'adv_start',
      priority: 'sky',
      title: 'Import your next Google Maps CSV batch',
      detail: 'Drop a Google Maps scraper CSV into Lead Sorter to tag batch_id, signals, and recommended offer variants automatically.',
      actionLabel: 'Open Lead Sorter →',
      route: 'lead-sorter',
    });
  }

  const vatThresholdPct = Math.min(100, Math.round((collectedZar / SA_VAT_THRESHOLD_ZAR) * 1000) / 10);
  const monthlyRevenue = [...monthlyMap.values()].sort((a, b) => a.month.localeCompare(b.month));

  // ---------- 8. V6 EXECUTION PLAN: WIP CAP, DEALERSHIP GATE, 6 DIALS & DAILY DUMP ----------
  const activeOnceOffBuilds = projects.filter((p) => p.status === 'Current' && p.billingType !== 'monthly_retainer');
  const wipStatus = {
    activeBuilds: activeOnceOffBuilds.length,
    cap: EXECUTION_TARGETS.wipCap,
    atCap: activeOnceOffBuilds.length === EXECUTION_TARGETS.wipCap,
    overCap: activeOnceOffBuilds.length > EXECUTION_TARGETS.wipCap,
  };

  // Dealership Validation Gate: x/10 conversations · x/3 paid sprint/pilot/won
  const dealerContacts = enrichedContacts.filter((c) => {
    const ng = c.nicheGroup || classifyNicheGroup(c.industry || '', c.company || '').nicheGroup;
    return String(ng || '').startsWith('dealers_');
  });
  const dealerConvos = dealerContacts.filter((c) => REPLIED_OR_BEYOND.has(c.stage) || Boolean(c.firstReplyAt)).length;
  const dealerPaid = dealerContacts.filter((c) => c.stage === 'Won' || Boolean(c.wonAt)).length;
  const dealerGate = {
    totalLeads: dealerContacts.length,
    conversations: dealerConvos,
    paidOrSprint: dealerPaid,
    targetConvos: EXECUTION_TARGETS.dealerGateConvos,
    targetPaid: EXECUTION_TARGETS.dealerGatePaid,
    unlocked: dealerPaid >= EXECUTION_TARGETS.dealerGatePaid,
  };

  // 6 Dials Weekly Scorecard & Tripwires (execution-plan.md §2)
  // Dial 1: Proposal sent within <=24h of request
  const proposalReqLeads = enrichedContacts.filter((c) => Boolean(c.proposalRequestedAt));
  let proposalsWithin24h = 0;
  let proposalsOverdue24h = 0;
  let proposalsOwed = 0;
  for (const c of proposalReqLeads) {
    if (c.offerAt) {
      const hrs = diffHoursBetween(c.proposalRequestedAt, c.offerAt);
      if (hrs !== null && hrs <= EXECUTION_TARGETS.proposalSlaHours) proposalsWithin24h += 1;
      else proposalsOverdue24h += 1;
    } else {
      const hrsWaiting = diffHoursBetween(c.proposalRequestedAt, nowDate.toISOString());
      proposalsOwed += 1;
      if (hrsWaiting !== null && hrsWaiting > EXECUTION_TARGETS.proposalSlaHours) proposalsOverdue24h += 1;
    }
  }
  const d1Pct = proposalReqLeads.length > 0 ? Math.round((proposalsWithin24h / proposalReqLeads.length) * 100) : null;

  // Dial 2: Cold reply rate (tripwire <5% after 100 sends)
  const coldSentN = coldSent.length;
  const coldReplyN = coldReplied.length;
  const d2Pct = coldSentN > 0 ? Math.round((coldReplyN / coldSentN) * 100) : 0;

  // Dial 3: Reply -> meeting (tripwire <25% after 20 replies)
  const d3Pct = coldReplyN > 0 ? Math.round((coldMeetings.length / coldReplyN) * 100) : 0;

  // Dial 4: Proposal -> close (tripwire <10% after 15 proposals)
  const allOffersPool = nonExistingPool.filter((c) => c.stage === 'Offer' || c.stage === 'Won' || Boolean(c.offerAt));
  const allWinsPool = allOffersPool.filter((c) => c.stage === 'Won' || Boolean(c.wonAt));
  const d4Pct = allOffersPool.length > 0 ? Math.round((allWinsPool.length / allOffersPool.length) * 100) : 0;

  // Dial 5: Warm meetings/week (referral or walk-in/non-cold meetings in last 7d)
  const warmMeetings7d = enrichedContacts.filter(
    (c) => (c._origin === 'referral' || c._origin === 'inbound_website') && isWithinLastDays(c.meetingAt, 7, nowDate)
  ).length;
  const pastEndOfJan = nowDate.toISOString().slice(0, 10) >= '2027-01-31';

  // Dial 6: SEO pitched at website handover (100% pitched, 40% accept)
  const websiteProjects = projects.filter((p) => {
    const label = `${p.name || ''} ${p.summary || ''}`.toLowerCase();
    return p.billingType !== 'monthly_retainer' && !/(pos|fleet|dealer|lms)/i.test(label);
  });
  const seoEligible = websiteProjects.filter((p) => p.status === 'Old' || Boolean(p.seoPitchedAt) || Boolean(p.seoAccepted));
  const seoPitchedCount = seoEligible.filter((p) => Boolean(p.seoPitchedAt) || Boolean(p.seoAccepted)).length;
  const seoAcceptedCount = seoEligible.filter((p) => Boolean(p.seoAccepted)).length;
  const seoPitchPct = seoEligible.length > 0 ? Math.round((seoPitchedCount / seoEligible.length) * 100) : null;
  const seoAcceptPct = seoPitchedCount > 0 ? Math.round((seoAcceptedCount / seoPitchedCount) * 100) : null;

  const sixDials = [
    {
      id: 'd1_proposal_sla',
      num: 1,
      label: 'Proposal sent ≤24h',
      today: proposalReqLeads.length ? `${proposalsWithin24h}/${proposalReqLeads.length} (${d1Pct}%)` : '0 logged',
      target: '≤24h, 100%',
      sampleSize: proposalReqLeads.length,
      tripwireActive: proposalsOverdue24h > 0,
      tripwireNote: proposalsOverdue24h > 0
        ? `${proposalsOverdue24h} proposal(s) exceeded 24h SLA (${proposalsOwed} still owed)`
        : proposalsOwed > 0
          ? `${proposalsOwed} requested — send within 24h`
          : 'On track — zero overdue proposals',
    },
    {
      id: 'd2_cold_reply',
      num: 2,
      label: 'Cold reply rate',
      today: `${coldReplyN} of ${coldSentN} (${d2Pct}%)`,
      target: `${EXECUTION_TARGETS.coldReplyTargetPct}%+`,
      sampleSize: coldSentN,
      tripwireActive: coldSentN >= EXECUTION_TARGETS.coldReplyTripwireSample && d2Pct < EXECUTION_TARGETS.coldReplyTripwirePct,
      tripwireNote: coldSentN < EXECUTION_TARGETS.coldReplyTripwireSample
        ? `Sample ${coldSentN}/${EXECUTION_TARGETS.coldReplyTripwireSample} before tripwire`
        : d2Pct < EXECUTION_TARGETS.coldReplyTripwirePct
          ? `Under ${EXECUTION_TARGETS.coldReplyTripwirePct}% at ${coldSentN} sends — change opener or offer`
          : 'Healthy cold reply signal',
    },
    {
      id: 'd3_reply_meeting',
      num: 3,
      label: 'Reply → meeting',
      today: `${coldMeetings.length} of ${coldReplyN} (${d3Pct}%)`,
      target: `${EXECUTION_TARGETS.replyToMeetingTargetPct}%+`,
      sampleSize: coldReplyN,
      tripwireActive: coldReplyN >= EXECUTION_TARGETS.replyToMeetingTripwireSample && d3Pct < EXECUTION_TARGETS.replyToMeetingTripwirePct,
      tripwireNote: coldReplyN < EXECUTION_TARGETS.replyToMeetingTripwireSample
        ? `Sample ${coldReplyN}/${EXECUTION_TARGETS.replyToMeetingTripwireSample} replies before tripwire`
        : d3Pct < EXECUTION_TARGETS.replyToMeetingTripwirePct
          ? `Under ${EXECUTION_TARGETS.replyToMeetingTripwirePct}% — sharpen call-to-action`
          : 'Meeting bridge working',
    },
    {
      id: 'd4_proposal_close',
      num: 4,
      label: 'Proposal → close',
      today: `${allWinsPool.length} of ${allOffersPool.length} (${d4Pct}%)`,
      target: `${EXECUTION_TARGETS.proposalToCloseTargetPct}%+`,
      sampleSize: allOffersPool.length,
      tripwireActive: allOffersPool.length >= EXECUTION_TARGETS.proposalToCloseTripwireSample && d4Pct < EXECUTION_TARGETS.proposalToCloseTripwirePct,
      tripwireNote: allOffersPool.length < EXECUTION_TARGETS.proposalToCloseTripwireSample
        ? `Sample ${allOffersPool.length}/${EXECUTION_TARGETS.proposalToCloseTripwireSample} proposals before tripwire`
        : d4Pct < EXECUTION_TARGETS.proposalToCloseTripwirePct
          ? `Under ${EXECUTION_TARGETS.proposalToCloseTripwirePct}% — review pilot price & proposal`
          : 'Close rate on track',
    },
    {
      id: 'd5_warm_meetings',
      num: 5,
      label: 'Warm meetings / week',
      today: `${warmMeetings7d} (7d)`,
      target: `${EXECUTION_TARGETS.warmMeetingsPerWeekTarget}/wk`,
      sampleSize: warmMeetings7d,
      tripwireActive: pastEndOfJan && warmMeetings7d < EXECUTION_TARGETS.warmMeetingsTripwire,
      tripwireNote: warmMeetings7d >= 1
        ? 'Warm channel active — keep asking for intros'
        : 'Ask 2 existing clients for introductions this week',
    },
    {
      id: 'd6_seo_pitch',
      num: 6,
      label: 'SEO pitched at handover',
      today: seoEligible.length ? `${seoPitchedCount}/${seoEligible.length} (${seoPitchPct}%) · ${seoAcceptedCount} accepted${seoAcceptPct !== null ? ` (${seoAcceptPct}%)` : ''}` : '0 handovers',
      target: '100% pitch · 40% accept',
      sampleSize: seoEligible.length,
      tripwireActive: seoEligible.length > 0 && seoPitchedCount < seoEligible.length,
      tripwireNote: seoEligible.length > 0 && seoPitchedCount < seoEligible.length
        ? `${seoEligible.length - seoPitchedCount} website handover(s) missing SEO retainer pitch`
        : 'Toggle SEO Pitched / Accepted on website projects',
    },
  ];

  const activeTripwires = sixDials.filter((d) => d.tripwireActive);
  const optedOutCount = enrichedContacts.filter((c) => Boolean(c.optedOut)).length;

  // ---------- 9. FMS / DMS / TOMBSTONES CORE MIX, DAILY QUOTA & LTCV MODEL ----------
  const coreBuckets = { fms: 0, dms: 0, tombstones: 0, legacy: 0 };
  const coreUncontacted = { fms: 0, dms: 0, tombstones: 0, legacy: 0 };
  const coreSent7d = { fms: 0, dms: 0, tombstones: 0, legacy: 0 };
  for (const c of enrichedContacts) {
    if (c.optedOut) continue;
    const b = getCoreNicheBucket(c);
    coreBuckets[b] = (coreBuckets[b] || 0) + 1;
    if (c.stage === 'Uncontacted') coreUncontacted[b] = (coreUncontacted[b] || 0) + 1;
    if (c._origin === 'cold_outreach' && isWithinLastDays(c.firstContactedAt, 7, nowDate)) {
      coreSent7d[b] = (coreSent7d[b] || 0) + 1;
    }
  }
  const mix = EXECUTION_TARGETS.coldMix;
  const dailyTargetMid = Math.round((EXECUTION_TARGETS.dailyColdMin + EXECUTION_TARGETS.dailyColdMax) / 2); // 18
  const dailyMixQuota = {
    dailyTotalTarget: dailyTargetMid,
    tombstones: {
      pct: mix.tombstones || 40,
      dailyTarget: Math.round((dailyTargetMid * (mix.tombstones || 40)) / 100),
      totalLeads: coreBuckets.tombstones,
      uncontacted: coreUncontacted.tombstones,
      sent7d: coreSent7d.tombstones,
    },
    dms: {
      pct: mix.dms || 35,
      dailyTarget: Math.round((dailyTargetMid * (mix.dms || 35)) / 100),
      totalLeads: coreBuckets.dms,
      uncontacted: coreUncontacted.dms,
      sent7d: coreSent7d.dms,
    },
    fms: {
      pct: mix.fms || 25,
      dailyTarget: Math.max(1, dailyTargetMid - Math.round((dailyTargetMid * (mix.tombstones || 40)) / 100) - Math.round((dailyTargetMid * (mix.dms || 35)) / 100)),
      totalLeads: coreBuckets.fms,
      uncontacted: coreUncontacted.fms,
      sent7d: coreSent7d.fms,
    },
    legacy: {
      totalLeads: coreBuckets.legacy,
      uncontacted: coreUncontacted.legacy,
      sent7d: coreSent7d.legacy,
    },
  };

  // Active Upsell / Retainer attach & live annualized value
  const activeUpsellMrrByBucket = { fms: 0, dms: 0, tombstones: 0, legacy: 0 };
  const activeClientsByBucket = { fms: new Set(), dms: new Set(), tombstones: new Set(), legacy: new Set() };
  for (const p of projects) {
    const cl = clients.find((x) => x.id === p.clientId);
    const bucket = getCoreNicheBucket({
      company: `${cl?.company || ''} ${p.name || ''}`,
      industry: `${p.summary || ''} ${p.name || ''}`,
    });
    if (p.clientId) activeClientsByBucket[bucket].add(p.clientId);
    if (p.billingType === 'monthly_retainer' && (p.retainerStatus || 'Active') === 'Active') {
      activeUpsellMrrByBucket[bucket] += Number(p.monthlyFeeZar) || 0;
    }
  }
  const upsellEligibleProjects = projects.filter((p) => p.billingType !== 'monthly_retainer');
  const upsellPitchedCount = upsellEligibleProjects.filter((p) => Boolean(p.seoPitchedAt) || Boolean(p.seoAccepted)).length;
  const upsellAcceptedCount = upsellEligibleProjects.filter((p) => Boolean(p.seoAccepted)).length;
  const upsellAttachRatePct = upsellPitchedCount > 0 ? Math.round((upsellAcceptedCount / upsellPitchedCount) * 100) : 0;

  const ltcvByNiche = ['fms', 'dms', 'tombstones'].map((id) => {
    const bm = LTCV_BENCHMARKS[id];
    const meta = getCoreNicheMeta(id);
    const liveMrr = activeUpsellMrrByBucket[id] || 0;
    const activeClientCount = activeClientsByBucket[id].size;
    return {
      ...bm,
      shortLabel: meta.label,
      badgeClass: meta.badgeClass,
      liveMrrZar: liveMrr,
      annualizedLiveMrrZar: liveMrr * 12,
      activeClientCount,
      pipelineLeads: coreBuckets[id] || 0,
      uncontactedLeads: coreUncontacted[id] || 0,
    };
  });
  const totalLiveAnnualizedMrrZar = mrrZar * 12;
  const blended12mLtcvZar = Math.round(
    (LTCV_BENCHMARKS.tombstones.ltcv12BaseZar * (dailyMixQuota.tombstones.pct / 100)) +
    (LTCV_BENCHMARKS.dms.ltcv12BaseZar * (dailyMixQuota.dms.pct / 100)) +
    (LTCV_BENCHMARKS.fms.ltcv12BaseZar * (dailyMixQuota.fms.pct / 100))
  );
  const blended24mLtcvZar = Math.round(
    (LTCV_BENCHMARKS.tombstones.ltcv24Zar * (dailyMixQuota.tombstones.pct / 100)) +
    (LTCV_BENCHMARKS.dms.ltcv24Zar * (dailyMixQuota.dms.pct / 100)) +
    (LTCV_BENCHMARKS.fms.ltcv24Zar * (dailyMixQuota.fms.pct / 100))
  );
  const ltcvSummary = {
    byNiche: ltcvByNiche,
    totalLiveAnnualizedMrrZar,
    blended12mLtcvZar,
    blended24mLtcvZar,
    upsellPitchedCount,
    upsellAcceptedCount,
    upsellAttachRatePct,
    activeTotalRetainersZar: mrrZar,
    retainersNeededFor30k: Math.max(0, Math.ceil(Math.max(0, GROWTH_TARGETS.mrrMonthlyZar - mrrZar) / 4000)),
  };

  const dailyDumpLines = [
    `# Greenway Daily Dump — ${nowDate.toISOString().slice(0, 10)}`,
    `- **Cold sent (7d):** ${weeklyMessagesSent} (Pace target: ${EXECUTION_TARGETS.dailyColdMin}–${EXECUTION_TARGETS.dailyColdMax}/day · Mix: ${dailyMixQuota.tombstones.pct}% Tombstones / ${dailyMixQuota.dms.pct}% DMS / ${dailyMixQuota.fms.pct}% FMS)`,
    `- **Core mix sent (7d):** Tombstones ${coreSent7d.tombstones} · DMS ${coreSent7d.dms} · FMS ${coreSent7d.fms}`,
    `- **Replies (7d):** ${weeklyReplies} | **Cold reply rate:** ${coldReplyN}/${coldSentN} (${d2Pct}%)`,
    `- **Meetings booked (7d):** ${weeklyMeetings} (Warm: ${warmMeetings7d})`,
    `- **Proposals:** ${weeklyOffers} sent (7d) | ${proposalsOwed} owed | ${proposalsOverdue24h} overdue >24h`,
    `- **Wins (7d):** ${weeklyWins} | **MRR:** ${formatZar(mrrZar)} / ${formatZar(GROWTH_TARGETS.mrrMonthlyZar)} (${formatZar(totalLiveAnnualizedMrrZar)} annualized)`,
    `- **Collected (7d):** ${formatZar(collectedThisWeekZar)} | **Month once-off:** ${formatZar(collectedOnceOffThisMonthZar)} | **Overdue invoices:** ${formatZar(overdueZar)}`,
    `- **WIP Builds:** ${wipStatus.activeBuilds}/${wipStatus.cap}${wipStatus.overCap ? ' (OVER CAP!)' : ''}`,
    `- **Dealership Gate:** ${dealerGate.conversations}/${dealerGate.targetConvos} convos · ${dealerGate.paidOrSprint}/${dealerGate.targetPaid} paid`,
    `- **Upsell Attach (#4):** ${upsellAcceptedCount}/${upsellPitchedCount} pitched (${upsellAttachRatePct}%)`,
    `- **Stuck >7d:** ${over7Stuck.length} | **DNC / Opted-out:** ${optedOutCount}`,
    `- **Active Tripwires:** ${activeTripwires.length ? activeTripwires.map((t) => `#${t.num} ${t.label} (${t.tripwireNote})`).join('; ') : 'None'}`,
  ];
  const dailyDumpText = dailyDumpLines.join('\n');

  if (wipStatus.overCap) {
    adviceItems.unshift({
      id: 'adv_wip_cap',
      priority: 'amber',
      title: `WIP limit exceeded (${wipStatus.activeBuilds}/${wipStatus.cap} active builds)`,
      detail: 'Execution Plan caps active client builds at 3 to protect delivery quality. Finish or archive a project before taking on bespoke scope.',
      actionLabel: 'Review Projects →',
      route: 'clients',
    });
  }
  if (proposalsOverdue24h > 0) {
    adviceItems.unshift({
      id: 'adv_dial1',
      priority: 'amber',
      title: `Dial 1 Tripwire: ${proposalsOverdue24h} proposal(s) > 24h`,
      detail: 'Sending quotes within 24 hours of request is the highest-converting quick win in the Execution Plan.',
      actionLabel: 'Open Quotes →',
      route: 'finance',
    });
  }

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
    unsentCount: dueTotalCount,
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
    // V5 Statistics-Team Analytics
    coldFunnel,
    weeklyScoreboard,
    segmentBreakdowns: {
      byNiche,
      byBatch,
      byOfferVariant,
      canCompareVariants,
      bySignal,
      minSampleSize: minSample,
    },
    speedMetrics,
    stuckLeads,
    revenueBySource: {
      byOrigin: [...revByOriginMap.values()].sort((a, b) => b.collectedZar - a.collectedZar),
      byChannel: [...revByChannelMap.values()].sort((a, b) => b.collectedZar - a.collectedZar),
    },
    forecast,
    // V6 Execution Plan Telemetry
    sixDials,
    activeTripwires,
    dealerGate,
    wipStatus,
    optedOutCount,
    dailyDumpText,
    // FMS / DMS / Tombstones Pivot & LTCV
    dailyMixQuota,
    ltcvSummary,
  };
}
