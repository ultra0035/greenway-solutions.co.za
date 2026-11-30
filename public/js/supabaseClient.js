// Zero-Dependency Supabase REST Client (PostgREST over fetch)
// Connects Greenway Solutions BOS directly to your production Supabase PostgreSQL database.

function cleanUrl(url) {
  return String(url || '').trim().replace(/\/+$/, '');
}

function buildHeaders(anonKey) {
  return {
    apikey: anonKey,
    Authorization: `Bearer ${anonKey}`,
    'Content-Type': 'application/json',
    Prefer: 'resolution=merge-duplicates,return=minimal',
  };
}

export async function testSupabaseConnection(url, anonKey) {
  const base = cleanUrl(url);
  if (!base || !anonKey) {
    return { ok: false, message: 'Enter both your Supabase Project URL and Anon Key.' };
  }
  try {
    const res = await fetch(`${base}/rest/v1/bos_workspace_snapshot?select=id,updated_at&limit=1`, {
      method: 'GET',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
      },
    });
    if (!res.ok) {
      const txt = await res.text();
      return {
        ok: false,
        message: res.status === 404
          ? 'Connected to Supabase, but tables are not created yet. Run supabase/schema.sql in Supabase SQL Editor first.'
          : `Supabase responded ${res.status}: ${txt.slice(0, 140)}`,
      };
    }
    return { ok: true, message: 'Connected to Supabase production database!' };
  } catch (err) {
    return { ok: false, message: `Network error: ${err.message}` };
  }
}

export async function loadWorkspaceFromSupabase(url, anonKey) {
  const base = cleanUrl(url);
  if (!base || !anonKey) return null;
  try {
    const res = await fetch(`${base}/rest/v1/bos_workspace_snapshot?id=eq.founder-main&select=state,updated_at`, {
      method: 'GET',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
      },
    });
    if (!res.ok) return null;
    const rows = await res.json();
    if (Array.isArray(rows) && rows[0]?.state && Array.isArray(rows[0].state.contacts)) {
      return rows[0].state;
    }
    return null;
  } catch {
    return null;
  }
}

export async function saveWorkspaceToSupabase(url, anonKey, state) {
  const base = cleanUrl(url);
  if (!base || !anonKey) return { ok: false };

  // Strip local-only previewDataUrls & keep credentials out of remote JSON payload
  const sanitized = {
    ...state,
    supabase: {
      url: '',
      anonKey: '',
      connected: true,
      lastSyncedAt: new Date().toISOString(),
    },
    leadSorterQueue: (state.leadSorterQueue || []).map((q) => ({ ...q, previewDataUrl: null })),
  };

  try {
    const res = await fetch(`${base}/rest/v1/bos_workspace_snapshot?on_conflict=id`, {
      method: 'POST',
      headers: buildHeaders(anonKey),
      body: JSON.stringify({
        id: 'founder-main',
        state: sanitized,
        updated_at: new Date().toISOString(),
      }),
    });
    return { ok: res.ok };
  } catch {
    return { ok: false };
  }
}

export async function triggerSupabaseFourDayRpc(url, anonKey) {
  const base = cleanUrl(url);
  if (!base || !anonKey) return { ok: false };
  try {
    const res = await fetch(`${base}/rest/v1/rpc/run_four_day_followup_check`, {
      method: 'POST',
      headers: buildHeaders(anonKey),
      body: '{}',
    });
    if (!res.ok) return { ok: false };
    const count = await res.json();
    return { ok: true, count: Number(count) || 0 };
  } catch {
    return { ok: false };
  }
}
