import { J, bad, DAY, rid, low, str, esc, randCode, okPw, newSalt, hashPw, sha256, signToken, readToken, sendMail } from './util.js';
import { SCHEMAS, kindOf, schemaOf, clean } from './schema.js';
import { ensureSchema, parse, loadSite, newId } from './db.js';
import { layout, pages } from './render.js';

const ROLES = ['owner', 'admin', 'editor'];
const REPAIR_STATUS = ['received', 'diagnosing', 'awaiting', 'repairing', 'ready', 'collected'];
const REPAIR_LABEL = { received: 'Received', diagnosing: 'Diagnosing', awaiting: 'Waiting for your approval', repairing: 'Being repaired', ready: 'Ready for collection', collected: 'Collected' };
const MEDIA_MAX = 700 * 1024;
const MIMES = { 'image/png': 1, 'image/jpeg': 1, 'image/webp': 1, 'image/gif': 1 };
const ip = req => req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for') || 'local';
const html = (b, s = 200, h = {}) => new Response(b, { status: s, headers: { 'content-type': 'text/html; charset=utf-8', ...h } });
const cookie = (v, secs) => 'sw=' + v + '; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=' + secs;
const email = e => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e || '');

// Counts attempts per key inside a time window. Returns true when the limit is passed.
async function hit(env, key, max, win) {
  const now = Date.now(); let r = await env.DB.prepare('SELECT n, until FROM fails WHERE k=?').bind(key).first();
  if (!r || r.until < now) r = { n: 0, until: now + win };
  r.n++; await env.DB.prepare('INSERT OR REPLACE INTO fails (k, n, until) VALUES (?, ?, ?)').bind(key, r.n, r.until).run();
  return r.n > max;
}
const blocked = async (env, key, max) => { const r = await env.DB.prepare('SELECT n, until FROM fails WHERE k=?').bind(key).first(); return !!(r && r.until > Date.now() && r.n >= max); };

async function who(env, req) {
  const m = /(?:^|;\s*)sw=([^;]+)/.exec(req.headers.get('cookie') || ''); if (!m) return null;
  const c = await readToken(env, m[1]); if (!c || !c.uid) return null;
  const u = await env.DB.prepare('SELECT id, email, name, role, disabled FROM users WHERE id=?').bind(c.uid).first();
  return u && !u.disabled ? u : null;
}
const canPublish = u => u.role === 'owner' || u.role === 'admin';

export default {
  async fetch(req, env, ctx) {
    try { await ensureSchema(env); return await route(req, env, ctx); }
    catch (e) { console.log('ERR', e && e.stack || e); return new URL(req.url).pathname.startsWith('/api/') ? bad('Something went wrong on our side. Please try again.', 500) : html('<h1>Something went wrong</h1><p>Please try again shortly.</p>', 500); }
  }
};

