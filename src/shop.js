// Computers and devices shop: storefront, seller accounts, checkout with Paystack, pay on delivery, receipts.
import { J, bad, rid, low, str, esc, randCode, okPw, newSalt, hashPw, sha256, signToken, readToken, sendMail } from './util.js';
import { hit, blocked, ip } from './limits.js';
import { parse } from './db.js';
import { qr, qrPath } from './qr.js';
import { receiptPdf, arcChars, fmtDate, fmtDateTime, starPts, nameParts } from './pdf.js';
import { CATS, CONDS, catLabel, condLabel, money, imgs, specPairs, itemCard, SHOP_CSS } from './shopui.js';

const enc = s => new TextEncoder().encode(s);
const hex = u8 => [...new Uint8Array(u8)].map(x => x.toString(16).padStart(2, '0')).join('');
const email = e => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e || '');
const html = (b, s = 200, h = {}) => new Response(b, { status: s, headers: { 'content-type': 'text/html; charset=utf-8', ...h } });
const sCookie = (v, secs) => 'ss=' + v + '; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=' + secs;
const PAGE = 24, MAX_LINES = 10, DEF = { signature: '', signatoryTitle: 'Sales Manager', deliveryFee: 0, podEnabled: true, approval: true, receiptNote: '', deliveryNote: 'We deliver across Nigeria. We will call you to confirm the delivery time and cost before dispatch.' };

