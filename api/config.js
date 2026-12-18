// Public client configuration for both the Greenway Solutions public website (direct contact links)
// and the private /admin backend (multi-device Supabase auto-connect).
// NEVER exposes server secrets like OPENAI_API_KEY or ADMIN_PASSCODE.

export default async function handler(req, res) {
  const supabaseUrl = (
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    ''
  ).trim().replace(/\/+$/, '');
  const supabaseAnonKey = (
    process.env.SUPABASE_ANON_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ''
  ).trim();

  let companyPhone = (process.env.COMPANY_PHONE || '').trim();
  let companyEmail = (process.env.COMPANY_EMAIL || '').trim();
  let companyWhatsapp = (process.env.COMPANY_WHATSAPP || '').trim();
  let companyCity = (process.env.COMPANY_CITY || 'South Africa').trim();

  // Pull live contact phone/email from Supabase company_settings if env overrides aren't set
  if (supabaseUrl && supabaseAnonKey && (!companyPhone || !companyEmail)) {
    try {
      const headers = { apikey: supabaseAnonKey, Accept: 'application/json' };
      if (supabaseAnonKey.startsWith('eyJ')) headers.Authorization = `Bearer ${supabaseAnonKey}`;
      const r = await fetch(`${supabaseUrl}/rest/v1/company_settings?id=eq.default&select=phone,email,address`, {
        headers,
      });
      if (r.ok) {
        const rows = await r.json();
        const co = rows?.[0];
        if (co) {
          if (!companyPhone && co.phone) companyPhone = String(co.phone).trim();
          if (!companyEmail && co.email) companyEmail = String(co.email).trim();
          if (co.address && companyCity === 'South Africa') companyCity = String(co.address).trim();
        }
      }
    } catch {
      // Non-fatal fallback
    }
  }

  if (!companyWhatsapp && companyPhone) {
    companyWhatsapp = companyPhone;
  }

  res.status(200).json({
    supabaseConfigured: Boolean(supabaseUrl && supabaseAnonKey),
    supabaseUrl,
    supabaseAnonKey,
    publicContact: {
      companyName: 'Greenway Solutions',
      tagline: 'Bringing ideas to life',
      phone: companyPhone || '+27 67 000 0000',
      whatsapp: companyWhatsapp || companyPhone || '+27 67 000 0000',
      email: companyEmail || 'info@greenwaysolutions.co.za',
      city: companyCity || 'South Africa',
      configured: Boolean(companyPhone || companyEmail),
    },
  });
}
