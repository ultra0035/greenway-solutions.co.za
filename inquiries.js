// Public Website Lead Capture -> Auto-Saves to Supabase CRM + Meetings Calendar + Local State Fallback
// Handles POST /api/inquiries for:
//   - "audit"         : Free One-Page Audit (/#audit) -> Contacts CRM (Uncontacted, tagged "audit")
//   - "booking"       : Book a Free 20-Min Call (/#book-call or /contact) -> Contacts CRM (Booked Meeting) + Meetings Calendar
//   - "quote"         : Classic Quote Request
//   - "project_brief" : 5-Step Project Brief
//   - "signup"        : Landing Page Sign-Up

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

function resolveBookingDate(preferredDay) {
  const label = String(preferredDay || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(label)) return label;
  const offsetMap = {
    Tomorrow: 1,
    'In 2 Days': 2,
    'This Week': 3,
    'Next Week': 7,
  };
  const days = offsetMap[label] ?? 1;
  const dt = new Date(Date.now() + days * 86400000);
  return dt.toISOString().slice(0, 10);
}

function resolveBookingTime(preferredTime) {
  const raw = String(preferredTime || '11:00').trim();
  const match = raw.match(/(\d{1,2}:\d{2})/);
  return match ? match[1].padStart(5, '0') : '11:00';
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

async function persistToLocalDisk(contact, logItem, meetingItem = null) {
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
        version: 4,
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
    if (meetingItem) {
      state.meetings = [meetingItem, ...(Array.isArray(state.meetings) ? state.meetings : [])];
    }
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
    const allowedTypes = new Set(['audit', 'booking', 'project_brief', 'signup', 'quote']);
    const type = allowedTypes.has(body.type) ? body.type : 'quote';

    const name = String(body.name || '').trim();
    const company = String(body.company || body.business || '').trim() || name;
    const email = String(body.email || '').trim();
    const phone = normalizeSaPhone(body.phone || body.whatsapp || '');
    const website = String(body.website || body.link || '').trim();
    const location = String(body.location || '').trim();
    const situation = String(body.situation || '').trim();
    const packageInterest = String(body.packageInterest || body.need || '').trim();
    const preferredDay = String(body.preferredDay || body.day || '').trim();
    const preferredTime = String(body.preferredTime || body.time || '').trim();
    const goals = String(body.goals || body.message || '').trim();

    const defaultIndustryMap = {
      audit: 'Free Audit Request',
      booking: '20-Min Call Booking',
      signup: 'Website Sign-Up',
      project_brief: 'Project Brief',
      quote: 'Website Inquiry',
    };
    const industry = String(body.industry || '').trim() || defaultIndustryMap[type];

    // Validation rules tailored to each public form
    if (!name) {
      return res.status(400).json({ ok: false, error: 'Please enter your name.' });
    }
    if (type === 'audit') {
      if (!phone) {
        return res.status(400).json({ ok: false, error: 'Please enter your WhatsApp number so Aaron can send your audit.' });
      }
      if (!website) {
        return res.status(400).json({ ok: false, error: 'Please paste your Facebook page or website link.' });
      }
    } else if (type === 'booking') {
      if (!phone) {
        return res.status(400).json({ ok: false, error: 'Please enter your WhatsApp number so Aaron can confirm your call.' });
      }
    } else {
      if (!email) {
        return res.status(400).json({ ok: false, error: 'Please provide your name and email address.' });
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({ ok: false, error: 'Please enter a valid email address.' });
      }
      if (type === 'quote' && !goals) {
        return res.status(400).json({ ok: false, error: 'Please tell us briefly what the website should help your business do.' });
      }
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ ok: false, error: 'Please enter a valid email address.' });
    }

    const nowIso = new Date().toISOString();
    const saveDate = nowIso.slice(0, 10);
    const id = crypto.randomUUID();

    // Build structured notes for the founder's CRM
    const summaryParts = [];
    if (type === 'audit') {
      summaryParts.push('SOURCE: Free One-Page Audit (greenway-solutions.co.za/#audit)');
      summaryParts.push('Tag: audit');
      if (company) summaryParts.push(`Business: ${company}`);
      if (website) summaryParts.push(`Page / Website to Audit: ${website}`);
      if (phone) summaryParts.push(`WhatsApp: ${phone}`);
    } else if (type === 'booking') {
      summaryParts.push('SOURCE: Free 20-Min Call Booking (greenway-solutions.co.za/#book-call)');
      if (preferredDay || preferredTime) {
        summaryParts.push(`Requested Slot: ${[preferredDay, preferredTime].filter(Boolean).join(' · ')}`);
      }
      if (packageInterest) summaryParts.push(`Looking to Build: ${packageInterest}`);
      if (phone) summaryParts.push(`WhatsApp: ${phone}`);
      if (goals) summaryParts.push(`Notes: ${goals}`);
    } else if (type === 'project_brief') {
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
    } else if (type === 'signup') {
      summaryParts.push('SOURCE: Landing Page Sign-Up (greenway-solutions.co.za/#signup)');
      if (body.interest) summaryParts.push(`Interest: ${String(body.interest).trim()}`);
      if (goals) summaryParts.push(`Note: ${goals}`);
    } else {
      summaryParts.push('SOURCE: Website Quote Request (greenway-solutions.co.za/contact)');
      if (situation) summaryParts.push(`Situation: ${situation}`);
      if (packageInterest) summaryParts.push(`Package Interest: ${packageInterest}`);
      if (goals) summaryParts.push(`Project Goals: ${goals}`);
    }

    const fullSummary = summaryParts.join('\n');
    const flags = ['Website Inquiry'];
    if (type === 'audit') flags.push('audit', 'Free 1-Page Audit');
    if (type === 'booking') flags.push('20-Min Call Booked');
    if (type === 'project_brief') flags.push('Full Project Brief');
    if (type === 'signup') flags.push('Free Audit Sign-Up');
    if (packageInterest) flags.push(packageInterest);
    if (!website && type !== 'booking') flags.push('No Website');
    if (phone) flags.push('WhatsApp Ready');

    const handleMap = {
      audit: 'free-audit',
      booking: 'call-booking',
      project_brief: 'project-brief',
      signup: 'landing-signup',
      quote: 'quote-form',
    };

    const initialStage = type === 'booking' ? 'Booked Meeting' : 'Uncontacted';

    const crmContact = {
      id,
      name,
      company,
      industry,
      platform: 'Website',
      handle: handleMap[type] || 'quote-form',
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
      stage: initialStage,
      stageChangedAt: nowIso,
      dealValueZar: 0,
      outboundCount: 0,
      lastOutboundAt: null,
      lastInboundAt: nowIso,
      leadOrigin: 'inbound_website',
      batchId: '',
      batchDate: null,
      offerVariant: type === 'audit' ? 'audit_free' : '',
      firstContactedAt: null,
      firstReplyAt: nowIso,
      meetingAt: type === 'booking' ? nowIso : null,
      offerAt: null,
      wonAt: null,
      lostAt: null,
      lostReason: '',
      notes: fullSummary,
    };

    // If this is a 20-min call booking, also schedule a meeting on the in-app Meetings Calendar
    let meetingItem = null;
    if (type === 'booking') {
      const mDate = resolveBookingDate(preferredDay);
      const mTime = resolveBookingTime(preferredTime);
      meetingItem = {
        id: crypto.randomUUID(),
        contactId: id,
        title: `20-Min Intro Call — ${company}`,
        date: mDate,
        time: mTime,
        durationMin: 20,
        channel: 'WhatsApp / Call',
        link: '',
        notes: [
          `Booked via greenway-solutions.co.za`,
          preferredDay ? `Preferred Day: ${preferredDay}` : '',
          preferredTime ? `Preferred Time: ${preferredTime}` : '',
          packageInterest ? `Need: ${packageInterest}` : '',
          phone ? `WhatsApp: ${phone}` : '',
        ].filter(Boolean).join('\n'),
        status: 'Scheduled',
      };
    }

    const logLabelMap = {
      audit: 'Free 1-Page Audit Request (tag: audit)',
      booking: `20-Min Call Booking (${preferredDay || 'Upcoming'} ${preferredTime || ''})`.trim(),
      project_brief: 'Project Brief',
      signup: 'Landing Sign-Up',
      quote: 'Quote Request',
    };

    const logItem = {
      id: crypto.randomUUID(),
      timestamp: nowIso,
      text: `Inbound ${logLabelMap[type]} from ${company} (${name}) — saved to ${initialStage}.`,
    };

    let savedToSupabase = false;
    let meetingSavedToSupabase = false;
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
        stage: initialStage,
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
              stage: type === 'booking' ? 'Booked Meeting' : '1st Outreach',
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

      if (savedToSupabase && meetingItem) {
        try {
          await sbPost(url, anonKey, 'meetings', {
            id: meetingItem.id,
            contact_id: id,
            title: meetingItem.title,
            meeting_date: meetingItem.date,
            meeting_time: meetingItem.time,
            duration_min: meetingItem.durationMin,
            channel: meetingItem.channel,
            link: meetingItem.link,
            notes: meetingItem.notes,
            status: meetingItem.status,
          });
          meetingSavedToSupabase = true;
        } catch {
          // Non-fatal
        }
      }

      if (savedToSupabase) {
        try {
          await sbPost(url, anonKey, 'activity_logs', {
            id: logItem.id,
            text: logItem.text,
            created_at: nowIso,
          });
        } catch {
          // Non-fatal
        }
      }
    }

    // Also persist locally when not on Vercel (or as tmp backup)
    await persistToLocalDisk(crmContact, logItem, meetingItem);

    return res.status(200).json({
      ok: true,
      id,
      type,
      savedToSupabase,
      meetingSavedToSupabase,
      warning: supabaseWarning || undefined,
      contact: crmContact,
      meeting: meetingItem || undefined,
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || 'Failed to save inquiry' });
  }
}
