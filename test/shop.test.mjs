import { DatabaseSync } from 'node:sqlite';
import worker from '../src/worker.js';
import fs from 'node:fs';
import crypto from 'node:crypto';
const db = new DatabaseSync(':memory:');
const nz = a => a.map(x => x === undefined ? null : x);
const mk = (st, a) => ({ first: async () => st.get(...a) || null, all: async () => ({ results: st.all(...a) }), run: async () => { const r = st.run(...a); return { meta: { changes: r.changes } }; }, _run: () => st.run(...a) });
const DB = { prepare(sql) { const st = db.prepare(sql); return Object.assign(mk(st, []), { bind(...a) { return mk(st, nz(a)); } }); }, async batch(l) { for (const s of l) s._run(); return []; } };
const mails = []; const realFetch = globalThis.fetch; const PS = { inits: [], verify: {} }; globalThis.fetch = async (u, o) => { if (String(u).includes('api.paystack.co/transaction/initialize')) { const b = JSON.parse(o.body); PS.inits.push(b); return new Response(JSON.stringify({ status: true, data: { authorization_url: 'https://checkout.paystack.com/' + b.reference, reference: b.reference } }), { status: 200 }); } if (String(u).includes('api.paystack.co/transaction/verify/')) { const ref = decodeURIComponent(String(u).split('/verify/')[1]); return new Response(JSON.stringify(PS.verify[ref] ? { status: true, data: PS.verify[ref] } : { status: false, message: 'Transaction reference not found' }), { status: PS.verify[ref] ? 200 : 400 }); } if (String(u).includes('resend')) { mails.push(JSON.parse(o.body)); return new Response('{}', { status: 200 }); } return realFetch(u, o); };
const env = { DB, JWT_SECRET: 'test-secret', SETUP_CODE: 'letmein', RESEND_API_KEY: 'rk', MAIL_FROM: 'S <n@x.com>', ASSETS: { fetch: async (rq) => new URL(rq.url).pathname === '/brand/logo.jpg' ? new Response(fs.readFileSync(new URL('../public/brand/logo.jpg', import.meta.url))) : new Response('admin-shell') } };
let fail = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (!c && x ? ' ' + JSON.stringify(x).slice(0, 300) : '')); if (!c) fail++; };
const jar = {};
const call = async (who, method, path, body, hdr = {}) => { const r = await worker.fetch(new Request('https://x.test' + path, { method, headers: { 'content-type': 'application/json', 'x-sw': '1', 'cf-connecting-ip': hdr.ip || '1.1.1.1', ...(jar[who] ? { cookie: jar[who] } : {}) }, body: body ? JSON.stringify(body) : undefined }), env); const sc = r.headers.get('set-cookie'); if (sc) jar[who] = sc.split(';')[0]; const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch (e) {} return { s: r.status, j, t, h: r.headers }; };

