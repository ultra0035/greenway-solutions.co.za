// Public Website Inquiry & Client Project Brief Capture -> Auto-Saves to Supabase CRM + Local State Fallback
// Handles POST /api/inquiries for both /contact ("quote") and /project-brief ("project_brief").

import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

function normalizeSaPhone(phone) {
  const raw = String(phone || '').trim();
  if (!raw) return '';
  const digits = raw.replace(/[^\d+]/g, '');
  const clean = digits.startsWith('00') ? `+${digits.slice(2)}` : digits;
  if (/^0\d{9}$/.test(clean)) {
    const b = clean.slice(1);
    return `+27 ${b.slice(0, 2)} ${b.slice(2, 5)} ${b.slice(5)}`;
  }
  if (/^\+27\d{9}$/.test(clean)) {
    const b = clean.slice(3);
    return `+27 ${b.slice(0, 2)} ${b.slice(2, 5)} ${b.slice(5)}`;
  }
  if (/^27\d{9}$/.test(clean)) {
    const b = clean.slice(2);
    return `+27 ${b.slice(0, 2)} ${b.slice(2, 5)} ${b.slice(5)}`;
  }
  return raw;
}

function getSupabaseCreds() {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const anonKey = (
    process.env.SUPABASE_ANON_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ''
  ).trim();
  return { url, anonKey };
}

async function sbPost(url, anonKey, table, row) {
  const headers = {
    apikey: anonKey,
    'Content-Type': 'application/json',
    Prefer: 'return=representation',
  };
  if (String(anonKey || '').startsWith('eyJ')) {
    headers.Authorization = `Bearer ${anonKey}`;
  }
  const res = await fetch(`${url}/rest/v1/${table}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(row),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Supabase ${table} ${res.status}: ${text.slice(0, 220)}`);
  }
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function persistToLocalDisk(contact, logItem) {
  try {
    const dataDir = process.env.VERCEL ? '/tmp/greenway-bos-data' : path.join(process.cwd(), 'data');
    const stateFile = path.join(dataDir, 'bos-state.json');
    await fs.mkdir(dataDir, { recursive: true });
    let state = null;
    try {
      const raw = await fs.readFile(stateFile, 'utf8');
      state = JSON.parse(raw);
    } catch {
      state = {
        version: 3,
        contacts: [],
        messages: [],
        meetings: [],
        clients: [],
        projects: [],
        invoices: [],
        quotes: [],
        leadSorterQueue: [],
        automationLog: [],
      };
    }
    state.contacts = [contact, ...(Array.isArray(state.contacts) ? state.contacts : [])];
    state.automationLog = [logItem, ...(Array.isArray(state.automationLog) ? state.automationLog : [])].slice(0, 40);
    await fs.writeFile(stateFile, JSON.stringify(state, null, 2), 'utf8');
    return true;
  } catch {
    return false;
  }
}

