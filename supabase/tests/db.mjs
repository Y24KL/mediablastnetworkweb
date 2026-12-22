// Starts a throwaway Postgres and PostgREST with the setup applied. Needs both programs:
//   PG_BIN=/usr/lib/postgresql/16/bin POSTGREST=/path/to/postgrest node --test supabase/tests/setup.test.mjs
import { execFileSync, spawn } from 'node:child_process'; import { mkdtempSync, readFileSync, writeFileSync, rmSync, chownSync } from 'node:fs'; import { createHmac } from 'node:crypto'; import { tmpdir, userInfo } from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), BIN = process.env.PG_BIN || '/usr/lib/postgresql/16/bin', REST = process.env.POSTGREST || 'postgrest', SECRET = 'a-test-secret-that-is-long-enough-to-use';
export const setup = (email = 'owner@example.com') => readFileSync(path.join(here, '../setup.sql'), 'utf8').replace('PUT-YOUR-EMAIL-HERE', email);
export const OWNER = '00000000-0000-0000-0000-00000000000a', STRANGER = '00000000-0000-0000-0000-00000000000b';
const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
export const jwt = (role, sub, email) => { const h = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ role, sub, email, exp: Math.floor(Date.now() / 1000) + 3600 })}`; return `${h}.${createHmac('sha256', SECRET).update(h).digest('base64url')}`; };
export async function startDb({ before = '', port = 5400 + Math.floor(Math.random() * 400), run = true } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'mbn-')), root = userInfo().uid === 0, who = root ? { uid: Number(execFileSync('id', ['-u', 'postgres'])), gid: Number(execFileSync('id', ['-g', 'postgres'])) } : {};
  if (root) chownSync(dir, who.uid, who.gid);
  const pg = (cmd, args) => execFileSync(path.join(BIN, cmd), args, { ...who, cwd: dir, stdio: 'ignore' });
  pg('initdb', ['-D', `${dir}/d`, '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--locale=C.UTF-8']);
  pg('pg_ctl', ['-D', `${dir}/d`, '-l', `${dir}/log`, '-o', `-p ${port} -k ${dir} -c listen_addresses=127.0.0.1 -c fsync=off`, '-w', 'start']);
  const sql = (text) => execFileSync('psql', ['-h', '127.0.0.1', '-p', String(port), '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-qAt'], { input: text, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
  sql(readFileSync(path.join(here, 'stub.sql'), 'utf8')); if (before) sql(before); if (run) sql(setup());
  const url = `http://127.0.0.1:${port + 3000}`; writeFileSync(`${dir}/c`, `db-uri = "postgres://authenticator@127.0.0.1:${port}/postgres"\ndb-schemas = "public"\ndb-anon-role = "anon"\njwt-secret = "${SECRET}"\nserver-port = ${port + 3000}\nserver-host = "127.0.0.1"\n`);
  const rest = spawn(REST, [`${dir}/c`], { stdio: 'ignore' });
  for (let i = 0; i < 100; i++) { try { const r = await fetch(url); if (r.ok) break; } catch { /* starting */ } await new Promise((r) => setTimeout(r, 60)); }
  const call = async (token, p, { method = 'GET', body, headers = {} } = {}) => { const r = await fetch(`${url}/${p}`, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': 'application/json', Prefer: 'return=representation', 'User-Agent': 'Mozilla/5.0', ...headers }, body: body && JSON.stringify(body) }), t = await r.text(); return { status: r.status, body: t ? JSON.parse(t) : null }; };
  return { sql, url, call, rpc: (f, body = {}, token, headers) => call(token, `rpc/${f}`, { method: 'POST', body, headers }), owner: jwt('authenticated', OWNER, 'owner@example.com'), stranger: jwt('authenticated', STRANGER, 'stranger@example.com'),
    stop: () => { rest.kill(); pg('pg_ctl', ['-D', `${dir}/d`, '-m', 'immediate', 'stop']); rmSync(dir, { recursive: true, force: true }); } };
}
