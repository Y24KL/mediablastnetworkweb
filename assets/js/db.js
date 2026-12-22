// The public side of the database: a short list of functions, nothing else is open to visitors.
const cfg = () => window.MB_CONFIG || {};
export async function rpc(fn, body = {}, { keepalive = false, timeout = 15_000 } = {}) {
  const { SUPABASE_URL: url, SUPABASE_ANON_KEY: key } = cfg();
  if (!url || !key) throw Object.assign(new Error('not configured'), { missing: true });
  const res = await fetch(`${url}/rest/v1/rpc/${fn}`, { method: 'POST', keepalive, headers: { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${key}` }, body: JSON.stringify(body), ...(keepalive ? {} : { signal: AbortSignal.timeout(timeout) }) });
  const text = await res.text(), data = text ? JSON.parse(text) : null;
  // `shown` marks messages written for visitors in setup.sql. Anything else stays internal.
  if (!res.ok) throw Object.assign(new Error(data?.message || String(res.status)), { missing: res.status === 404, shown: data?.code === 'P0001' });
  return data;
}
