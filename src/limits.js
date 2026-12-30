// Attempt counters kept in the database (used for sign-in, forms and checkout).
export const ip = req => req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for') || 'local';
export async function hit(env, key, max, win) {
  const now = Date.now(); let r = await env.DB.prepare('SELECT n, until FROM fails WHERE k=?').bind(key).first();
  if (!r || r.until < now) r = { n: 0, until: now + win };
  r.n++; await env.DB.prepare('INSERT OR REPLACE INTO fails (k, n, until) VALUES (?, ?, ?)').bind(key, r.n, r.until).run();
  return r.n > max;
}
export const blocked = async (env, key, max) => { const r = await env.DB.prepare('SELECT n, until FROM fails WHERE k=?').bind(key).first(); return !!(r && r.until > Date.now() && r.n >= max); };