export async function route(req, env) {
  const url = new URL(req.url), p = url.pathname.replace(/\/+$/, '') || '/', m = req.method;
  if (p.startsWith('/api/')) return api(req, env, url, p, m);
  if (url.pathname === '/admin') return Response.redirect(url.origin + '/admin/', 302);
  if (url.pathname.startsWith('/admin/')) return env.ASSETS.fetch(req);
  if (p.startsWith('/media/')) return media(env, p.slice(7));
  if (p.startsWith('/brand/')) return env.ASSETS.fetch(req);
  if (p === '/robots.txt') return new Response('User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /api/\nSitemap: ' + url.origin + '/sitemap.xml\n', { headers: { 'content-type': 'text/plain' } });
  if (p === '/sitemap.xml') {
    const s = await loadSite(env, false), paths = ['/', '/services', '/book', '/products', '/projects', '/learn', '/about', '/contact', '/repairs'].concat(s.custom.map(c => '/p/' + c.slug));
    return new Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + paths.map(x => '<url><loc>' + esc(url.origin + (x === '/' ? '' : x)) + '</loc></url>').join('') + '</urlset>', { headers: { 'content-type': 'application/xml' } });
  }
  if (m !== 'GET' && m !== 'HEAD') return new Response('Method not allowed', { status: 405 });
  let preview = false;
  if (url.searchParams.get('preview') === '1') { if (await who(env, req)) preview = true; else return Response.redirect(url.origin + '/admin/', 302); }
  const s = await loadSite(env, preview), o = { origin: url.origin, preview };
  let pg, status = 200;
  const key = p === '/' ? 'home' : p.slice(1);
  if (['home', 'services', 'products', 'projects', 'learn', 'about', 'repairs'].includes(key)) pg = pages[key](s, o);
  else if (key === 'book') pg = pages.book(s, { ...o, service: url.searchParams.get('service') || '' });
  else if (key === 'contact') pg = pages.contact(s, { ...o, topic: url.searchParams.get('topic') || '' });
  else if (key === 'track') {
    const code = str(url.searchParams.get('code'), 20).toUpperCase().trim(), phone = str(url.searchParams.get('phone'), 30).replace(/\s/g, ''); let job = null;
    if (code && phone) {
      if (await blocked(env, 'track:' + ip(req), 15)) return html('<h1>Too many tries</h1><p>Please wait a few minutes.</p>', 429);
      await hit(env, 'track:' + ip(req), 15, 10 * 60000);
      const r = await env.DB.prepare('SELECT * FROM repairs WHERE code=?').bind(code).first(); if (r && String(r.phone).replace(/\s/g, '') === phone) job = r;
    }
    pg = pages.track(s, { ...o, code, phone, job, searched: !!(code && phone) });
  }
  else if (p.startsWith('/p/')) { const c = s.custom.find(x => x.slug === p.slice(3)); if (c) pg = pages.custom(s, { ...o, page: c }); }
  if (!pg) { pg = pages.notFound(); status = 404; }
  let out = layout(s, { ...pg, ...o });
  if (preview) out = out.replace(/href="(\/(?!admin|media)[^"#?]*)"/g, (a, h) => 'href="' + h + '?preview=1"');
  return html(out, status, { 'cache-control': preview || key === 'track' ? 'no-store' : 'public, max-age=30' });
}

async function media(env, id) {
  const r = await env.DB.prepare('SELECT mime, data FROM media WHERE id=?').bind(id.replace(/[^A-Za-z0-9_-]/g, '')).first();
  if (!r) return new Response('Not found', { status: 404 });
  const bin = Uint8Array.from(atob(r.data), c => c.charCodeAt(0));
  return new Response(bin, { headers: { 'content-type': r.mime, 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } });
}

async function body(req) { try { return await req.json(); } catch (e) { return {}; } }

async function api(req, env, url, p, m) {
  const A = p.slice(5);
  // ---- public ----
  if (A === 'contact' && m === 'POST') return contact(req, env);
  if (A === 'book' && m === 'POST') return bookService(req, env);
  if (A === 'repair' && m === 'POST') return bookRepair(req, env);
  if (A === 'auth/state' && m === 'GET') { const n = await env.DB.prepare('SELECT COUNT(*) c FROM users').first(); return J({ needsSetup: !n.c, mail: !!(env.RESEND_API_KEY && env.MAIL_FROM) }); }
  if (A.startsWith('auth/')) return auth(req, env, A.slice(5), m);
  // ---- admin ----
  if (!A.startsWith('admin/')) return bad('Not found', 404);
  const u = await who(env, req); if (!u) return bad('Please sign in.', 401);
  if (m !== 'GET' && req.headers.get('x-sw') !== '1') return bad('Blocked.', 403);
  return admin(req, env, url, A.slice(6), m, u);
}

