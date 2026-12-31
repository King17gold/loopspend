// Server-only Supabase access. Import this only from route handlers. over PostgREST. The service role key bypasses
// row level security, so it must never reach browser code, logs, or chat.
// When the env vars are absent every caller falls back to on-device records
// and the UI labels that honestly.

export function supabaseConfigured(): boolean {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:") return true;
    // Local development against a local Supabase stack only.
    return (
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    );
  } catch {
    return false;
  }
}

type SbInit = {
  method?: "GET" | "POST" | "PATCH";
  body?: unknown;
  prefer?: string;
};

// Calls PostgREST, e.g. sb("payouts?select=id&status=eq.claimed").
// Throws on network or HTTP errors; callers decide the honest fallback.
export async function sb<T>(path: string, init: SbInit = {}): Promise<T> {
  const base = (process.env.SUPABASE_URL as string).replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY as string;
  const res = await fetch(`${base}/rest/v1/${path}`, {
    method: init.method ?? "GET",
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      ...(init.prefer ? { Prefer: init.prefer } : {}),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    throw new Error(`Supabase request failed (${res.status})`);
  }
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

// Exact row count for a filtered table, using the Content-Range header.
export async function sbCount(path: string): Promise<number> {
  const base = (process.env.SUPABASE_URL as string).replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY as string;
  const res = await fetch(`${base}/rest/v1/${path}`, {
    method: "HEAD",
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      Prefer: "count=exact",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Supabase count failed (${res.status})`);
  const range = res.headers.get("content-range") ?? "";
  const total = Number(range.split("/")[1]);
  return Number.isFinite(total) ? total : 0;
}