env.NOTIFY_EMAIL = 'owner@x.com';
// tiny valid PNG
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64').toString('base64');
let r = await call('', 'GET', '/'); ok(r.t.includes('Subwares Shop') && r.t.includes('href="/shop"'), 'home has shop summary with link');
ok(r.t.includes('RC 10094970'), 'RC number on the site (footer)');
r = await call('', 'GET', '/shop'); ok(r.s === 200 && r.t.includes('Computers, laptops and devices') && r.t.includes('data-view="store"'), 'shop page renders'); ok(r.t.includes('No devices match yet'), 'empty shop message');
r = await call('', 'GET', '/about'); ok(r.t.includes('RC 10094970'), 'RC on about page');
for (const p of ['/shop/cart', '/shop/sell', '/shop/orders', '/shop-static/shop.js']) { r = await call('', 'GET', p); ok(r.s === 200, 'GET ' + p); }
r = await call('o', 'POST', '/api/auth/setup', { code: 'letmein', name: 'Boss', email: 'o@x.com', password: 'password1' }); ok(r.s === 200, 'owner');
r = await call('o', 'GET', '/api/admin/docs'); ok(r.j.docs.find(d => d.id === 'cfg:nav').data.items.includes('Shop | /shop'), 'Shop added to menu');
// admin item
r = await call('o', 'POST', '/api/admin/media', { name: 'p.png', mime: 'image/png', data: PNG }); const adminImg = r.j.url; ok(adminImg, 'admin image');
r = await call('o', 'POST', '/api/admin/shop/item', { title: 'HP EliteBook 840 G5 Core i7', cat: 'laptops', cond: 'uk-used', brand: 'HP', price: 250000, qty: 3, descr: 'Clean UK used laptop.', specs: 'Processor: Intel Core i7-8650U\nRAM: 16GB\nStorage: 512GB SSD', images: [adminImg], featured: true }); ok(r.s === 200 && r.j.id, 'admin creates live item', r.j); const id1 = r.j.id;
r = await call('o', 'POST', '/api/admin/shop/item', { title: 'x', cat: 'laptops', cond: 'new', price: 5, qty: 1 }); ok(r.s === 400, 'bad item refused');
r = await call('', 'GET', '/shop'); ok(r.t.includes('HP EliteBook 840 G5') && r.t.includes('NGN 250,000') && r.t.includes('data-add="' + id1 + '"'), 'item on shop page');
r = await call('', 'GET', '/shop?q=elitebook&cat=laptops&cond=uk-used'); ok(r.t.includes('HP EliteBook') && r.t.includes('1 device found'), 'search + filters');
r = await call('', 'GET', '/shop?q=printer'); ok(r.t.includes('0 devices found'), 'search miss');
r = await call('', 'GET', '/'); ok(r.t.includes('HP EliteBook') && r.t.includes('shop-static/shop.js'), 'home shows latest device');
r = await call('', 'GET', '/shop/item/' + id1); ok(r.s === 200 && r.t.includes('Processor') && r.t.includes('application/ld+json') && r.t.includes('Shop now'), 'item page');
r = await call('', 'GET', '/shop/item/nope'); ok(r.s === 404, 'missing item 404');
r = await call('', 'GET', '/sitemap.xml'); ok(r.t.includes('/shop/item/' + id1), 'sitemap lists item');
// seller
r = await call('s', 'POST', '/api/shop/seller/register', { name: 'Ibrahim', email: 'i@x.com', phone: '08011112222', password: 'short' }); ok(r.s === 400, 'weak seller password');
r = await call('s', 'POST', '/api/shop/seller/register', { name: 'Ibrahim', email: 'i@x.com', phone: '08011112222', password: 'password1' }); ok(r.s === 200 && jar.s && jar.s.startsWith('ss='), 'seller registers + cookie');
r = await call('s2', 'POST', '/api/shop/seller/register', { name: 'Ibrahim', email: 'i@x.com', phone: '08011112222', password: 'password1' }); ok(r.s === 409, 'duplicate seller refused');
r = await call('s2', 'POST', '/api/shop/seller/login', { email: 'i@x.com', password: 'wrongpass' }); ok(r.s === 401, 'seller bad login');
r = await call('s2', 'POST', '/api/shop/seller/login', { email: 'i@x.com', password: 'password1' }); ok(r.s === 200, 'seller login');
r = await call('', 'GET', '/api/shop/seller/me'); ok(r.s === 401, 'seller area needs login');
r = await call('s', 'POST', '/api/shop/seller/image', { mime: 'image/png', data: PNG }); ok(r.s === 200 && r.j.url, 'seller uploads photo'); const simg = r.j.url;
r = await call('s', 'POST', '/api/shop/seller/image', { mime: 'text/html', data: PNG }); ok(r.s === 400, 'seller image type check');
const m0 = mails.length;
r = await call('s', 'POST', '/api/shop/seller/item', { title: 'Canon PIXMA G3411 Printer', cat: 'printers', cond: 'new', brand: 'Canon', price: 85000, qty: 2, descr: 'Ink tank all-in-one.', specs: 'Type: Ink tank\nWireless: Yes', images: [simg, 'https://evil.example/x.png'] }); ok(r.s === 200 && r.j.status === 'pending', 'seller item pending', r.j); const id2 = r.j.id;
ok(mails.length > m0, 'owner notified of new listing');
r = await call('', 'GET', '/shop?q=canon'); ok(r.t.includes('0 devices found'), 'pending item hidden from shop');
r = await call('', 'GET', '/shop/item/' + id2); ok(r.s === 404, 'pending item page hidden');
r = await call('s', 'GET', '/api/shop/seller/me'); ok(r.j.items.length === 1 && r.j.items[0].images.length === 1, 'seller sees own item, foreign image url dropped');
r = await call('o', 'GET', '/api/admin/shop/items'); ok(r.j.items[0].id === id2 && r.j.items[0].seller_name === 'Ibrahim', 'admin sees pending first');
r = await call('o', 'POST', '/api/admin/shop/item/status', { id: id2, status: 'live' }); ok(r.s === 200, 'approve');
r = await call('', 'GET', '/shop?q=canon'); ok(r.t.includes('Canon PIXMA'), 'approved item shown');
r = await call('', 'GET', '/shop/item/' + id2); ok(r.t.includes('Sold by Ibrahim'), 'seller shown on item');
r = await call('s2', 'POST', '/api/shop/seller/item', { id: id2, title: 'Canon PIXMA G3411 Printer', cat: 'printers', cond: 'new', price: 85000, qty: 3, images: [simg] }); ok(r.s === 200 && r.j.status === 'pending', 'seller edits own item, goes back to approval');
r = await call('s3', 'POST', '/api/shop/seller/register', { name: 'Other', email: 'z@x.com', phone: '08033334444', password: 'password1' });
r = await call('s3', 'POST', '/api/shop/seller/item', { id: id2, title: 'Hijack attempt', cat: 'printers', cond: 'new', price: 1000, qty: 1 }); ok(r.s === 404, "cannot edit another seller's item");
await call('o', 'POST', '/api/admin/shop/item/status', { id: id2, status: 'live' });
// cart pricing
r = await call('', 'POST', '/api/shop/cart/price', { items: [{ id: id1, qty: 2, price: 1 }, { id: 'nope', qty: 1 }, { id: id1, qty: 1 }] }); ok(r.j.items.length === 1 && r.j.items[0].price === 250000 && r.j.subtotal === 500000 && r.j.problems.length === 1, 'server prices the cart (browser price ignored)', r.j);
r = await call('', 'POST', '/api/shop/cart/price', { items: [{ id: id1, qty: 99 }] }); ok(r.j.items[0].qty === 3, 'qty capped to stock');
// orders
const buyer = { name: 'Amina Bello', email: 'amina@x.com', phone: '08031234567', address: '12 Allen Avenue', city: 'Ikeja', state: 'Lagos' };
r = await call('', 'POST', '/api/shop/order', { items: [{ id: id1, qty: 1 }], buyer: { ...buyer, email: 'bad' }, method: 'pod' }); ok(r.s === 400, 'buyer validation');
r = await call('', 'POST', '/api/shop/order', { items: [{ id: id1, qty: 1 }], buyer, method: 'paystack' }); ok(r.s === 503, 'card refused until key is set');
const m1 = mails.length;
r = await call('', 'POST', '/api/shop/order', { items: [{ id: id1, qty: 1 }, { id: id2, qty: 1 }], buyer, method: 'pod' }); ok(r.s === 200 && /^SWS-/.test(r.j.code) && r.j.url.includes('k='), 'pay-on-delivery order placed', r.j); const pod = r.j;
ok(mails.length >= m1 + 3, 'buyer, owner and seller emailed'); ok(mails.some(m => m.to[0] === 'i@x.com' && /ordered/.test(m.subject)), 'seller told');
r = await call('', 'GET', '/shop/item/' + id1); ok(r.t.includes('Only 2 left'), 'stock reduced');
r = await call('', 'GET', pod.url); ok(r.s === 200 && r.t.includes('ORDER CONFIRMATION') && r.t.includes('PAY ON DELIVERY') && !r.t.includes('<svg viewBox="-76'), 'POD page: no stamp yet');
r = await call('', 'GET', '/shop/order/' + pod.code + '?k=wrong'); ok(r.s === 404, 'wrong token refused');
r = await call('', 'GET', '/shop/orders'); r = await call('', 'POST', '/api/shop/order/lookup', { code: pod.code, email: 'nobody@x.com' }); ok(r.s === 404, 'lookup wrong email'); r = await call('', 'POST', '/api/shop/order/lookup', { code: pod.code, email: 'AMINA@x.com' }); ok(r.s === 200 && r.j.url === pod.url, 'lookup right email');
let pr = await worker.fetch(new Request('https://x.test/shop/receipt/' + pod.code + '.pdf?k=' + pod.url.split('k=')[1]), env); let pb = Buffer.from(await pr.arrayBuffer()); ok(pr.status === 200 && pb.slice(0, 5).toString() === '%PDF-' && pr.headers.get('content-disposition').includes('Order-'), 'POD confirmation PDF'); fs.writeFileSync('/tmp/pod.pdf', pb);
r = await call('', 'GET', '/shop/verify/' + pod.code); ok(r.t.includes('No paid order found'), 'unpaid order is not a receipt');
// mark paid by admin -> stamped receipt
r = await call('o', 'POST', '/api/admin/shop/settings', { signature: adminImg, signatoryTitle: 'Sales Manager', deliveryFee: 0, podEnabled: true, approval: true }); ok(r.s === 200 && r.j.settings.signatoryTitle === 'Sales Manager', 'settings saved');
const m2 = mails.length; r = await call('o', 'POST', '/api/admin/shop/order/update', { code: pod.code, action: 'paid' }); ok(r.s === 200, 'admin marks paid'); ok(mails.length > m2, 'receipt emailed on paid');
r = await call('', 'GET', pod.url); ok(r.t.includes('>RECEIPT<') && r.t.includes('stat2 paid') && r.t.includes('<svg viewBox="-76') && r.t.includes('Sales Manager') && r.t.includes(adminImg) && !r.t.includes('SIGNED'), 'paid page: stamp, signature, signatory');
r = await call('', 'GET', '/shop/verify/' + pod.code); ok(r.t.includes('This receipt is genuine') && r.t.includes('RC 10094970'), 'verify page');
pr = await worker.fetch(new Request('https://x.test/shop/receipt/' + pod.code + '.pdf?k=' + pod.url.split('k=')[1]), env); pb = Buffer.from(await pr.arrayBuffer()); ok(pr.headers.get('content-disposition').includes('Receipt-') && pb.length > 20000, 'paid receipt PDF'); fs.writeFileSync('/tmp/paid.pdf', pb);
// cancel flow restocks
r = await call('', 'POST', '/api/shop/order', { items: [{ id: id1, qty: 2 }], buyer, method: 'pod' }); const o2 = r.j; r = await call('', 'GET', '/shop/item/' + id1); ok(r.t.includes('sold') || r.t.includes('Sold') || r.t.includes('This device has been sold'), 'sold out after last units');
r = await call('o', 'POST', '/api/admin/shop/order/update', { code: o2.code, action: 'cancel' }); ok(r.s === 200, 'cancel'); r = await call('', 'GET', '/shop/item/' + id1); ok(r.t.includes('Only 2 left') || r.t.includes('data-add'), 'restocked and live again');
r = await call('o', 'POST', '/api/admin/shop/order/update', { code: pod.code, action: 'cancel' }); ok(r.s === 400, 'paid order cannot be cancelled here');
// Paystack
env.PAYSTACK_SECRET_KEY = 'sk_test_abc';
r = await call('', 'POST', '/api/shop/order', { items: [{ id: id1, qty: 1 }], buyer, method: 'paystack' }); ok(r.s === 200 && r.j.pay.startsWith('https://checkout.paystack.com/'), 'paystack order starts', r.j); const ps = r.j; const init = PS.inits.at(-1);
ok(init.amount === 25000000 && init.currency === 'NGN' && init.email === 'amina@x.com' && init.callback_url === 'https://x.test/shop/pay/callback', 'amount in kobo from server price', init);
r = await call('', 'GET', ps.url); ok(r.t.includes('AWAITING PAYMENT') && r.t.includes('id="retrypay"'), 'awaiting page offers retry');
r = await call('', 'GET', '/shop/pay/callback?reference=' + init.reference); ok(r.s === 302 && r.h.get('location').includes('failed=1'), 'callback without payment does not mark paid');
PS.verify[init.reference] = { status: 'success', amount: 100, currency: 'NGN', reference: init.reference };
r = await call('', 'GET', '/shop/pay/callback?reference=' + init.reference); ok(r.h.get('location').includes('failed=1'), 'wrong amount refused');
PS.verify[init.reference] = { status: 'success', amount: 25000000, currency: 'NGN', reference: init.reference };
const m3 = mails.length; r = await call('', 'GET', '/shop/pay/callback?reference=' + init.reference); ok(r.s === 302 && r.h.get('location').includes('paid=1'), 'verified payment accepted'); ok(mails.length >= m3 + 2, 'paid emails sent');
r = await call('', 'GET', ps.url); ok(r.t.includes('stat2 paid') && r.t.includes('Paystack (' + init.reference), 'receipt shows paystack ref');
const m4 = mails.length; r = await call('', 'GET', '/shop/pay/callback?reference=' + init.reference); ok(mails.length === m4, 'second callback is idempotent');
const raw = JSON.stringify({ event: 'charge.success', data: { reference: init.reference } }), sign = k => crypto.createHmac('sha512', k).update(raw).digest('hex');
let wr = await worker.fetch(new Request('https://x.test/api/shop/webhook', { method: 'POST', headers: { 'x-paystack-signature': 'bad' }, body: raw }), env); ok(wr.status === 401, 'webhook bad signature');
wr = await worker.fetch(new Request('https://x.test/api/shop/webhook', { method: 'POST', headers: { 'x-paystack-signature': sign('sk_test_abc') }, body: raw }), env); ok(wr.status === 200, 'webhook good signature');
// order page self-heals without a webhook
r = await call('', 'POST', '/api/shop/order', { items: [{ id: id2, qty: 1 }], buyer, method: 'paystack' }); const init3 = PS.inits.at(-1); PS.verify[init3.reference] = { status: 'success', amount: 8500000, currency: 'NGN', reference: init3.reference }; r = await call('', 'GET', r.j.url); ok(r.t.includes('stat2 paid'), 'opening the order page verifies payment (no webhook needed)');
// webhook settles an order by itself
r = await call('', 'POST', '/api/shop/order', { items: [{ id: id2, qty: 1 }], buyer, method: 'paystack' }); const init2 = PS.inits.at(-1); PS.verify[init2.reference] = { status: 'success', amount: 8500000, currency: 'NGN', reference: init2.reference };
const raw2 = JSON.stringify({ event: 'charge.success', data: { reference: init2.reference } }); wr = await worker.fetch(new Request('https://x.test/api/shop/webhook', { method: 'POST', headers: { 'x-paystack-signature': crypto.createHmac('sha512', 'sk_test_abc').update(raw2).digest('hex') }, body: raw2 }), env);
r = await call('', 'GET', r.j.url); ok(r.t.includes('stat2 paid'), 'webhook alone marks the order paid');
r = await call('s', 'GET', '/api/shop/seller/me'); ok(r.j.sales.length >= 1 && !JSON.stringify(r.j.sales).includes('amina'), 'seller sees sales without buyer details');
r = await call('o', 'GET', '/api/admin/shop/orders'); ok(r.j.orders.length >= 4 && r.j.orders[0].link.includes('k='), 'admin orders list');
r = await call('o', 'POST', '/api/admin/shop/seller/update', { id: (await call('o', 'GET', '/api/admin/shop/sellers')).j.sellers[0].id, disabled: true }); ok(r.s === 200, 'lock seller');
r = await call('s3', 'GET', '/api/shop/seller/me'); r = await call('', 'POST', '/api/shop/seller/login', { email: 'z@x.com', password: 'password1' }); 
// editor cannot use shop admin
r = await call('o', 'POST', '/api/admin/users', { name: 'Ed', email: 'e@x.com', password: 'password1', role: 'editor' }); r = await call('e', 'POST', '/api/auth/login', { email: 'e@x.com', password: 'password1' }); r = await call('e', 'GET', '/api/admin/shop/orders'); ok(r.s === 403, 'editors blocked from shop admin');
r = await call('', 'GET', '/api/admin/shop/orders'); ok(r.s === 401, 'shop admin needs login');
r = await call('', 'POST', '/api/shop/order', { items: [{ id: id1, qty: 1 }], buyer, method: 'pod' }, { ip: '9.9.9.9' }); const rawNoHdr = await worker.fetch(new Request('https://x.test/api/shop/order', { method: 'POST', body: '{}' }), env); ok(rawNoHdr.status === 403, 'order API needs the x-sw header');
console.log(fail ? fail + ' FAILED' : 'ALL PASSED'); process.exit(fail ? 1 : 0);