async function auth(req, env, a, m) {
  const b = m === 'POST' ? await body(req) : {};
  if (a === 'setup' && m === 'POST') {
    const n = await env.DB.prepare('SELECT COUNT(*) c FROM users').first(); if (n.c) return bad('Setup is already done. Please sign in.', 409);
    if (!env.SETUP_CODE || b.code !== env.SETUP_CODE) return bad('That setup code is not right.', 403);
    const e = low(b.email); if (!email(e)) return bad('Enter a valid email.'); if (!okPw(b.password)) return bad('Password must be 8 to 100 characters.');
    const salt = newSalt(), id = rid('u_');
    await env.DB.prepare('INSERT INTO users (id,email,name,role,pass_hash,salt,created) VALUES (?,?,?,?,?,?,?)').bind(id, e, str(b.name, 80) || 'Owner', 'owner', await hashPw(b.password, salt), salt, Date.now()).run();
    return J({ ok: true }, 200, { 'set-cookie': cookie(await signToken(env, { uid: id }), 7 * 86400) });
  }
  if (a === 'login' && m === 'POST') {
    const e = low(b.email), k1 = 'login:' + e, k2 = 'loginip:' + ip(req);
    if (await blocked(env, k1, 8) || await blocked(env, k2, 30)) return bad('Too many attempts. Wait 15 minutes and try again.', 429);
    const u = await env.DB.prepare('SELECT * FROM users WHERE email=?').bind(e).first();
    if (!u || u.disabled || (await hashPw(String(b.password || ''), u.salt)) !== u.pass_hash) { await hit(env, k1, 8, 15 * 60000); await hit(env, k2, 30, 15 * 60000); return bad('Wrong email or password.', 401); }
    await env.DB.prepare('DELETE FROM fails WHERE k=?').bind(k1).run();
    await env.DB.prepare('UPDATE users SET last_login=? WHERE id=?').bind(Date.now(), u.id).run();
    return J({ ok: true, user: { email: u.email, name: u.name, role: u.role } }, 200, { 'set-cookie': cookie(await signToken(env, { uid: u.id }), 7 * 86400) });
  }
  if (a === 'logout' && m === 'POST') return J({ ok: true }, 200, { 'set-cookie': cookie('', 0) });
  if (a === 'forgot' && m === 'POST') {
    const e = low(b.email), neutral = J({ ok: true, message: 'If that email has an account, a reset link is on its way.' });
    if (await hit(env, 'forgot:' + ip(req), 5, 3600000)) return neutral;
    const u = email(e) && await env.DB.prepare('SELECT id, name FROM users WHERE email=? AND disabled=0').bind(e).first();
    if (u) {
      const tok = rid('') + rid(''), origin = new URL(req.url).origin;
      await env.DB.prepare('INSERT INTO resets (id,user_id,token_hash,expires,created) VALUES (?,?,?,?,?)').bind(rid('r_'), u.id, await sha256(tok), Date.now() + 3600000, Date.now()).run();
      await sendMail(env, e, 'Reset your Subwares dashboard password', 'Hello ' + (u.name || '') + ',\n\nUse this link within one hour to choose a new password:\n' + origin + '/admin/#reset=' + tok + '\n\nIf you did not ask for this, ignore this email.');
    }
    return neutral;
  }
  if (a === 'reset' && m === 'POST') {
    if (!okPw(b.password)) return bad('Password must be 8 to 100 characters.');
    const r = await env.DB.prepare('SELECT * FROM resets WHERE token_hash=? AND used=0 AND expires>?').bind(await sha256(String(b.token || '')), Date.now()).first();
    if (!r) return bad('This reset link is invalid or has expired.', 400);
    const salt = newSalt();
    await env.DB.prepare('UPDATE users SET pass_hash=?, salt=? WHERE id=?').bind(await hashPw(b.password, salt), salt, r.user_id).run();
    await env.DB.prepare('UPDATE resets SET used=1 WHERE id=?').bind(r.id).run();
    return J({ ok: true });
  }
  return bad('Not found', 404);
}

async function notifyTo(env) { const d = await env.DB.prepare("SELECT draft FROM docs WHERE id='cfg:site'").first(); const s = d && parse(d.draft); return (s && s.notifyEmail) || env.NOTIFY_EMAIL || ''; }