export default async function handler(req, res) {
  if (req.method === 'GET') {
    return res.status(200).json({ status: 'ready', endpoint: '/api/inquiries' });
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const type = body.type === 'project_brief' ? 'project_brief' : 'quote';
    const name = String(body.name || '').trim();
    const company = String(body.company || '').trim() || name;
    const email = String(body.email || '').trim();
    const phone = normalizeSaPhone(body.phone || '');
    const website = String(body.website || '').trim();
    const location = String(body.location || '').trim();
    const industry = String(body.industry || '').trim() || 'Website Inquiry';
    const situation = String(body.situation || '').trim();
    const packageInterest = String(body.packageInterest || '').trim();
    const goals = String(body.goals || body.message || '').trim();

    if (!name || !email) {
      return res.status(400).json({ ok: false, error: 'Please provide your name and email address.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ ok: false, error: 'Please enter a valid email address.' });
    }
    if (type === 'quote' && !goals) {
      return res.status(400).json({ ok: false, error: 'Please tell us briefly what the website should help your business do.' });
    }

    const nowIso = new Date().toISOString();
    const saveDate = nowIso.slice(0, 10);
    const id = crypto.randomUUID();

    // Build structured notes for the founder's CRM
    const summaryParts = [];
    if (type === 'project_brief') {
      summaryParts.push('SOURCE: Client Project Brief (greenway-solutions.co.za/project-brief)');
      if (packageInterest) summaryParts.push(`Package Tier: ${packageInterest}`);
      if (body.businessSummary) summaryParts.push(`Business Overview: ${String(body.businessSummary).trim()}`);
      if (body.targetAudience) summaryParts.push(`Target Customers: ${String(body.targetAudience).trim()}`);
      if (body.websiteGoal) summaryParts.push(`Primary Goal: ${String(body.websiteGoal).trim()}`);
      if (Array.isArray(body.pagesNeeded) && body.pagesNeeded.length) {
        summaryParts.push(`Pages Needed: ${body.pagesNeeded.join(', ')}`);
      }
      if (body.brandStyle) summaryParts.push(`Brand & Visual Direction: ${String(body.brandStyle).trim()}`);
      if (body.hasLogo) summaryParts.push(`Logo / Assets: ${String(body.hasLogo).trim()}`);
      if (body.inspirationUrls) summaryParts.push(`Inspiration Links: ${String(body.inspirationUrls).trim()}`);
      if (body.timeline) summaryParts.push(`Target Timeline: ${String(body.timeline).trim()}`);
      if (body.extraNotes) summaryParts.push(`Extra Notes: ${String(body.extraNotes).trim()}`);
    } else {
      summaryParts.push('SOURCE: Website Quote Request (greenway-solutions.co.za/contact)');
      if (situation) summaryParts.push(`Situation: ${situation}`);
      if (packageInterest) summaryParts.push(`Package Interest: ${packageInterest}`);
      if (goals) summaryParts.push(`Project Goals: ${goals}`);
    }

    const fullSummary = summaryParts.join('\n');
    const flags = ['Website Inquiry'];
    if (type === 'project_brief') flags.push('Full Project Brief');
    if (packageInterest) flags.push(packageInterest);
    if (!website) flags.push('No Website');
    if (phone) flags.push('WhatsApp Ready');

    const crmContact = {
      id,
      name,
      company,
      industry,
      platform: 'Website',
      handle: type === 'project_brief' ? 'project-brief' : 'quote-form',
      phone,
      secondaryPhone: '',
      email,
      website,
      location,
      rating: 0,
      reviewCount: 0,
      businessHours: '',
      googleMapsUrl: '',
      reviewSnippet: '',
      likes: 0,
      followers: 0,
      extractedInfo: fullSummary,
      opportunityFlags: [...new Set(flags)],
      heatScore: 'Hot',
      saveDate,
      stage: 'Uncontacted',
      stageChangedAt: nowIso,
      dealValueZar: 0,
      outboundCount: 0,
      lastOutboundAt: null,
      lastInboundAt: nowIso,
      notes: fullSummary,
    };

    const logItem = {
      id: crypto.randomUUID(),
      timestamp: nowIso,
      text: `Inbound ${type === 'project_brief' ? 'Project Brief' : 'Quote Request'} from ${company} (${name}) — saved to Uncontacted.`,
    };

    let savedToSupabase = false;
    let supabaseWarning = '';
    const { url, anonKey } = getSupabaseCreds();

    if (url && anonKey) {
      const fullRow = {
        id,
        name,
        company,
        industry,
        platform: 'Website',
        handle: crmContact.handle,
        phone,
        secondary_phone: '',
        tiktok_handle: '',
        facebook_handle: '',
        email,
        website,
        location,
        rating: 0,
        review_count: 0,
        business_hours: '',
        google_maps_url: '',
        review_snippet: '',
        likes: 0,
        followers: 0,
        extracted_info: fullSummary,
        opportunity_flags: crmContact.opportunityFlags,
        heat_score: 'Hot',
        save_date: saveDate,
        stage: 'Uncontacted',
        stage_changed_at: nowIso,
        deal_value_zar: 0,
        outbound_count: 0,
        last_inbound_at: nowIso,
        notes: fullSummary,
      };

      try {
        await sbPost(url, anonKey, 'contacts', fullRow);
        savedToSupabase = true;
      } catch (err1) {
        // Fallback 1: If DB platform constraint doesn't include 'Website' yet, save with platform='Manual'
        try {
          await sbPost(url, anonKey, 'contacts', { ...fullRow, platform: 'Manual' });
          savedToSupabase = true;
        } catch (err2) {
          // Fallback 2: Older schema without V4 location/rating/Uncontacted columns
          try {
            const legacyRow = {
              id,
              name,
              company,
              industry,
              platform: 'Manual',
              handle: crmContact.handle,
              phone,
              email,
              website,
              extracted_info: fullSummary,
              opportunity_flags: crmContact.opportunityFlags,
              heat_score: 'Hot',
              save_date: saveDate,
              stage: '1st Outreach',
              deal_value_zar: 0,
              outbound_count: 0,
              notes: fullSummary,
            };
            await sbPost(url, anonKey, 'contacts', legacyRow);
            savedToSupabase = true;
          } catch (err3) {
            supabaseWarning = err3?.message || err2?.message || err1?.message || 'Supabase write skipped';
          }
        }
      }

      if (savedToSupabase) {
        try {
          await sbPost(url, anonKey, 'activity_log', {
            id: logItem.id,
            message: logItem.text,
            created_at: nowIso,
          });
        } catch {
          // Non-fatal
        }
      }
    }

    // Also persist locally when not on Vercel (or as tmp backup)
    await persistToLocalDisk(crmContact, logItem);

    return res.status(200).json({
      ok: true,
      id,
      type,
      savedToSupabase,
      warning: supabaseWarning || undefined,
      contact: crmContact,
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || 'Failed to save inquiry' });
  }
}
