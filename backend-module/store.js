import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';

/** In memory, optionally saved to a file. For tests and local work only. */
export function memoryStore({ file } = {}) {
  let data = {};
  const ready = file ? fs.readFile(file, 'utf8').then((t) => { data = JSON.parse(t); }, () => {}) : Promise.resolve();
  let saving = Promise.resolve();
  const save = () => { if (file) saving = saving.then(() => fs.writeFile(file, JSON.stringify(data))); return saving; };
  const t = (n) => (data[n] ||= []);
  const copy = (r) => (r ? structuredClone(r) : null);
  return {
    kind: 'memory',
    async list(table, { eq = {}, q, search = [], order = 'created_at', asc = false, limit = 50, offset = 0 } = {}) {
      await ready;
      const s = q?.toLowerCase();
      const hits = t(table).filter((r) => Object.entries(eq).every(([k, v]) => r[k] === v) && (!s || search.some((k) => String(r[k] ?? '').toLowerCase().includes(s))));
      hits.sort((a, b) => String(a[order] ?? '').localeCompare(String(b[order] ?? '')) * (asc ? 1 : -1));
      return { rows: hits.slice(offset, offset + limit).map(copy), total: hits.length };
    },
    async get(table, id) { await ready; return copy(t(table).find((r) => r.id === id)); },
    async insert(table, row) {
      await ready;
      const unique = { subscribers: 'email', payments: 'reference' }[table];
      if (unique && t(table).some((r) => r[unique] === row[unique])) throw Object.assign(new Error('duplicate'), { code: 'duplicate' });
      const now = new Date().toISOString();
      const full = { id: randomUUID(), created_at: now, updated_at: now, ...row };
      if (table === 'invoices') full.number = `INV-${String(t(table).length + 1).padStart(5, '0')}`;
      t(table).push(full); await save(); return copy(full);
    },
    /** `where` makes the change conditional, so two callers cannot both win. */
    async update(table, id, patch, where = {}) {
      await ready;
      const r = t(table).find((x) => x.id === id && Object.entries(where).every(([k, v]) => x[k] === v));
      if (!r) return null;
      Object.assign(r, patch, { updated_at: new Date().toISOString() }); await save(); return copy(r);
    },
    async remove(table, id) { await ready; const i = t(table).findIndex((r) => r.id === id); if (i < 0) return false; t(table).splice(i, 1); await save(); return true; },
    async bump(campaign_id, kind) {
      await ready;
      const day = new Date().toISOString().slice(0, 10);
      let r = t('campaign_stats').find((x) => x.campaign_id === campaign_id && x.day === day);
      if (!r) t('campaign_stats').push(r = { campaign_id, day, impressions: 0, clicks: 0 });
      r[kind]++; await save();
    },
  };
}

/** Supabase over its REST API. The key is a server secret: never send it to a browser. */
export function supabaseStore({ url, key, fetch: f = fetch }) {
  const base = `${url.replace(/\/$/, '')}/rest/v1/`;
  const headers = { apikey: key, 'Content-Type': 'application/json', ...(key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}) };
  async function call(path, { method = 'GET', body, prefer } = {}) {
    const res = await f(base + path, { method, headers: { ...headers, ...(prefer ? { Prefer: prefer } : {}) }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(15_000) });
    if (!res.ok) {
      const info = await res.json().catch(() => ({}));
      const code = { 23505: 'duplicate', 23503: 'in_use' }[info.code];
      throw Object.assign(new Error(`database ${res.status} ${info.code || ''}`), { code });
    }
    const txt = await res.text();
    return { data: txt ? JSON.parse(txt) : null, total: Number((res.headers.get('content-range') || '').split('/')[1]) || 0 };
  }
  const eqs = (o) => Object.entries(o).map(([k, v]) => `${k}=eq.${encodeURIComponent(v)}`);
  return {
    kind: 'supabase',
    async list(table, { eq = {}, q, search = [], order = 'created_at', asc = false, limit = 50, offset = 0 } = {}) {
      const p = ['select=*', ...eqs(eq), `order=${order}.${asc ? 'asc' : 'desc'}.nullslast`, `limit=${limit}`, `offset=${offset}`];
      const s = q?.replace(/[,()*%\\":]/g, ' ').trim(); // characters with meaning in a PostgREST filter
      if (s && search.length) p.push('or=' + encodeURIComponent(`(${search.map((c) => `${c}.ilike.*${s}*`).join(',')})`));
      const { data, total } = await call(`${table}?${p.join('&')}`, { prefer: 'count=exact' });
      return { rows: data || [], total };
    },
    async get(table, id) { return (await call(`${table}?select=*&id=eq.${encodeURIComponent(id)}&limit=1`)).data[0] || null; },
    async insert(table, row) { return (await call(table, { method: 'POST', body: row, prefer: 'return=representation' })).data[0]; },
    async update(table, id, patch, where = {}) { return (await call(`${table}?${eqs({ id, ...where }).join('&')}`, { method: 'PATCH', body: patch, prefer: 'return=representation' })).data[0] || null; },
    async remove(table, id) { return (await call(`${table}?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE', prefer: 'return=representation' })).data.length > 0; },
    async bump(campaign_id, kind) { await call('rpc/bump_campaign', { method: 'POST', body: { p_campaign: campaign_id, p_kind: kind } }); },
  };
}

export async function all(store, table, opt = {}) {
  const out = [];
  for (let offset = 0; ; offset += 500) {
    const { rows } = await store.list(table, { ...opt, limit: 500, offset });
    out.push(...rows);
    if (rows.length < 500) return out;
  }
}