async function contact(req, env) {
  const b = await body(req); if (b.website) return J({ ok: true });
  if (await hit(env, 'form:' + ip(req), 8, 3600000)) return bad('Too many messages. Please try again later.', 429);
  const name = str(b.name, 100).trim(), em = low(b.email), msg = str(b.message, 4000).trim();
  if (!name || !email(em) || msg.length < 5) return bad('Please enter your name, a valid email and a message.');
  const id = rid('q_'), product = str(b.product, 80), kind = ['quote', 'support', 'learn', 'teach', 'other'].includes(b.kind) ? b.kind : 'other', subject = str(b.subject, 150).trim();
  await env.DB.prepare('INSERT INTO enquiries (id,name,email,phone,product,kind,subject,message,created,ip) VALUES (?,?,?,?,?,?,?,?,?,?)').bind(id, name, em, str(b.phone, 40), product, kind, subject, msg, Date.now(), ip(req)).run();
  const to = await notifyTo(env);
  if (to) await sendMail(env, to, '[Subwares] ' + (kind === 'support' ? 'Support' : kind === 'teach' ? 'Instructor application' : 'New enquiry') + ': ' + (subject || name), 'From: ' + name + ' <' + em + '>\nPhone: ' + str(b.phone, 40) + '\nAbout: ' + product + '\nType: ' + kind + '\n\n' + msg);
  return J({ ok: true });
}

async function bookService(req, env) {
  const b = await body(req); if (b.website) return J({ ok: true });
  if (await hit(env, 'form:' + ip(req), 8, 3600000)) return bad('Too many requests. Please try again later.', 429);
  const name = str(b.name, 100).trim(), em = low(b.email), phone = str(b.phone, 40).trim(), msg = str(b.message, 3000).trim();
  if (!name || !email(em) || phone.length < 6 || msg.length < 5) return bad('Please enter your name, a valid email, your phone number and what you need.');
  const s = await loadSite(env, false), sv = (s.items.service || []).find(x => x.id === str(b.service, 80)), svc = sv ? sv.title : 'Not sure, wants advice';
  const pick = (v, list, d) => list.includes(String(v)) ? String(v) : d;
  const contactVia = pick(b.contact, ['WhatsApp', 'Phone call', 'Email'], 'WhatsApp'), mode = pick(b.mode, ['Either, advise me', 'At your office', 'At my place', 'Remotely'], 'Either, advise me');
  const budget = pick(b.budget, ['Under NGN 100,000', 'NGN 100,000 to 500,000', 'NGN 500,000 to 2,000,000', 'Above NGN 2,000,000'], 'Not given'), date = /^\d{4}-\d{2}-\d{2}$/.test(String(b.date || '')) ? b.date : 'Not given';
  const full = 'Service: ' + svc + '\nContact by: ' + contactVia + '\nPreferred date: ' + date + '\nWork location: ' + mode + '\nBudget: ' + budget + '\n\n' + msg;
  const id = rid('q_');
  await env.DB.prepare('INSERT INTO enquiries (id,name,email,phone,product,kind,subject,message,created,ip) VALUES (?,?,?,?,?,?,?,?,?,?)').bind(id, name, em, phone, sv ? sv.id : '', 'book', ('Booking: ' + svc).slice(0, 150), full, Date.now(), ip(req)).run();
  await sendMail(env, em, 'We received your booking request', 'Hello ' + name.split(' ')[0] + ',\n\nThank you for contacting Subwares Solutions. We received your booking request for: ' + svc + '.\nWe will contact you by ' + contactVia + ' to confirm the details and the price before any work starts.\n\nThis message is a confirmation that we received your request. It is not a payment request.\n\nSubwares Solutions');
  const to = await notifyTo(env);
  if (to) await sendMail(env, to, '[Subwares] New booking: ' + svc, 'From: ' + name + ' <' + em + '>\nPhone: ' + phone + '\n\n' + full);
  return J({ ok: true });
}

