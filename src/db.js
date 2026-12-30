import { SEED } from './seed.js';
import { rid } from './util.js';
import { runUpgrades } from './upgrade.js';
const TABLES = [
  `CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT, role TEXT NOT NULL, pass_hash TEXT NOT NULL, salt TEXT NOT NULL, disabled INTEGER DEFAULT 0, created INTEGER, last_login INTEGER)`,
  `CREATE TABLE IF NOT EXISTS resets (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, token_hash TEXT NOT NULL, expires INTEGER NOT NULL, used INTEGER DEFAULT 0, created INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS docs (id TEXT PRIMARY KEY, kind TEXT NOT NULL, sort INTEGER DEFAULT 0, draft TEXT, live TEXT, del INTEGER DEFAULT 0, created INTEGER, updated INTEGER, by TEXT)`,
  `CREATE TABLE IF NOT EXISTS versions (id TEXT PRIMARY KEY, doc_id TEXT NOT NULL, data TEXT, at INTEGER, by TEXT, note TEXT)`,
  `CREATE INDEX IF NOT EXISTS versions_doc ON versions (doc_id, at)`,
  `CREATE TABLE IF NOT EXISTS media (id TEXT PRIMARY KEY, name TEXT, mime TEXT, size INTEGER, alt TEXT, data TEXT, created INTEGER, by TEXT)`,
  `CREATE TABLE IF NOT EXISTS enquiries (id TEXT PRIMARY KEY, name TEXT, email TEXT, phone TEXT, product TEXT, kind TEXT, subject TEXT, message TEXT, status TEXT DEFAULT 'new', created INTEGER, ip TEXT)`,
  `CREATE TABLE IF NOT EXISTS repairs (code TEXT PRIMARY KEY, name TEXT, phone TEXT, email TEXT, device TEXT, issue TEXT, status TEXT DEFAULT 'received', public_note TEXT, internal_note TEXT, created INTEGER, updated INTEGER)`,
  `CREATE TABLE IF NOT EXISTS fails (k TEXT PRIMARY KEY, n INTEGER, until INTEGER)`,
  `CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT)`,
  `CREATE TABLE IF NOT EXISTS sellers (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT, phone TEXT, pass_hash TEXT NOT NULL, salt TEXT NOT NULL, disabled INTEGER DEFAULT 0, created INTEGER, last_login INTEGER)`,
  `CREATE TABLE IF NOT EXISTS shop_items (id TEXT PRIMARY KEY, seller_id TEXT, title TEXT, cat TEXT, brand TEXT, cond TEXT, price INTEGER, qty INTEGER, descr TEXT, specs TEXT, images TEXT, status TEXT, featured INTEGER DEFAULT 0, created INTEGER, updated INTEGER)`,
  `CREATE INDEX IF NOT EXISTS shop_items_s ON shop_items (status, cat)`,
  `CREATE TABLE IF NOT EXISTS orders (code TEXT PRIMARY KEY, status TEXT, method TEXT, ref TEXT, subtotal INTEGER, delivery INTEGER, total INTEGER, name TEXT, email TEXT, phone TEXT, address TEXT, city TEXT, state TEXT, note TEXT, items TEXT, created INTEGER, paid_at INTEGER, updated INTEGER, ip TEXT, admin_note TEXT, taken INTEGER DEFAULT 0)`
];
let done = false;
export async function ensureSchema(env) {
  if (done) return;
  for (const t of TABLES) await env.DB.prepare(t).run();
  const n = await env.DB.prepare('SELECT COUNT(*) AS c FROM docs').first();
  if (!n || !n.c) { const now = Date.now(); for (const [id, sort, data] of SEED) { const j = JSON.stringify(data); await env.DB.prepare('INSERT INTO docs (id, kind, sort, draft, live, del, created, updated, by) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)').bind(id, id.split(':').slice(0, 2).join(':'), sort, j, j, now, now, 'system').run(); } }
  await runUpgrades(env);
  done = true;
}
export const parse = s => { try { return JSON.parse(s); } catch (e) { return null; } };
// Everything the public site needs, in one query. preview = true uses unpublished drafts.
export async function loadSite(env, preview) {
  const rows = (await env.DB.prepare('SELECT id, kind, sort, draft, live, del FROM docs ORDER BY sort, created').all()).results || [];
  const s = { cfg: {}, page: {}, items: {}, custom: [] };
  for (const r of rows) {
    const raw = preview ? (r.del ? null : r.draft) : r.live; if (!raw) continue; const d = parse(raw); if (!d) continue;
    if (r.id.startsWith('cfg:')) s.cfg[r.id.slice(4)] = d;
    else if (r.id.startsWith('page:custom:')) s.custom.push({ id: r.id, ...d });
    else if (r.id.startsWith('page:')) s.page[r.id.slice(5)] = d;
    else if (r.id.startsWith('item:')) { const t = r.id.split(':')[1]; (s.items[t] = s.items[t] || []).push({ id: r.id, ...d }); }
  }
  return s;
}
export const newId = kind => kind + ':' + rid('').replace(/[^A-Za-z0-9]/g, '').slice(0, 8).toLowerCase();