export async function settings(env) { const r = await env.DB.prepare("SELECT v FROM meta WHERE k='shop'").first(); return { ...DEF, ...((r && parse(r.v)) || {}) }; }
const hmac = async (env, data, algo = 'SHA-256') => hex(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', enc(env.JWT_SECRET || 'dev-secret'), { name: 'HMAC', hash: algo }, false, ['sign']), enc(data)));
export const otok = async (env, code) => (await hmac(env, 'order:' + code)).slice(0, 24);
const same = (a, b) => { a = String(a || ''); b = String(b || ''); if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
async function notifyTo(env) { const d = await env.DB.prepare("SELECT draft FROM docs WHERE id='cfg:site'").first(); const s = d && parse(d.draft); return (s && s.notifyEmail) || env.NOTIFY_EMAIL || ''; }
const cleanTxt = (v, n) => str(v, n).replace(/[<>]/g, '').trim();

// ---------- data ----------
const shape = r => r && ({ ...r, images: imgs(r) });
export async function latestItems(env, n = 4) { return ((await env.DB.prepare("SELECT * FROM shop_items WHERE status='live' AND qty>0 ORDER BY featured DESC, created DESC LIMIT ?").bind(n).all()).results || []); }
async function listItems(env, q) {
  const w = ["i.status='live'", 'i.qty>0'], a = [];
  if (CATS.some(c => c[0] === q.cat)) { w.push('i.cat=?'); a.push(q.cat); }
  if (CONDS.some(c => c[0] === q.cond)) { w.push('i.cond=?'); a.push(q.cond); }
  for (const t of str(q.q, 80).toLowerCase().split(/\s+/).filter(Boolean).slice(0, 5)) { w.push('(LOWER(i.title) LIKE ? OR LOWER(i.brand) LIKE ? OR LOWER(i.descr) LIKE ?)'); const l = '%' + t.replace(/[%_]/g, '') + '%'; a.push(l, l, l); }
  if (+q.min > 0) { w.push('i.price>=?'); a.push(Math.floor(+q.min)); } if (+q.max > 0) { w.push('i.price<=?'); a.push(Math.floor(+q.max)); }
  const order = q.sort === 'price_asc' ? 'i.price ASC' : q.sort === 'price_desc' ? 'i.price DESC' : 'i.featured DESC, i.created DESC', pg = Math.max(1, Math.floor(+q.page) || 1);
  const where = w.join(' AND '), total = (await env.DB.prepare('SELECT COUNT(*) c FROM shop_items i WHERE ' + where).bind(...a).first()).c;
  const rows = ((await env.DB.prepare('SELECT i.* FROM shop_items i WHERE ' + where + ' ORDER BY ' + order + ' LIMIT ? OFFSET ?').bind(...a, PAGE, (pg - 1) * PAGE).all()).results || []);
  return { rows, total, pg, pages: Math.max(1, Math.ceil(total / PAGE)) };
}
async function sellerName(env, id) { if (!id) return ''; const r = await env.DB.prepare('SELECT name FROM sellers WHERE id=?').bind(id).first(); return r ? r.name : ''; }

// ---------- cart pricing (prices always come from the database, never from the browser) ----------
async function priceCart(env, lines) {
  const out = [], bad_ = []; const seen = new Set();
  for (const ln of (Array.isArray(lines) ? lines : []).slice(0, MAX_LINES)) {
    const id = str(ln && ln.id, 40); if (!id || seen.has(id)) continue; seen.add(id);
    const it = await env.DB.prepare("SELECT * FROM shop_items WHERE id=? AND status='live'").bind(id).first();
    if (!it || it.qty < 1) { bad_.push({ id, reason: 'no longer available' }); continue; }
    let qty = Math.max(1, Math.min(20, Math.floor(+ln.qty) || 1)); if (qty > it.qty) qty = it.qty;
    out.push({ id: it.id, title: it.title, type: catLabel(it.cat), cond: condLabel(it.cond), price: it.price, qty, stock: it.qty, desc: str(it.descr, 300).replace(/\s+/g, ' ').trim(), specs: specPairs(it.specs).map(p => p[0] ? p[0] + ': ' + p[1] : p[1]).join('; ').slice(0, 300), image: imgs(it)[0] || '', seller_id: it.seller_id || '' });
  }
  return { items: out, problems: bad_, subtotal: out.reduce((a, b) => a + b.price * b.qty, 0) };
}
async function takeStock(env, o) {
  const r = await env.DB.prepare('SELECT taken FROM orders WHERE code=?').bind(o.code).first(); if (!r || r.taken) return;
  const done = await env.DB.prepare('UPDATE orders SET taken=1 WHERE code=? AND taken=0').bind(o.code).run(); if (!done.meta || !done.meta.changes) return;
  const short = [];
  for (const it of o.items) { const u = await env.DB.prepare('UPDATE shop_items SET qty=qty-?, updated=? WHERE id=? AND qty>=?').bind(it.qty, Date.now(), it.id, it.qty).run(); if (!u.meta || !u.meta.changes) short.push(it.title); await env.DB.prepare("UPDATE shop_items SET status='sold' WHERE id=? AND qty<=0 AND status='live'").bind(it.id).run(); }
  if (short.length) await env.DB.prepare('UPDATE orders SET admin_note=? WHERE code=?').bind('STOCK CHECK NEEDED: ' + short.join(', '), o.code).run();
}
async function giveStock(env, o) {
  const done = await env.DB.prepare('UPDATE orders SET taken=0 WHERE code=? AND taken=1').bind(o.code).run(); if (!done.meta || !done.meta.changes) return;
  for (const it of o.items) await env.DB.prepare("UPDATE shop_items SET qty=qty+?, status=CASE WHEN status='sold' THEN 'live' ELSE status END WHERE id=?").bind(it.qty, it.id).run();
}
const loadOrder = async (env, code) => { const r = await env.DB.prepare('SELECT * FROM orders WHERE code=?').bind(code).first(); return r ? { ...r, items: parse(r.items) || [] } : null; };
const orderUrl = async (env, origin, code) => origin + '/shop/order/' + code + '?k=' + await otok(env, code);

async function mailOrder(env, origin, o, kind) {
  const link = await orderUrl(env, origin, o.code), first = o.name.split(' ')[0], lines = o.items.map(i => '- ' + i.title + ' x' + i.qty + ' = ' + money(i.price * i.qty)).join('\n');
  const body = kind === 'paid' ? 'Hello ' + first + ',\n\nThank you. We received your payment of ' + money(o.total) + ' for order ' + o.code + '.\n\n' + lines + '\n\nDownload your digital receipt any time:\n' + link + '\n\nWe will contact you on ' + o.phone + ' to arrange delivery.\n\nSubwares Solutions'
    : 'Hello ' + first + ',\n\nWe received your order ' + o.code + '. You chose to pay on delivery. Amount due: ' + money(o.total) + '.\n\n' + lines + '\n\nYour order page and confirmation:\n' + link + '\n\nWe will contact you on ' + o.phone + ' to arrange delivery. Your stamped receipt is issued once payment is received.\n\nSubwares Solutions';
  await sendMail(env, o.email, (kind === 'paid' ? 'Your receipt ' : 'Your order ') + o.code, body);
  const to = await notifyTo(env);
  if (to) await sendMail(env, to, '[Subwares Shop] ' + (kind === 'paid' ? 'Paid order ' : 'New pay-on-delivery order ') + o.code + ' (' + money(o.total) + ')', o.name + ' / ' + o.phone + ' / ' + o.email + '\n' + [o.address, o.city, o.state].filter(Boolean).join(', ') + '\n\n' + lines + (o.note ? '\n\nNote: ' + o.note : ''));
  if (kind === 'paid' || kind === 'pod') {
    const ids = [...new Set(o.items.map(i => i.seller_id).filter(Boolean))];
    for (const sid of ids) { const s = await env.DB.prepare('SELECT email, name FROM sellers WHERE id=?').bind(sid).first(); if (s) await sendMail(env, s.email, 'Your device has been ordered (' + o.code + ')', 'Hello ' + (s.name || '') + ',\n\nA buyer ordered:\n' + o.items.filter(i => i.seller_id === sid).map(i => '- ' + i.title + ' x' + i.qty).join('\n') + '\n\nSubwares Solutions will contact you to arrange the handover. You can see it under My sales on ' + origin + '/shop/sell.'); }
  }
}
async function markPaid(env, origin, code, ref) {
  const o = await loadOrder(env, code); if (!o) return null; if (o.paid_at) return o;
  const now = Date.now(), r = await env.DB.prepare("UPDATE orders SET status='paid', paid_at=?, ref=COALESCE(?, ref), updated=? WHERE code=? AND paid_at IS NULL AND status!='cancelled'").bind(now, ref || null, now, code).run();
  if (!r.meta || !r.meta.changes) return loadOrder(env, code);
  const n = await loadOrder(env, code); await takeStock(env, n); await mailOrder(env, origin, n, 'paid'); return n;
}

// ---------- Paystack ----------
async function paystackInit(env, origin, o) {
  const ref = o.code + '-' + randCode(5);
  const r = await fetch('https://api.paystack.co/transaction/initialize', { method: 'POST', headers: { authorization: 'Bearer ' + env.PAYSTACK_SECRET_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ email: o.email, amount: o.total * 100, currency: 'NGN', reference: ref, callback_url: origin + '/shop/pay/callback', metadata: { order: o.code, custom_fields: [{ display_name: 'Order', variable_name: 'order', value: o.code }, { display_name: 'Buyer', variable_name: 'buyer', value: o.name }] } }) });
  const j = await r.json().catch(() => ({})); if (!r.ok || !j.status || !j.data || !j.data.authorization_url) throw new Error((j && j.message) || 'Paystack could not start the payment.');
  await env.DB.prepare('UPDATE orders SET ref=?, updated=? WHERE code=?').bind(ref, Date.now(), o.code).run(); return j.data.authorization_url;
}
async function paystackVerify(env, ref) {
  const r = await fetch('https://api.paystack.co/transaction/verify/' + encodeURIComponent(ref), { headers: { authorization: 'Bearer ' + env.PAYSTACK_SECRET_KEY } });
  const j = await r.json().catch(() => ({})); return r.ok && j.status && j.data ? j.data : null;
}
const codeOfRef = ref => String(ref || '').replace(/-[A-Z0-9]{5}$/, '');
async function settleRef(env, origin, ref) {
  const code = codeOfRef(ref), o = await loadOrder(env, code); if (!o) return { o: null, ok: false };
  if (o.paid_at) return { o, ok: true };
  if (!env.PAYSTACK_SECRET_KEY) return { o, ok: false };
  const d = await paystackVerify(env, ref);
  if (d && d.status === 'success' && d.currency === 'NGN' && +d.amount === o.total * 100 && String(d.reference) === String(ref)) return { o: await markPaid(env, origin, code, ref), ok: true };
  return { o, ok: false, state: d && d.status };
}

// ---------- receipt ----------
const dateOf = o => o.paid_at || o.created;
function qrText(o, site, origin) {
  const rc = site.rc || 'RC 10094970';
  const build = (dl, sl, tiny) => {
    const L = ['SUBWARES SOLUTIONS (' + rc + ')', (o.paid_at ? 'RECEIPT RCT-' : 'ORDER ') + o.code.replace(/^SWS-/, o.paid_at ? '' : 'SWS-'), 'DATE: ' + fmtDate(dateOf(o))];
    o.items.forEach((i, n) => { if (tiny && n >= 3) return; L.push((n + 1) + '. ' + i.title.slice(0, tiny ? 40 : 70) + ' [' + i.type + ', ' + i.cond + '] x' + i.qty + ' @ ' + money(i.price)); if (dl && i.desc) L.push('Desc: ' + i.desc.slice(0, dl)); if (sl && i.specs) L.push('Specs: ' + i.specs.slice(0, sl)); });
    if (tiny && o.items.length > 3) L.push('+' + (o.items.length - 3) + ' more');
    L.push('TOTAL: ' + money(o.total) + (o.paid_at ? ' PAID' : ' DUE ON DELIVERY'), 'BUYER: ' + o.name + ', ' + o.phone + ', ' + o.email, 'ADDR: ' + [o.address, o.city, o.state].filter(Boolean).join(', ').slice(0, tiny ? 40 : 90), 'VERIFY: ' + origin + '/shop/verify/' + o.code);
    return L.join('\n');
  };
  for (const [dl, sl] of [[110, 160], [70, 110], [40, 70], [0, 40], [0, 0]]) { const t = build(dl, sl); if (enc(t).length <= 520) return t; }
  return build(0, 0, true);
}
async function mediaBytes(env, url) {
  const m = /^\/media\/([A-Za-z0-9_-]+)$/.exec(url || ''); if (!m) return null; const r = await env.DB.prepare('SELECT data FROM media WHERE id=?').bind(m[1]).first(); if (!r) return null;
  try { return Uint8Array.from(atob(r.data), c => c.charCodeAt(0)); } catch (e) { return null; }
}
async function siteInfo(env) { const d = await env.DB.prepare("SELECT live, draft FROM docs WHERE id='cfg:site'").first(); return (d && (parse(d.live) || parse(d.draft))) || {}; }
async function pdfFor(env, origin, o) {
  const [site, shop] = [await siteInfo(env), await settings(env)]; let logo = null;
  try { const r = await env.ASSETS.fetch(new Request(origin + '/brand/logo.jpg')); if (r.ok) logo = new Uint8Array(await r.arrayBuffer()); } catch (e) {}
  return receiptPdf({ order: o, shop, site, logo, sig: await mediaBytes(env, shop.signature), qrText: qrText(o, site, origin), paid: !!o.paid_at });
}
function stampSvg(name, rc, dateStr, sig) {
  const R = 70, t = (s, r, size, w, tr, sp) => arcChars(s, r, size, true, w, tr, sp).map(k => '<text transform="translate(' + k.x.toFixed(2) + ' ' + (-k.y).toFixed(2) + ') rotate(' + (-k.rot).toFixed(2) + ')" font-size="' + size + '" font-weight="700" fill="#12286B" font-family="Helvetica,Arial,sans-serif">' + esc(k.c) + '</text>').join('');
  return '<svg viewBox="-76 -76 152 152" role="img" aria-label="Subwares Solutions stamp" xmlns="http://www.w3.org/2000/svg"><g transform="rotate(8)"><circle r="' + R + '" fill="none" stroke="#1E88D8" stroke-width="2.4"/><circle r="' + (R - 5) + '" fill="none" stroke="#1E88D8" stroke-width="1"/><circle r="' + (R - 22) + '" fill="none" stroke="#1E88D8" stroke-width=".9"/>' +
    t(nameParts(name)[0], R - 17, 12, 'top', 0, 122) + (nameParts(name)[1] ? t(nameParts(name)[1], R - 9, 12, 'bottom', 0, 122) : '') + [-1, 1].map(sg => '<polygon fill="#1E88D8" points="' + starPts(sg * (R - 13.5), 0, 5, 2.1).map(q => q[0].toFixed(2) + ',' + (-q[1]).toFixed(2)).join(' ') + '"/>').join('') +
    (sig ? '<image href="' + esc(sig) + '" x="-33" y="-22" width="66" height="30" preserveAspectRatio="xMidYMid meet" style="mix-blend-mode:multiply"/>' : '') +
    '<line x1="-30" y1="8" x2="30" y2="8" stroke="#12286B" stroke-width=".7"/><text y="20" text-anchor="middle" font-size="9" font-weight="700" fill="#12286B" font-family="Helvetica,Arial,sans-serif">' + esc(dateStr.toUpperCase()) + '</text></g></svg>';
}
async function receiptHtml(env, origin, o) {
  const site = await siteInfo(env), shop = await settings(env), rc = site.rc || 'RC 10094970', paid = !!o.paid_at, q = qr(qrText(o, site, origin), 'L'), pad = 3;
  const sv = '<svg class="qr" viewBox="' + -pad + ' ' + -pad + ' ' + (q.size + 2 * pad) + ' ' + (q.size + 2 * pad) + '" shape-rendering="crispEdges" role="img" aria-label="QR code with the details of this purchase"><path d="' + qrPath(q) + '" fill="#12286B"/></svg>';
  return '<div class="rcpt" id="receipt"><div class="rch"><div class="nm"><img src="/brand/logo.jpg" alt=""><div><h2>' + esc(site.name || 'Subwares Solutions') + '</h2><small>' + esc(rc) + ' &middot; ' + esc(site.email || 'info@subwares.com') + '</small></div></div><div style="text-align:right"><h2 style="font-size:1.5rem;color:var(--navy)">' + (paid ? 'RECEIPT' : 'ORDER CONFIRMATION') + '</h2><span class="stat2 ' + (paid ? 'paid' : o.status === 'cancelled' ? 'x' : 'due') + '">' + (paid ? 'PAID' : o.status === 'cancelled' ? 'CANCELLED' : o.method === 'pod' ? 'PAY ON DELIVERY' : 'AWAITING PAYMENT') + '</span></div></div>' +
    '<div class="two" style="gap:18px;margin-top:16px"><div><small class="k" style="color:var(--tealD)">BILLED TO</small><p style="margin:4px 0"><strong>' + esc(o.name) + '</strong><br>' + esc(o.email) + '<br>' + esc(o.phone) + '<br>' + esc([o.address, o.city, o.state].filter(Boolean).join(', ')) + '</p></div><dl class="info"><div><dt>Receipt / order no.</dt><dd>' + (paid ? 'RCT-' + esc(o.code.replace(/^SWS-/, '')) + ' / ' : '') + esc(o.code) + '</dd></div><div><dt>Date</dt><dd>' + esc(fmtDateTime(dateOf(o))) + '</dd></div><div><dt>Payment</dt><dd>' + (o.method === 'pod' ? 'Pay on delivery' : 'Paystack') + (o.ref && paid && o.method !== 'pod' ? ' (' + esc(o.ref) + ')' : '') + '</dd></div></dl></div>' +
    '<div style="overflow-x:auto"><table class="rct"><thead><tr><th>ITEM</th><th class="r">QTY</th><th class="r">PRICE</th><th class="r">AMOUNT</th></tr></thead><tbody>' + o.items.map(i => '<tr><td><strong>' + esc(i.title) + '</strong><small>' + esc(i.type) + ' &middot; ' + esc(i.cond) + '</small>' + (i.desc ? '<small>' + esc(i.desc.slice(0, 160)) + '</small>' : '') + (i.specs ? '<small>Specs: ' + esc(i.specs.slice(0, 200)) + '</small>' : '') + '</td><td class="r">' + i.qty + '</td><td class="r">' + esc(money(i.price)) + '</td><td class="r"><strong>' + esc(money(i.price * i.qty)) + '</strong></td></tr>').join('') +
    '</tbody><tfoot><tr><td colspan="3" class="r">Subtotal</td><td class="r">' + esc(money(o.subtotal)) + '</td></tr><tr><td colspan="3" class="r">Delivery</td><td class="r">' + (o.delivery ? esc(money(o.delivery)) : 'Free / arranged') + '</td></tr><tr><td colspan="3" class="r"><strong>' + (paid ? 'TOTAL PAID' : 'AMOUNT DUE') + '</strong></td><td class="r"><strong style="font-size:1.15rem;color:var(--navy)">' + esc(money(o.total)) + '</strong></td></tr></tfoot></table></div>' +
    '<div class="rcb"><div class="qrb">' + sv + 'Scan to see the item, price, specifications,<br>date and buyer details of this purchase.</div><div class="sigb">' + (paid ? stampSvg(site.name || 'Subwares Solutions', rc, fmtDate(dateOf(o)), shop.signature) : '<p style="max-width:220px;color:var(--muted)"><strong>Stamp and signature</strong> are added once payment is received.</p>') + '<div style="border-top:1px solid var(--navy);padding-top:4px"><strong>Authorised signatory</strong><br><span style="color:var(--muted)">' + esc(shop.signatoryTitle) + '</span></div></div></div>' +
    '<p style="color:var(--muted);font-size:.85rem;margin-top:16px">' + esc(shop.receiptNote || 'Goods sold are checked before delivery. Please keep this receipt as proof of purchase. This receipt is valid with the Subwares Solutions stamp and authorised signature.') + '</p></div>';
}

// ---------- pages ----------
const crumbs = (...a) => '<nav aria-label="Breadcrumb" style="font-size:.9rem;color:var(--muted);margin-bottom:12px">' + a.map(x => x[1] ? '<a href="' + x[1] + '">' + esc(x[0]) + '</a>' : '<span>' + esc(x[0]) + '</span>').join(' &rsaquo; ') + '</nav>';
const bar = (qv = '') => '<div class="shopbar"><div class="w"><form action="/shop" method="get" role="search"><input type="search" name="q" value="' + esc(qv) + '" placeholder="Search laptops, printers, monitors, brands..." aria-label="Search the shop"><button class="btn pri" type="submit">Search</button></form><a class="cartbtn" href="/shop/cart" aria-label="Cart">Cart <b id="cartn">0</b></a></div></div>';
const JS = '<script src="/shop-static/shop.js" defer></script>';
const wrap = (inner, view) => SHOP_CSS + '<div id="shop-root" data-view="' + view + '">' + inner + '</div>' + JS;

async function storePage(env, url, s) {
  const g = k => url.searchParams.get(k) || '', q = { cat: g('cat'), q: g('q'), cond: g('cond'), min: g('min'), max: g('max'), sort: g('sort'), page: g('page') };
  const { rows, total, pg, pages } = await listItems(env, q), counts = ((await env.DB.prepare("SELECT cat, COUNT(*) c FROM shop_items WHERE status='live' AND qty>0 GROUP BY cat").all()).results || []);
  const cnt = Object.fromEntries(counts.map(r => [r.cat, r.c])), qs = (over) => { const p = new URLSearchParams(); const all = { ...q, ...over }; for (const k in all) if (all[k] && !(k === 'page' && all[k] === 1)) p.set(k, all[k]); const t = p.toString(); return '/shop' + (t ? '?' + t : ''); };
  const cur = CATS.find(c => c[0] === q.cat);
  const hero = '<section class="ph"><div class="w"><span class="k">Subwares Shop</span><h1>' + esc(cur ? cur[1] : q.q ? 'Results for "' + q.q + '"' : 'Computers, laptops and devices') + '</h1><p class="lead">New, refurbished and used laptops, desktops, printers and accessories. Pay securely with Paystack or pay on delivery. No account needed to buy.</p></div></section>';
  const filt = '<form class="filt" method="get" action="/shop"><input type="hidden" name="q" value="' + esc(q.q) + '">' + (q.cat ? '<input type="hidden" name="cat" value="' + esc(q.cat) + '">' : '') +
    '<h4>Sort</h4><select name="sort" onchange="this.form.submit()"><option value="">Newest</option><option value="price_asc"' + (q.sort === 'price_asc' ? ' selected' : '') + '>Price: low to high</option><option value="price_desc"' + (q.sort === 'price_desc' ? ' selected' : '') + '>Price: high to low</option></select>' +
    '<h4>Condition</h4><select name="cond" onchange="this.form.submit()"><option value="">Any</option>' + CONDS.map(c => '<option value="' + c[0] + '"' + (q.cond === c[0] ? ' selected' : '') + '>' + c[1] + '</option>').join('') + '</select>' +
    '<h4>Price (NGN)</h4><div class="two2"><input name="min" inputmode="numeric" placeholder="Min" value="' + esc(q.min) + '"><input name="max" inputmode="numeric" placeholder="Max" value="' + esc(q.max) + '"></div><button class="btn dk" style="width:100%;margin-top:10px;padding:9px" type="submit">Apply</button><p style="margin:10px 0 0"><a href="/shop">Clear filters</a></p></form>';
  const body = bar(q.q) + hero + '<section class="sec"><div class="w"><div class="cats"><a href="/shop"' + (!q.cat ? ' class="on"' : '') + '>All</a>' + CATS.filter(c => cnt[c[0]] || q.cat === c[0]).map(c => '<a href="/shop?cat=' + c[0] + '"' + (q.cat === c[0] ? ' class="on"' : '') + '>' + esc(c[1]) + ' (' + (cnt[c[0]] || 0) + ')</a>').join('') + '</div>' +
    '<div class="shop"><aside><details open style="padding:0;border:0;background:none"><summary style="padding:6px 2px;font-size:1rem" class="noprint">Filters</summary>' + filt + '</details></aside><div><p style="color:var(--muted);margin:0 0 12px">' + total + ' device' + (total === 1 ? '' : 's') + ' found</p>' +
    (rows.length ? '<div class="pgrid">' + rows.map(itemCard).join('') + '</div>' : '<div class="card" style="border-style:dashed;background:transparent"><h3>No devices match yet</h3><p>Try a different search, or tell us what you need and we will source it for you.</p><div class="row"><a class="btn pri" href="/contact?topic=">Request a device</a><a class="btn" href="/shop">See everything</a></div></div>') +
    (pages > 1 ? '<div class="pager">' + (pg > 1 ? '<a href="' + qs({ page: pg - 1 }) + '">Previous</a>' : '') + '<span>' + pg + ' / ' + pages + '</span>' + (pg < pages ? '<a href="' + qs({ page: pg + 1 }) + '">Next</a>' : '') + '</div>' : '') + '</div></div>' +
    '<div class="trustrow"><div><b>Secure payment</b>Cards, bank transfer and USSD through Paystack.</div><div><b>Pay on delivery</b>Prefer to pay when it arrives? Choose that at checkout.</div><div><b>Digital receipt</b>Download a stamped, signed receipt after payment.</div><div><b>No account needed</b>Buy as a guest with just your delivery details.</div></div>' +
    '<div class="sellban"><div><h3 style="margin:0;color:#fff">Have a computer or device to sell?</h3><p>Create a free seller account, add photos, specifications and your price, and reach buyers on Subwares.</p></div><a class="btn pri" href="/shop/sell">Sell your device</a></div></div></section>';
  return { title: cur ? cur[1] : 'Shop', desc: 'Buy new, refurbished and used laptops, desktops, printers and computer accessories from Subwares Solutions. Pay securely with Paystack or on delivery.', path: '/shop', body: wrap(body, 'store') };
}
async function itemPage(env, id, s) {
  const it = await env.DB.prepare('SELECT * FROM shop_items WHERE id=?').bind(id).first();
  if (!it || (it.status !== 'live' && it.status !== 'sold')) return null;
  const im = imgs(it), sp = specPairs(it.specs), by = await sellerName(env, it.seller_id), live = it.status === 'live' && it.qty > 0, shop = await settings(env);
  const ld = { '@context': 'https://schema.org', '@type': 'Product', name: it.title, description: str(it.descr, 300), brand: it.brand || undefined, image: im.length ? im : undefined, offers: { '@type': 'Offer', priceCurrency: 'NGN', price: it.price, availability: live ? 'https://schema.org/InStock' : 'https://schema.org/SoldOut', itemCondition: it.cond === 'new' ? 'https://schema.org/NewCondition' : it.cond === 'refurbished' ? 'https://schema.org/RefurbishedCondition' : 'https://schema.org/UsedCondition' } };
  const body = bar() + '<section class="sec"><div class="w">' + crumbs(['Shop', '/shop'], [catLabel(it.cat), '/shop?cat=' + it.cat], [it.title]) +
    '<div class="det"><div class="gal"><div class="big">' + (im[0] ? '<img id="bigimg" src="' + esc(im[0]) + '" alt="' + esc(it.title) + '">' : '<span class="noimg">No photo</span>') + '</div>' + (im.length > 1 ? '<div class="th">' + im.map((u, n) => '<button type="button" data-img="' + esc(u) + '"' + (n ? '' : ' class="on"') + ' aria-label="Photo ' + (n + 1) + '"><img src="' + esc(u) + '" alt=""></button>').join('') + '</div>' : '') + '</div>' +
    '<div class="buy"><span class="pcat">' + (it.brand ? esc(it.brand) + ' &middot; ' : '') + esc(catLabel(it.cat)) + '</span><h1>' + esc(it.title) + '</h1><div class="meta"><span class="pill ' + (it.cond === 'new' ? 'live' : '') + '">' + esc(condLabel(it.cond)) + '</span>' + (live ? '<span class="pill live">' + (it.qty <= 3 ? 'Only ' + it.qty + ' left' : 'In stock') + '</span>' : '<span class="pill">Sold</span>') + '</div><div class="price">' + esc(money(it.price)) + '</div><p style="color:var(--muted)">Sold by ' + esc(by || 'Subwares Solutions') + '</p>' +
    (live ? '<div class="row" style="align-items:center"><div class="qty"><button type="button" data-q="-1" aria-label="Less">-</button><input id="qty" type="number" min="1" max="' + Math.min(20, it.qty) + '" value="1" inputmode="numeric" aria-label="Quantity"><button type="button" data-q="1" aria-label="More">+</button></div><button class="btn pri" type="button" data-add="' + esc(it.id) + '" data-withqty="1">Add to cart</button><a class="btn dk" id="buynow" href="/shop/cart?buy=' + esc(it.id) + '">Shop now</a></div>' : '<div class="box">This device has been sold. <a href="/shop?cat=' + esc(it.cat) + '">See similar devices</a>.</div>') +
    '<div class="box"><strong>Payment and delivery</strong><ul style="margin:8px 0 0;padding-left:18px;color:var(--muted)"><li>Pay online with Paystack, or choose pay on delivery' + (shop.podEnabled ? '' : ' (currently unavailable)') + '.</li><li>' + esc(shop.deliveryNote) + '</li><li>A stamped, signed digital receipt is available to download after payment.</li></ul></div></div></div>' +
    '<div class="box"><h2 style="font-size:1.15rem">Description</h2><div class="prose" style="white-space:pre-line;margin-top:8px">' + esc(it.descr || 'No description given.') + '</div></div>' +
    (sp.length ? '<div class="box"><h2 style="font-size:1.15rem">Specifications</h2><table class="spec"><tbody>' + sp.map(p => '<tr>' + (p[0] ? '<td>' + esc(p[0]) + '</td><td>' + esc(p[1]) + '</td>' : '<td colspan="2">' + esc(p[1]) + '</td>') + '</tr>').join('') + '</tbody></table></div>' : '') + '</div></section>' + '<script type="application/ld+json">' + JSON.stringify(ld).replace(/</g, '\\u003c') + '</script>';
  return { title: it.title, desc: str(it.descr, 155) || it.title, path: '/shop', body: wrap(body, 'item') };
}
const cartPage = async env => {
  const shop = await settings(env);
  const f = (n, l, ex = '') => '<label>' + l + '<input name="' + n + '" ' + ex + '></label>';
  const body = bar() + '<section class="ph"><div class="w"><span class="k">Checkout</span><h1>Your cart</h1></div></section><section class="sec"><div class="w"><div id="cartempty" hidden><div class="card" style="border-style:dashed;background:transparent"><h3>Your cart is empty</h3><p>Find a laptop, printer or accessory in the shop.</p><div class="row"><a class="btn pri" href="/shop">Browse the shop</a></div></div></div>' +
    '<div class="cartwrap" id="cartfull" hidden><div><div id="cartlines"></div><form class="f" id="co" novalidate style="margin-top:22px"><h2 style="font-size:1.2rem;margin-bottom:12px">Delivery details</h2><div id="com" role="status"></div><div class="cols">' + f('name', 'Full name', 'autocomplete="name" required maxlength="100"') + f('phone', 'Phone number (WhatsApp if possible)', 'type="tel" autocomplete="tel" required maxlength="25"') + '</div>' + f('email', 'Email (your receipt is sent here)', 'type="email" autocomplete="email" required maxlength="120"') + f('address', 'Delivery address', 'autocomplete="street-address" required maxlength="200"') + '<div class="cols">' + f('city', 'Town or city', 'autocomplete="address-level2" required maxlength="80"') + f('state', 'State', 'autocomplete="address-level1" maxlength="60"') + '</div><label>Note for delivery (optional)<textarea name="note" rows="2" maxlength="400"></textarea></label>' +
    '<h2 style="font-size:1.2rem;margin:6px 0 10px">Payment</h2><div class="pay"><label><input type="radio" name="method" value="paystack" checked><span>Pay now with Paystack<small>Card, bank transfer or USSD. You get your stamped receipt immediately.</small></span></label>' + (shop.podEnabled ? '<label><input type="radio" name="method" value="pod"><span>Pay on delivery<small>Pay when the device reaches you. Your stamped receipt is issued once payment is received.</small></span></label>' : '') + '</div><input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true"><button class="btn pri" type="submit" id="placebtn" style="width:100%;padding:14px">Place order</button><p class="lock">&#128274; Payments are processed by Paystack. We never see or store your card details.</p></form></div>' +
    '<aside class="sum"><h2 style="font-size:1.1rem;margin-bottom:8px">Order summary</h2><div class="ln"><span>Subtotal</span><span id="sub">NGN 0</span></div><div class="ln"><span>Delivery</span><span id="del">' + (shop.deliveryFee ? esc(money(shop.deliveryFee)) : 'Arranged with you') + '</span></div><div class="ln tot"><span>Total</span><span id="tot">NGN 0</span></div><p style="color:var(--muted);font-size:.86rem;margin-top:12px">' + esc(shop.deliveryNote) + '</p></aside></div></div></section>';
  return { title: 'Cart and checkout', desc: 'Review your cart and check out securely.', path: '/shop', body: wrap(body, 'cart'), nocache: true };
};
const orderLookupPage = () => ({ title: 'Find your order', path: '/shop', nocache: true, body: wrap(bar() + '<section class="sec"><div class="w" style="max-width:560px"><h1>Find your order</h1><p class="lead" style="color:var(--muted)">Enter the order number from your email and the email you used. You can then download your receipt.</p><form class="f" id="lookup"><div id="lkm" role="status"></div><label>Order number<input name="code" placeholder="SWS-ABC123" required></label><label>Email<input name="email" type="email" required></label><button class="btn pri" type="submit">Find order</button></form></div></section>', 'lookup') });
const sellPage = () => ({ title: 'Sell your device', desc: 'Create a seller account and list your computer or device on the Subwares shop.', path: '/shop', nocache: true, body: wrap('<section class="ph"><div class="w"><span class="k">Subwares Shop</span><h1>Sell your device</h1><p class="lead">List a laptop, printer or any computer device with photos, specifications and your price. We review each listing before it goes live.</p></div></section><section class="sec"><div class="w"><div id="sell">Loading...</div></div></section>', 'sell') });

export async function shopPage(req, env, url, p, s, o) {
  const origin = url.origin, sub = p.replace(/^\/shop\/?/, ''), ok = (pg, cache) => html(layoutHook(s, { ...pg, ...o }), pg.status || 200, { 'cache-control': pg.nocache ? 'no-store' : 'public, max-age=20' });
  if (sub === '') return ok(await storePage(env, url, s));
  if (sub.startsWith('item/')) { const pg = await itemPage(env, sub.slice(5).replace(/[^A-Za-z0-9_-]/g, ''), s); return pg ? ok(pg) : ok(notFound()); }
  if (sub === 'cart') return ok(await cartPage(env));
  if (sub === 'sell') return ok(sellPage());
  if (sub === 'orders') return ok(orderLookupPage());
  if (sub === 'pay/callback') {
    const ref = url.searchParams.get('reference') || url.searchParams.get('trxref') || ''; if (!ref) return Response.redirect(origin + '/shop', 302);
    const r = await settleRef(env, origin, ref); if (!r.o) return Response.redirect(origin + '/shop', 302);
    return Response.redirect(origin + '/shop/order/' + r.o.code + '?k=' + await otok(env, r.o.code) + (r.ok ? '&paid=1' : '&failed=1'), 302);
  }
  if (sub.startsWith('verify/')) {
    const o2 = await loadOrder(env, sub.slice(7).toUpperCase().replace(/[^A-Z0-9-]/g, '')); const good = o2 && o2.paid_at, site = await siteInfo(env);
    return ok({ title: 'Receipt check', path: '/shop', nocache: true, body: wrap('<section class="sec"><div class="w" style="max-width:600px"><div class="card"><h1 style="font-size:1.6rem">' + (good ? 'This receipt is genuine' : 'No paid order found') + '</h1>' + (good ? '<p>Order <strong>' + esc(o2.code) + '</strong> was paid on <strong>' + esc(fmtDate(o2.paid_at)) + '</strong> for <strong>' + esc(money(o2.total)) + '</strong>, issued by ' + esc(site.name || 'Subwares Solutions') + ' (' + esc(site.rc || 'RC 10094970') + ').</p>' : '<p>We could not confirm a paid order with that number.</p>') + '<div class="row"><a class="btn" href="/shop">Back to the shop</a></div></div></div></section>', 'verify') });
  }
  if (sub.startsWith('order/') || sub.startsWith('receipt/')) {
    const pdf = sub.startsWith('receipt/'), code = sub.replace(/^(order|receipt)\//, '').replace(/\.pdf$/i, '').toUpperCase().replace(/[^A-Z0-9-]/g, ''), k = url.searchParams.get('k') || '';
    let od = await loadOrder(env, code); if (!od || !same(k, await otok(env, code))) return ok(notFoundOrder());
    if (!od.paid_at && od.status === 'awaiting_payment' && od.ref && env.PAYSTACK_SECRET_KEY) { const sr = await settleRef(env, origin, od.ref).catch(() => null); if (sr && sr.ok && sr.o) od = sr.o; }
    if (pdf) { const bytes = await pdfFor(env, origin, od); return new Response(bytes, { headers: { 'content-type': 'application/pdf', 'cache-control': 'no-store', 'content-disposition': (url.searchParams.get('inline') ? 'inline' : 'attachment') + '; filename="Subwares-' + (od.paid_at ? 'Receipt' : 'Order') + '-' + code + '.pdf"' } }); }
    const paid = !!od.paid_at, pdfUrl = '/shop/receipt/' + code + '.pdf?k=' + esc(k), flash = url.searchParams.get('paid') ? '<div class="msg ok noprint">Payment received. Thank you! Your receipt is below.</div>' : url.searchParams.get('failed') && !paid ? '<div class="msg bad noprint">We could not confirm your payment yet. If money left your account, wait a minute and refresh this page, or contact us with order ' + esc(code) + '.</div>' : '';
    const act = '<div class="row noprint" style="justify-content:center;margin:0 0 18px">' + (paid || od.method === 'pod' ? '<a class="btn pri" href="' + pdfUrl + '" download>Download ' + (paid ? 'receipt' : 'order confirmation') + ' (PDF)</a><button class="btn" type="button" onclick="window.print()">Print</button>' : (od.status === 'awaiting_payment' ? '<button class="btn pri" type="button" id="retrypay" data-code="' + esc(code) + '" data-k="' + esc(k) + '">Complete payment</button>' : '')) + '<a class="btn" href="/shop">Continue shopping</a></div>';
    return ok({ title: (paid ? 'Receipt ' : 'Order ') + code, path: '/shop', nocache: true, body: wrap(bar() + '<section class="sec"><div class="w">' + flash + act + await receiptHtml(env, origin, od) + '</div></section>', 'order') });
  }
  return ok(notFound());
}
const notFound = () => ({ title: 'Not found', path: '/shop', status: 404, nocache: true, body: wrap('<section class="sec"><div class="w"><h1>We could not find that</h1><p>It may have been sold or removed.</p><div class="row"><a class="btn pri" href="/shop">Back to the shop</a></div></div></section>', 'nf') });
const notFoundOrder = () => ({ title: 'Order not found', path: '/shop', status: 404, nocache: true, body: wrap('<section class="sec"><div class="w"><h1>Order not found</h1><p>Check the link in your email, or <a href="/shop/orders">look up your order</a>.</p></div></section>', 'nf') });
import { layout as layoutHook } from './render.js';

// ---------- public API ----------
async function body(req) { try { return await req.json(); } catch (e) { return {}; } }
const sWho = async (env, req) => { const m = /(?:^|;\s*)ss=([^;]+)/.exec(req.headers.get('cookie') || ''); if (!m) return null; const c = await readToken(env, m[1]); if (!c || !c.sid) return null; const u = await env.DB.prepare('SELECT id,email,name,phone,disabled FROM sellers WHERE id=?').bind(c.sid).first(); return u && !u.disabled ? u : null; };
const MIMES = { 'image/png': 1, 'image/jpeg': 1, 'image/webp': 1 };

export async function shopApi(req, env, A, m) {
  const origin = new URL(req.url).origin;
  if (A === 'webhook' && m === 'POST') {
    const raw = await req.text(), sig = req.headers.get('x-paystack-signature') || '';
    if (!env.PAYSTACK_SECRET_KEY) return bad('Not set up.', 503);
    const key = await crypto.subtle.importKey('raw', enc(env.PAYSTACK_SECRET_KEY), { name: 'HMAC', hash: 'SHA-512' }, false, ['sign']);
    if (!same(hex(await crypto.subtle.sign('HMAC', key, enc(raw))), sig)) return bad('Bad signature.', 401);
    const ev = parse(raw) || {}; if (ev.event === 'charge.success' && ev.data && ev.data.reference) await settleRef(env, origin, String(ev.data.reference)).catch(e => console.log('webhook', e));
    return J({ ok: true });
  }
  if (A === 'state' && m === 'GET') { const sh = await settings(env); return J({ card: !!env.PAYSTACK_SECRET_KEY, pod: sh.podEnabled, deliveryFee: sh.deliveryFee }); }
  if (m !== 'GET' && req.headers.get('x-sw') !== '1') return bad('Blocked.', 403);
  if (A === 'cart/price' && m === 'POST') { const b = await body(req), r = await priceCart(env, b.items), sh = await settings(env); return J({ ...r, delivery: sh.deliveryFee, total: r.subtotal + (r.items.length ? sh.deliveryFee : 0), pod: sh.podEnabled }); }
  if (A === 'order' && m === 'POST') return createOrder(req, env, origin);
  if (A === 'order/pay' && m === 'POST') {
    const b = await body(req), code = str(b.code, 30).toUpperCase(), o = await loadOrder(env, code); if (!o || !same(str(b.k, 40), await otok(env, code))) return bad('Order not found.', 404);
    if (o.paid_at || o.status !== 'awaiting_payment') return bad('This order does not need payment.'); if (!env.PAYSTACK_SECRET_KEY) return bad('Card payment is not set up yet.', 503);
    if (await hit(env, 'pay:' + ip(req), 12, 3600000)) return bad('Too many tries. Please wait.', 429);
    try { return J({ ok: true, pay: await paystackInit(env, origin, o) }); } catch (e) { return bad(e.message, 502); }
  }
  if (A === 'order/lookup' && m === 'POST') {
    const b = await body(req); if (await hit(env, 'olook:' + ip(req), 10, 3600000)) return bad('Too many tries. Please wait.', 429);
    const code = str(b.code, 30).toUpperCase().trim(), o = await loadOrder(env, code); if (!o || low(b.email) !== low(o.email)) return bad('We could not find an order with those details.', 404);
    return J({ ok: true, url: '/shop/order/' + code + '?k=' + await otok(env, code) });
  }
  if (A.startsWith('seller/')) return sellerApi(req, env, A.slice(7), m, origin);
  return bad('Not found', 404);
}

async function createOrder(req, env, origin) {
  const b = await body(req); if (b.website) return J({ ok: true, code: 'SWS-000000', url: '/shop' });
  if (await hit(env, 'order:' + ip(req), 15, 3600000)) return bad('Too many orders from this connection. Please try again later.', 429);
  const by = b.buyer || {}, name = cleanTxt(by.name, 100), em = low(by.email), phone = cleanTxt(by.phone, 25), address = cleanTxt(by.address, 200), city = cleanTxt(by.city, 80), state = cleanTxt(by.state, 60), note = cleanTxt(by.note, 400), shop = await settings(env);
  if (name.length < 2 || !email(em) || phone.replace(/\D/g, '').length < 7 || address.length < 5 || city.length < 2) return bad('Please fill in your name, a valid email, phone number, address and city.');
  const method = b.method === 'pod' ? 'pod' : 'paystack'; if (method === 'pod' && !shop.podEnabled) return bad('Pay on delivery is not available right now.');
  if (method === 'paystack' && !env.PAYSTACK_SECRET_KEY) return bad('Card payment is not set up yet. Please choose pay on delivery or contact us.', 503);
  const cart = await priceCart(env, b.items); if (!cart.items.length) return bad('Your cart is empty, or those devices are no longer available.', 409);
  const delivery = Math.max(0, Math.floor(+shop.deliveryFee) || 0), total = cart.subtotal + delivery; if (total < 100 || total > 100000000) return bad('This order amount is not allowed.');
  let code; for (let i = 0; i < 6; i++) { code = 'SWS-' + randCode(6); if (!(await env.DB.prepare('SELECT 1 x FROM orders WHERE code=?').bind(code).first())) break; }
  const now = Date.now();
  await env.DB.prepare('INSERT INTO orders (code,status,method,ref,subtotal,delivery,total,name,email,phone,address,city,state,note,items,created,updated,ip,taken) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0)').bind(code, method === 'pod' ? 'pod' : 'awaiting_payment', method, '', cart.subtotal, delivery, total, name, em, phone, address, city, state, note, JSON.stringify(cart.items), now, now, ip(req)).run();
  const o = await loadOrder(env, code), k = await otok(env, code);
  if (method === 'pod') { await takeStock(env, o); await mailOrder(env, origin, o, 'pod'); return J({ ok: true, code, url: '/shop/order/' + code + '?k=' + k }); }
  try { return J({ ok: true, code, pay: await paystackInit(env, origin, o), url: '/shop/order/' + code + '?k=' + k }); }
  catch (e) { await env.DB.prepare("UPDATE orders SET status='failed', updated=? WHERE code=?").bind(Date.now(), code).run(); return bad('Payment could not be started: ' + e.message, 502); }
}

// ---------- seller accounts ----------
const itemFields = (b, shop) => {
  const title = cleanTxt(b.title, 120), cat = CATS.some(c => c[0] === b.cat) ? b.cat : '', cond = CONDS.some(c => c[0] === b.cond) ? b.cond : '', price = Math.floor(+b.price), qty = Math.floor(+b.qty) || 1;
  if (title.length < 4) return 'Give the device a title of at least 4 characters.'; if (!cat) return 'Choose a category.'; if (!cond) return 'Choose the condition.'; if (!(price >= 100 && price <= 100000000)) return 'Enter a price in naira (100 to 100,000,000).'; if (qty < 1 || qty > 999) return 'Quantity must be 1 to 999.';
  const specs = String(b.specs || '').replace(/\r/g, '').split('\n').map(l => cleanTxt(l, 140)).filter(Boolean).slice(0, 24).join('\n'), images = (Array.isArray(b.images) ? b.images : []).filter(x => /^\/media\/m_[A-Za-z0-9_-]+$/.test(x)).slice(0, 4);
  return { title, cat, cond, price, qty, brand: cleanTxt(b.brand, 50), descr: str(b.descr, 2000).replace(/[<>]/g, '').trim(), specs, images };
};
async function sellerApi(req, env, a, m, origin) {
  const b = m === 'POST' ? await body(req) : {}, cookieOf = async id => sCookie(await signToken(env, { sid: id }, 14 * 86400), 14 * 86400);
  if (a === 'register' && m === 'POST') {
    if (b.website) return J({ ok: true }); if (await hit(env, 'sreg:' + ip(req), 6, 3600000)) return bad('Too many sign-ups. Try again later.', 429);
    const e = low(b.email), name = cleanTxt(b.name, 80), phone = cleanTxt(b.phone, 25); if (name.length < 2) return bad('Enter your name.'); if (!email(e)) return bad('Enter a valid email.'); if (phone.replace(/\D/g, '').length < 7) return bad('Enter your phone number.'); if (!okPw(b.password)) return bad('Password must be 8 to 100 characters.');
    if (await env.DB.prepare('SELECT 1 x FROM sellers WHERE email=?').bind(e).first()) return bad('That email already has a seller account. Please sign in.', 409);
    const salt = newSalt(), id = rid('s_'); await env.DB.prepare('INSERT INTO sellers (id,email,name,phone,pass_hash,salt,created) VALUES (?,?,?,?,?,?,?)').bind(id, e, name, phone, await hashPw(b.password, salt), salt, Date.now()).run();
    return J({ ok: true }, 200, { 'set-cookie': await cookieOf(id) });
  }
  if (a === 'login' && m === 'POST') {
    const e = low(b.email), k1 = 'slogin:' + e, k2 = 'sloginip:' + ip(req); if (await blocked(env, k1, 8) || await blocked(env, k2, 30)) return bad('Too many attempts. Wait 15 minutes and try again.', 429);
    const u = await env.DB.prepare('SELECT * FROM sellers WHERE email=?').bind(e).first();
    if (!u || u.disabled || (await hashPw(String(b.password || ''), u.salt)) !== u.pass_hash) { await hit(env, k1, 8, 900000); await hit(env, k2, 30, 900000); return bad('Wrong email or password.', 401); }
    await env.DB.prepare('UPDATE sellers SET last_login=? WHERE id=?').bind(Date.now(), u.id).run(); return J({ ok: true }, 200, { 'set-cookie': await cookieOf(u.id) });
  }
  if (a === 'logout' && m === 'POST') return J({ ok: true }, 200, { 'set-cookie': sCookie('', 0) });
  if (a === 'forgot' && m === 'POST') {
    const e = low(b.email), neutral = J({ ok: true, message: 'If that email has a seller account, a reset link is on its way.' }); if (await hit(env, 'sforgot:' + ip(req), 5, 3600000)) return neutral;
    const u = email(e) && await env.DB.prepare('SELECT id, name FROM sellers WHERE email=? AND disabled=0').bind(e).first();
    if (u) { const tok = rid('') + rid(''); await env.DB.prepare('INSERT INTO resets (id,user_id,token_hash,expires,created) VALUES (?,?,?,?,?)').bind(rid('r_'), 'seller:' + u.id, await sha256(tok), Date.now() + 3600000, Date.now()).run(); await sendMail(env, e, 'Reset your Subwares seller password', 'Hello ' + (u.name || '') + ',\n\nUse this link within one hour to choose a new password:\n' + origin + '/shop/sell#reset=' + tok + '\n\nIf you did not ask for this, ignore this email.'); }
    return neutral;
  }
  if (a === 'reset' && m === 'POST') {
    if (!okPw(b.password)) return bad('Password must be 8 to 100 characters.');
    const r = await env.DB.prepare("SELECT * FROM resets WHERE token_hash=? AND used=0 AND expires>? AND user_id LIKE 'seller:%'").bind(await sha256(String(b.token || '')), Date.now()).first(); if (!r) return bad('This reset link is invalid or has expired.', 400);
    const salt = newSalt(); await env.DB.prepare('UPDATE sellers SET pass_hash=?, salt=? WHERE id=?').bind(await hashPw(b.password, salt), salt, r.user_id.slice(7)).run(); await env.DB.prepare('UPDATE resets SET used=1 WHERE id=?').bind(r.id).run(); return J({ ok: true });
  }
  const u = await sWho(env, req); if (!u) return bad('Please sign in.', 401);
  if (a === 'me' && m === 'GET') {
    const items = ((await env.DB.prepare('SELECT * FROM shop_items WHERE seller_id=? ORDER BY created DESC LIMIT 200').bind(u.id).all()).results || []).map(shape);
    const sales = [];
    for (const r of ((await env.DB.prepare("SELECT code,status,paid_at,created,items FROM orders WHERE items LIKE ? AND status NOT IN ('awaiting_payment','failed') ORDER BY created DESC LIMIT 60").bind('%"seller_id":"' + u.id + '"%').all()).results || [])) for (const i of (parse(r.items) || [])) if (i.seller_id === u.id) sales.push({ code: r.code, status: r.status, paid: !!r.paid_at, date: r.paid_at || r.created, title: i.title, qty: i.qty, price: i.price });
    return J({ seller: { name: u.name, email: u.email, phone: u.phone }, items, sales, cats: CATS, conds: CONDS, approval: (await settings(env)).approval });
  }
  if (m !== 'POST') return bad('Not found', 404);
  if (a === 'image') {
    const mime = str(b.mime, 30); if (!MIMES[mime]) return bad('Use a JPG, PNG or WebP photo.'); if (await hit(env, 'simg:' + u.id, 80, 86400000)) return bad('Upload limit reached for today.', 429);
    const data = String(b.data || '').replace(/^data:[^,]*,/, '').replace(/\s/g, ''); if (!/^[A-Za-z0-9+/]+=*$/.test(data)) return bad('That file could not be read.');
    const size = Math.floor(data.length * 3 / 4); if (size > 700 * 1024) return bad('Photo is too large (max 700 KB). It is shrunk automatically; try a different one.');
    const id = rid('m_'); await env.DB.prepare('INSERT INTO media (id,name,mime,size,alt,data,created,by) VALUES (?,?,?,?,?,?,?,?)').bind(id, 'device photo', mime, size, '', data, Date.now(), 'seller:' + u.id).run(); return J({ ok: true, url: '/media/' + id });
  }
  if (a === 'item') {
    const shop = await settings(env), f = itemFields(b, shop); if (typeof f === 'string') return bad(f);
    const now = Date.now(), status = shop.approval ? 'pending' : 'live';
    if (b.id) {
      const ex = await env.DB.prepare('SELECT id FROM shop_items WHERE id=? AND seller_id=?').bind(str(b.id, 40), u.id).first(); if (!ex) return bad('Not found.', 404);
      await env.DB.prepare('UPDATE shop_items SET title=?,cat=?,brand=?,cond=?,price=?,qty=?,descr=?,specs=?,images=?,status=?,updated=? WHERE id=?').bind(f.title, f.cat, f.brand, f.cond, f.price, f.qty, f.descr, f.specs, JSON.stringify(f.images), status, now, ex.id).run();
      if (shop.approval) { const to = await notifyTo(env); if (to) await sendMail(env, to, '[Subwares Shop] Listing changed, approve again: ' + f.title, 'Seller: ' + u.name + ' <' + u.email + '>\nReview it in the dashboard under Shop > Listings.'); }
      return J({ ok: true, id: ex.id, status });
    }
    if ((await env.DB.prepare('SELECT COUNT(*) c FROM shop_items WHERE seller_id=?').bind(u.id).first()).c >= 100) return bad('You have reached the limit of 100 listings.');
    if (await hit(env, 'sitem:' + u.id, 40, 86400000)) return bad('Too many listings today. Try again tomorrow.', 429);
    const id = 'i_' + randCode(8).toLowerCase(); await env.DB.prepare('INSERT INTO shop_items (id,seller_id,title,cat,brand,cond,price,qty,descr,specs,images,status,featured,created,updated) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,0,?,?)').bind(id, u.id, f.title, f.cat, f.brand, f.cond, f.price, f.qty, f.descr, f.specs, JSON.stringify(f.images), status, now, now).run();
    const to = await notifyTo(env); if (to && shop.approval) await sendMail(env, to, '[Subwares Shop] New listing to approve: ' + f.title, 'Seller: ' + u.name + ' <' + u.email + '> ' + u.phone + '\nPrice: ' + money(f.price) + '\n\nReview it in the dashboard under Shop > Listings.');
    return J({ ok: true, id, status });
  }
  if (a === 'item/delete') { await env.DB.prepare('DELETE FROM shop_items WHERE id=? AND seller_id=?').bind(str(b.id, 40), u.id).run(); return J({ ok: true }); }
  if (a === 'item/sold') { await env.DB.prepare("UPDATE shop_items SET status='sold', qty=0, updated=? WHERE id=? AND seller_id=?").bind(Date.now(), str(b.id, 40), u.id).run(); return J({ ok: true }); }
  if (a === 'profile') { const name = cleanTxt(b.name, 80), phone = cleanTxt(b.phone, 25); if (name.length < 2) return bad('Enter your name.'); await env.DB.prepare('UPDATE sellers SET name=?, phone=? WHERE id=?').bind(name, phone, u.id).run(); return J({ ok: true }); }
  return bad('Not found', 404);
}

// ---------- dashboard (owner and admins) ----------
export async function shopAdmin(req, env, a, m, u, b) {
  const now = Date.now(), origin = new URL(req.url).origin;
  if (a === 'shop/settings' && m === 'GET') return J({ settings: await settings(env) });
  if (a === 'shop/settings' && m === 'POST') {
    const cur = await settings(env), sig = /^\/media\/[A-Za-z0-9_-]+$/.test(b.signature || '') ? b.signature : b.signature === '' ? '' : cur.signature;
    const n = { signature: sig, signatoryTitle: cleanTxt(b.signatoryTitle, 80) || DEF.signatoryTitle, deliveryFee: Math.max(0, Math.min(10000000, Math.floor(+b.deliveryFee) || 0)), podEnabled: !!b.podEnabled, approval: !!b.approval, receiptNote: str(b.receiptNote, 400).replace(/\n/g, ' '), deliveryNote: str(b.deliveryNote, 300).replace(/\n/g, ' ') || DEF.deliveryNote };
    await env.DB.prepare("INSERT INTO meta (k, v) VALUES ('shop', ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(JSON.stringify(n)).run(); return J({ ok: true, settings: n });
  }
  if (a === 'shop/items' && m === 'GET') {
    const rows = ((await env.DB.prepare('SELECT i.*, s.name AS seller_name, s.email AS seller_email FROM shop_items i LEFT JOIN sellers s ON s.id=i.seller_id ORDER BY (i.status=\'pending\') DESC, i.created DESC LIMIT 400').all()).results || []).map(shape);
    return J({ items: rows, cats: CATS, conds: CONDS });
  }
  if (a === 'shop/item' && m === 'POST') {
    const f = itemFields(b, {}); if (typeof f === 'string') return bad(f);
    const imgsOk = (Array.isArray(b.images) ? b.images : []).filter(x => /^\/media\/[A-Za-z0-9_-]+$/.test(x)).slice(0, 4);
    if (b.id) { const ex = await env.DB.prepare('SELECT id FROM shop_items WHERE id=?').bind(str(b.id, 40)).first(); if (!ex) return bad('Not found', 404); await env.DB.prepare('UPDATE shop_items SET title=?,cat=?,brand=?,cond=?,price=?,qty=?,descr=?,specs=?,images=?,featured=?,updated=? WHERE id=?').bind(f.title, f.cat, f.brand, f.cond, f.price, f.qty, f.descr, f.specs, JSON.stringify(imgsOk), b.featured ? 1 : 0, now, ex.id).run(); return J({ ok: true, id: ex.id }); }
    const id = 'i_' + randCode(8).toLowerCase(); await env.DB.prepare("INSERT INTO shop_items (id,seller_id,title,cat,brand,cond,price,qty,descr,specs,images,status,featured,created,updated) VALUES (?,NULL,?,?,?,?,?,?,?,?,?,'live',?,?,?)").bind(id, f.title, f.cat, f.brand, f.cond, f.price, f.qty, f.descr, f.specs, JSON.stringify(imgsOk), b.featured ? 1 : 0, now, now).run(); return J({ ok: true, id });
  }
  if (a === 'shop/item/status' && m === 'POST') { if (!['live', 'pending', 'rejected', 'hidden', 'sold'].includes(b.status)) return bad('Bad status.'); await env.DB.prepare('UPDATE shop_items SET status=?, updated=? WHERE id=?').bind(b.status, now, str(b.id, 40)).run(); return J({ ok: true }); }
  if (a === 'shop/item/delete' && m === 'POST') { await env.DB.prepare('DELETE FROM shop_items WHERE id=?').bind(str(b.id, 40)).run(); return J({ ok: true }); }
  if (a === 'shop/orders' && m === 'GET') {
    const rows = ((await env.DB.prepare("SELECT * FROM orders WHERE status!='failed' ORDER BY created DESC LIMIT 200").all()).results || []);
    return J({ orders: await Promise.all(rows.map(async r => ({ ...r, items: parse(r.items) || [], link: '/shop/order/' + r.code + '?k=' + await otok(env, r.code) }))) });
  }
  if (a === 'shop/order/update' && m === 'POST') {
    const code = str(b.code, 30), o = await loadOrder(env, code); if (!o) return bad('Not found', 404);
    if (b.action === 'paid') { if (!o.paid_at) await markPaid(env, origin, code, null); }
    else if (b.action === 'delivered') await env.DB.prepare("UPDATE orders SET status='delivered', updated=? WHERE code=?").bind(now, code).run();
    else if (b.action === 'cancel') { if (o.paid_at) return bad('A paid order cannot be cancelled here. Refund it in Paystack first, then add a note.'); await env.DB.prepare("UPDATE orders SET status='cancelled', updated=? WHERE code=?").bind(now, code).run(); await giveStock(env, o); }
    if (b.note !== undefined) await env.DB.prepare('UPDATE orders SET admin_note=?, updated=? WHERE code=?').bind(str(b.note, 500), now, code).run();
    return J({ ok: true });
  }
  if (a === 'shop/sellers' && m === 'GET') return J({ sellers: (await env.DB.prepare('SELECT s.id,s.email,s.name,s.phone,s.disabled,s.created,s.last_login,(SELECT COUNT(*) FROM shop_items i WHERE i.seller_id=s.id) AS items FROM sellers s ORDER BY s.created DESC LIMIT 300').all()).results || [] });
  if (a === 'shop/seller/update' && m === 'POST') { await env.DB.prepare('UPDATE sellers SET disabled=? WHERE id=?').bind(b.disabled ? 1 : 0, str(b.id, 40)).run(); return J({ ok: true }); }
  if (a === 'shop/stats' && m === 'GET') { const q = async s => (await env.DB.prepare(s).first()).c; return J({ pending: await q("SELECT COUNT(*) c FROM shop_items WHERE status='pending'"), open: await q("SELECT COUNT(*) c FROM orders WHERE status IN ('paid','pod')") }); }
  return null;
}