async function bookRepair(req, env) {
  const b = await body(req); if (b.website) return J({ ok: true, code: 'SW-000000' });
  if (await hit(env, 'form:' + ip(req), 8, 3600000)) return bad('Too many requests. Please try again later.', 429);
  const name = str(b.name, 100).trim(), phone = str(b.phone, 40).trim(), device = str(b.device, 120).trim(), issue = str(b.issue, 2000).trim(), em = low(b.email);
  if (!name || phone.length < 6 || !device || issue.length < 5) return bad('Please fill in your name, phone, the device and the problem.');
  if (em && !email(em)) return bad('That email does not look right.');
  let code; for (let i = 0; i < 5; i++) { code = 'SW-' + randCode(6); if (!(await env.DB.prepare('SELECT 1 x FROM repairs WHERE code=?').bind(code).first())) break; }
  const now = Date.now();
  await env.DB.prepare('INSERT INTO repairs (code,name,phone,email,device,issue,created,updated) VALUES (?,?,?,?,?,?,?,?)').bind(code, name, phone, em, device, issue, now, now).run();
  const origin = new URL(req.url).origin;
  if (em) await sendMail(env, em, 'Your repair booking ' + code, 'Hello ' + name + ',\n\nWe received your repair request for: ' + device + '.\nYour tracking code is ' + code + '.\nTrack it any time: ' + origin + '/track?code=' + code + ' (you will need the phone number you gave us).\n\nSubwares Solutions');
  const to = await notifyTo(env); if (to) await sendMail(env, to, '[Subwares] New repair ' + code, name + ' ' + phone + '\n' + device + '\n\n' + issue);
  return J({ ok: true, code });
}

const dirtyRows = async env => ((await env.DB.prepare('SELECT id, kind, sort, draft, live, del, updated FROM docs').all()).results || []).filter(r => r.del || r.draft !== r.live);

