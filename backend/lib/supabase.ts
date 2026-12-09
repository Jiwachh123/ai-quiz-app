// Minimal Supabase REST (PostgREST) client. SERVER ONLY - uses the service role key.
// No npm package is needed.

function config() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in .env.local");
  }
  return { url: url.replace(/\/$/, ""), key };
}

export function isSupabaseConfigured(): boolean {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

async function request(method: string, table: string, query = "", body?: unknown, extra: Record<string, string> = {}) {
  const { url, key } = config();
  const res = await fetch(`${url}/rest/v1/${table}${query ? `?${query}` : ""}`, {
    method,
    headers: {
      apikey: key,
      // Old-style keys (start with "eyJ") are JWTs and go in Authorization too.
      // New-style secret keys (start with "sb_secret_") only go in the apikey header.
      ...(key.startsWith("eyJ") ? { Authorization: `Bearer ${key}` } : {}),
      "Content-Type": "application/json",
      Prefer: "return=representation",
      ...extra,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const text = await res.text();
  if (!res.ok) {
    const err = new Error(`Supabase ${method} ${table} failed: ${res.status} ${text}`) as Error & { code?: string };
    try {
      err.code = JSON.parse(text).code;
    } catch {}
    throw err;
  }
  return text ? JSON.parse(text) : [];
}

// query example: "email=eq.a@b.com&select=*"
export const dbSelect = <T = any>(table: string, query = ""): Promise<T[]> => request("GET", table, query);
export const dbInsert = <T = any>(table: string, row: object | object[]): Promise<T[]> => request("POST", table, "", row);
export const dbUpdate = <T = any>(table: string, query: string, patch: object): Promise<T[]> =>
  request("PATCH", table, query, patch);
export const dbUpsert = <T = any>(table: string, row: object | object[], onConflict: string): Promise<T[]> =>
  request("POST", `${table}`, `on_conflict=${onConflict}`, row, { Prefer: "resolution=merge-duplicates,return=representation" });

export const eq = (v: string) => `eq.${encodeURIComponent(v)}`;
export const dbDelete = <T = any>(table: string, query: string): Promise<T[]> => request("DELETE", table, query);