async function admin(req, env, url, a, m, u) {
  const b = m === 'GET' ? {} : await body(req), now = Date.now();
  if (a === 'me') return J({ user: { email: u.email, name: u.name, role: u.role }, canPublish: canPublish(u) });
  if (a === 'schema') return J({ schemas: SCHEMAS });
  if (a === 'stats') {
    const q = async s => (await env.DB.prepare(s).first()).c;
    return J({ newEnquiries: await q("SELECT COUNT(*) c FROM enquiries WHERE status='new'"), openRepairs: await q("SELECT COUNT(*) c FROM repairs WHERE status!='collected'"), media: await q('SELECT COUNT(*) c FROM media'), changes: (await dirtyRows(env)).length, users: await q('SELECT COUNT(*) c FROM users') });
  }
  // ---- content ----
  if (a === 'docs' && m === 'GET') {
    const rows = (await env.DB.prepare('SELECT id, kind, sort, draft, live, del, updated FROM docs ORDER BY sort, created').all()).results || [];
    return J({ docs: rows.filter(r => !r.del || r.live).map(r => ({ id: r.id, kind: r.kind, sort: r.sort, data: parse(r.draft), deleted: !!r.del, status: !r.live ? 'new' : r.del ? 'deleted' : r.draft !== r.live ? 'changed' : 'live', updated: r.updated })) });
  }
  if (a === 'doc' && m === 'PUT') {
    const id = str(b.id, 80), row = await env.DB.prepare('SELECT id, draft FROM docs WHERE id=?').bind(id).first(); if (!row) return bad('Not found', 404);
    const data = clean(id, b.data); if (!data) return bad('Unknown item.');
    if (id === 'cfg:theme' && u.role !== 'owner') { const old = parse(row.draft) || {}; data.customCss = old.customCss || ''; }
    await env.DB.prepare('UPDATE docs SET draft=?, updated=?, by=? WHERE id=?').bind(JSON.stringify(data), now, u.email, id).run();
    return J({ ok: true, data });
  }
  if (a === 'doc/create' && m === 'POST') {
    const kind = str(b.kind, 40); if (!(kind === 'page:custom' || /^item:(service|product|project|course|team|testimonial|faq)$/.test(kind))) return bad('Unknown type.');
    const id = kind === 'page:custom' ? 'page:custom:' + newId('').slice(1) : newId(kind), data = clean(id, b.data || {});
    const mx = (await env.DB.prepare('SELECT COALESCE(MAX(sort),0) m FROM docs WHERE kind=?').bind(kind).first()).m;
    await env.DB.prepare('INSERT INTO docs (id,kind,sort,draft,live,del,created,updated,by) VALUES (?,?,?,?,NULL,0,?,?,?)').bind(id, kind, mx + 1, JSON.stringify(data), now, now, u.email).run();
    return J({ ok: true, id, data });
  }
  if (a === 'doc/delete' && m === 'POST') {
    const id = str(b.id, 80); if (!(id.startsWith('item:') || id.startsWith('page:custom:'))) return bad('This cannot be deleted.');
    const r = await env.DB.prepare('SELECT live FROM docs WHERE id=?').bind(id).first(); if (!r) return bad('Not found', 404);
    if (!r.live) await env.DB.prepare('DELETE FROM docs WHERE id=?').bind(id).run(); else await env.DB.prepare('UPDATE docs SET del=1, updated=?, by=? WHERE id=?').bind(now, u.email, id).run();
    return J({ ok: true });
  }
  if (a === 'doc/discard' && m === 'POST') {
    const id = str(b.id, 80), r = await env.DB.prepare('SELECT live FROM docs WHERE id=?').bind(id).first(); if (!r) return bad('Not found', 404);
    if (!r.live) await env.DB.prepare('DELETE FROM docs WHERE id=?').bind(id).run(); else await env.DB.prepare('UPDATE docs SET draft=live, del=0, updated=? WHERE id=?').bind(now, id).run();
    return J({ ok: true });
  }
  if (a === 'doc/sort' && m === 'POST') {
    const ids = Array.isArray(b.ids) ? b.ids.slice(0, 200).map(x => str(x, 80)) : [];
    await env.DB.batch(ids.map((id, i) => env.DB.prepare('UPDATE docs SET sort=? WHERE id=?').bind(i + 1, id))); return J({ ok: true });
  }
  if (a === 'changes' && m === 'GET') return J({ changes: (await dirtyRows(env)).map(r => ({ id: r.id, status: !r.live ? 'new' : r.del ? 'deleted' : 'changed', updated: r.updated, title: ((parse(r.draft) || {}).title || (parse(r.draft) || {}).name || (parse(r.draft) || {}).q || (parse(r.draft) || {}).author || '') })) });
  if (a === 'publish' && m === 'POST') {
    if (!canPublish(u)) return bad('Editors can save drafts. An admin or the owner publishes them.', 403);
    const rows = await dirtyRows(env), st = [];
    for (const r of rows) {
      if (r.del) { st.push(env.DB.prepare('DELETE FROM docs WHERE id=?').bind(r.id)); st.push(env.DB.prepare('INSERT INTO versions (id,doc_id,data,at,by,note) VALUES (?,?,?,?,?,?)').bind(rid('v_'), r.id, r.live, now, u.email, 'deleted')); }
      else { st.push(env.DB.prepare('UPDATE docs SET live=draft WHERE id=?').bind(r.id)); st.push(env.DB.prepare('INSERT INTO versions (id,doc_id,data,at,by,note) VALUES (?,?,?,?,?,?)').bind(rid('v_'), r.id, r.draft, now, u.email, str(b.note, 120))); }
    }
    if (st.length) await env.DB.batch(st);
    await env.DB.prepare('DELETE FROM versions WHERE at < ?').bind(now - 180 * DAY).run();
    return J({ ok: true, published: rows.length });
  }
  if (a === 'versions' && m === 'GET') {
    const id = str(url.searchParams.get('id'), 80), rows = (await env.DB.prepare('SELECT id, doc_id, at, by, note, data FROM versions WHERE ' + (id ? 'doc_id=?' : '1=1') + ' ORDER BY at DESC LIMIT 60').bind(...(id ? [id] : [])).all()).results || [];
    return J({ versions: rows.map(r => ({ id: r.id, doc: r.doc_id, at: r.at, by: r.by, note: r.note, data: parse(r.data) })) });
  }
  if (a === 'versions/restore' && m === 'POST') {
    const v = await env.DB.prepare('SELECT doc_id, data FROM versions WHERE id=?').bind(str(b.id, 60)).first(); if (!v) return bad('Version not found', 404);
    const row = await env.DB.prepare('SELECT draft, live FROM docs WHERE id=?').bind(v.doc_id).first(), d = clean(v.doc_id, parse(v.data) || {});
    if (!d) return bad('Cannot restore this one.');
    if (row) { if (v.doc_id === 'cfg:theme' && u.role !== 'owner') d.customCss = (parse(row.draft) || {}).customCss || ''; await env.DB.prepare('UPDATE docs SET draft=?, del=0, updated=?, by=? WHERE id=?').bind(JSON.stringify(d), now, u.email, v.doc_id).run(); }
    else await env.DB.prepare('INSERT INTO docs (id,kind,sort,draft,live,del,created,updated,by) VALUES (?,?,?,?,NULL,0,?,?,?)').bind(v.doc_id, kindOf(v.doc_id), 99, JSON.stringify(d), now, now, u.email).run();
    return J({ ok: true });
  }
  // ---- media ----
  if (a === 'media' && m === 'GET') return J({ media: ((await env.DB.prepare('SELECT id,name,mime,size,alt,created FROM media ORDER BY created DESC LIMIT 300').all()).results || []).map(r => ({ ...r, url: '/media/' + r.id })) });
  if (a === 'media' && m === 'POST') {
    const mime = str(b.mime, 40); if (!MIMES[mime]) return bad('Use a PNG, JPG, WebP or GIF image.');
    const data = String(b.data || '').replace(/^data:[^,]*,/, '').replace(/\s/g, ''); if (!/^[A-Za-z0-9+/]+=*$/.test(data)) return bad('That file could not be read.');
    const size = Math.floor(data.length * 3 / 4) - (data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0); if (size > MEDIA_MAX) return bad('Image is too large (max 700 KB). Try a smaller one.');
    const id = rid('m_'); await env.DB.prepare('INSERT INTO media (id,name,mime,size,alt,data,created,by) VALUES (?,?,?,?,?,?,?,?)').bind(id, str(b.name, 120) || 'image', mime, size, str(b.alt, 200), data, now, u.email).run();
    return J({ ok: true, id, url: '/media/' + id });
  }
  if (a === 'media/delete' && m === 'POST') { await env.DB.prepare('DELETE FROM media WHERE id=?').bind(str(b.id, 60)).run(); return J({ ok: true }); }
  // ---- enquiries and repairs ----
  if (a === 'enquiries' && m === 'GET') return J({ enquiries: (await env.DB.prepare('SELECT id,name,email,phone,product,kind,subject,message,status,created FROM enquiries ORDER BY created DESC LIMIT 300').all()).results || [] });
  if (a === 'enquiries/status' && m === 'POST') { if (!['new', 'read', 'done'].includes(b.status)) return bad('Bad status.'); await env.DB.prepare('UPDATE enquiries SET status=? WHERE id=?').bind(b.status, str(b.id, 60)).run(); return J({ ok: true }); }
  if (a === 'enquiries/delete' && m === 'POST') { await env.DB.prepare('DELETE FROM enquiries WHERE id=?').bind(str(b.id, 60)).run(); return J({ ok: true }); }
  if (a === 'repairs' && m === 'GET') return J({ repairs: (await env.DB.prepare('SELECT * FROM repairs ORDER BY created DESC LIMIT 300').all()).results || [], stages: REPAIR_STATUS });
  if (a === 'repairs/update' && m === 'POST') {
    const code = str(b.code, 20), r = await env.DB.prepare('SELECT * FROM repairs WHERE code=?').bind(code).first(); if (!r) return bad('Not found', 404);
    const status = REPAIR_STATUS.includes(b.status) ? b.status : r.status, pub = str(b.public_note, 500), internal = str(b.internal_note, 1000);
    await env.DB.prepare('UPDATE repairs SET status=?, public_note=?, internal_note=?, updated=? WHERE code=?').bind(status, pub, internal, now, code).run();
    if (r.email && (status !== r.status || pub !== (r.public_note || ''))) await sendMail(env, r.email, 'Repair ' + code + ': ' + REPAIR_LABEL[status], 'Hello ' + r.name + ',\n\nYour ' + r.device + ' is now: ' + REPAIR_LABEL[status] + '.\n' + (pub ? '\nMessage from us: ' + pub + '\n' : '') + '\nTrack it: ' + new URL(req.url).origin + '/track?code=' + code + '\n\nSubwares Solutions');
    return J({ ok: true });
  }
  // ---- users (owner only) ----
  if (a.startsWith('users')) {
    if (u.role !== 'owner') return bad('Only the owner can manage users.', 403);
    if (a === 'users' && m === 'GET') return J({ users: (await env.DB.prepare('SELECT id,email,name,role,disabled,last_login FROM users ORDER BY created').all()).results || [] });
    if (a === 'users' && m === 'POST') {
      const e = low(b.email); if (!email(e)) return bad('Enter a valid email.'); if (!ROLES.includes(b.role)) return bad('Pick a role.'); if (!okPw(b.password)) return bad('Password must be 8 to 100 characters.');
      if (await env.DB.prepare('SELECT 1 x FROM users WHERE email=?').bind(e).first()) return bad('That email already has an account.', 409);
      const salt = newSalt(); await env.DB.prepare('INSERT INTO users (id,email,name,role,pass_hash,salt,created) VALUES (?,?,?,?,?,?,?)').bind(rid('u_'), e, str(b.name, 80), b.role, await hashPw(b.password, salt), salt, now).run(); return J({ ok: true });
    }
    if (a === 'users/update' && m === 'POST') {
      const id = str(b.id, 60), t = await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(id).first(); if (!t) return bad('Not found', 404);
      if (id === u.id && (b.disabled || (b.role && b.role !== 'owner'))) return bad('You cannot lock or demote yourself.');
      if (b.role && ROLES.includes(b.role)) await env.DB.prepare('UPDATE users SET role=? WHERE id=?').bind(b.role, id).run();
      if (b.disabled !== undefined) await env.DB.prepare('UPDATE users SET disabled=? WHERE id=?').bind(b.disabled ? 1 : 0, id).run();
      if (b.password) { if (!okPw(b.password)) return bad('Password must be 8 to 100 characters.'); const salt = newSalt(); await env.DB.prepare('UPDATE users SET pass_hash=?, salt=? WHERE id=?').bind(await hashPw(b.password, salt), salt, id).run(); }
      if (b.name !== undefined) await env.DB.prepare('UPDATE users SET name=? WHERE id=?').bind(str(b.name, 80), id).run();
      return J({ ok: true });
    }
    if (a === 'users/delete' && m === 'POST') { if (b.id === u.id) return bad('You cannot delete yourself.'); await env.DB.prepare('DELETE FROM users WHERE id=?').bind(str(b.id, 60)).run(); return J({ ok: true }); }
  }
  if (a === 'password' && m === 'POST') {
    const r = await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(u.id).first();
    if ((await hashPw(String(b.current || ''), r.salt)) !== r.pass_hash) return bad('Current password is wrong.', 403); if (!okPw(b.password)) return bad('Password must be 8 to 100 characters.');
    const salt = newSalt(); await env.DB.prepare('UPDATE users SET pass_hash=?, salt=? WHERE id=?').bind(await hashPw(b.password, salt), salt, u.id).run(); return J({ ok: true });
  }
  return bad('Not found', 404);
}
