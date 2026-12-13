import { DatabaseSync } from 'node:sqlite';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('/opt/npm-tools/node_modules/playwright');
import worker from '../src/worker.js';
const db = new DatabaseSync(':memory:'); const nz = a => a.map(x => x === undefined ? null : x);
const mk = (st, a) => ({ first: async () => st.get(...a) || null, all: async () => ({ results: st.all(...a) }), run: async () => { const r = st.run(...a); return { meta: { changes: r.changes } }; }, _run: () => st.run(...a) });
const DB = { prepare(sql) { const st = db.prepare(sql); return Object.assign(mk(st, []), { bind(...a) { return mk(st, nz(a)); } }); }, async batch(l) { for (const s of l) s._run(); return []; } };
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const env = { DB, JWT_SECRET: 's', SETUP_CODE: 'letmein', ASSETS: { fetch: async req => { let p = new URL(req.url).pathname; if (p.endsWith('/')) p += 'index.html'; const f = path.join('public', p); return fs.existsSync(f) ? new Response(fs.readFileSync(f), { headers: { 'content-type': types[path.extname(f)] || 'text/plain' } }) : new Response('nf', { status: 404 }); } } };
const srv = http.createServer(async (q, s) => { const ch = []; for await (const c of q) ch.push(c); const r = await worker.fetch(new Request('http://localhost:8799' + q.url, { method: q.method, headers: q.headers, body: ['GET', 'HEAD'].includes(q.method) ? undefined : Buffer.concat(ch) }), env); const h = {}; r.headers.forEach((v, k) => { h[k] = v; }); const sc = r.headers.get('set-cookie'); if (sc) h['set-cookie'] = sc.replace('; Secure', ''); s.writeHead(r.status, h); s.end(Buffer.from(await r.arrayBuffer())); }).listen(8799);
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1280, height: 800 } }); const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error' && !/fonts|ERR_|Failed to load/.test(m.text())) errs.push(m.text()); });
await pg.goto('http://localhost:8799/admin/'); await pg.waitForSelector('text=Create the owner account');
const ins = pg.locator('form input'); await ins.nth(0).fill('letmein'); await ins.nth(1).fill('Boss'); await ins.nth(2).fill('boss@x.com'); await ins.nth(3).fill('password1'); await pg.click('text=Create account');
await pg.waitForSelector('text=Welcome, Boss'); ok(true, 'setup + dashboard');
await pg.screenshot({ path: '/tmp/ad-dash.png' });
await pg.click('.side a:has-text("Home page")'); await pg.waitForSelector('text=Save draft');
await pg.locator('label.f:has-text("Headline") input').first().fill('Edited from the dashboard'); await pg.click('text=Save draft'); await pg.waitForSelector('.toast');
let vis = await (await fetch('http://localhost:8799/')).text(); ok(!vis.includes('Edited from the dashboard'), 'draft not public');
await pg.click('#pubbtn'); await pg.waitForSelector('text=Publish now'); await pg.click('text=Publish now'); await pg.waitForSelector('text=Live now');
vis = await (await fetch('http://localhost:8799/')).text(); ok(vis.includes('Edited from the dashboard'), 'published from dashboard');
// add a product with image upload
await pg.click('.side a:has-text("Products"):not(:has-text("page"))'); await pg.click('text=Add new'); await pg.waitForSelector('text=Save draft');
await pg.locator('label.f:has-text("Name") input').first().fill('Test Gadget');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'); fs.writeFileSync('/tmp/t.png', png);
const fc = pg.waitForEvent('filechooser'); await pg.click('text=Choose image'); await pg.click('text=Upload new'); (await fc).setFiles('/tmp/t.png'); await pg.waitForSelector('.mf img', { timeout: 8000 }); ok(true, 'image uploaded and picked');
await pg.click('text=Save draft'); await pg.waitForSelector('text=Test Gadget'); await pg.click('#pubbtn'); await pg.click('text=Publish now'); await pg.waitForSelector('text=Live now');
vis = await (await fetch('http://localhost:8799/products')).text(); ok(vis.includes('Test Gadget') && vis.includes('/media/'), 'product with image public');
// public pages screens + contact + repair
const pub = await b.newPage({ viewport: { width: 1280, height: 800 } }); pub.on('pageerror', e => errs.push(e.message));
await pub.goto('http://localhost:8799/'); await pub.screenshot({ path: '/tmp/pub-home.png', fullPage: true });
await pub.goto('http://localhost:8799/contact'); await pub.fill('[name=name]', 'Ada'); await pub.fill('[name=email]', 'ada@x.com'); await pub.fill('[name=message]', 'Hello there, need help'); await pub.click('#cf button'); await pub.waitForSelector('.msg.ok'); ok(true, 'contact form works');
await pub.goto('http://localhost:8799/repairs'); await pub.fill('[name=name]', 'Tom'); await pub.fill('[name=phone]', '08031234567'); await pub.fill('[name=device]', 'HP'); await pub.fill('[name=issue]', 'No power at all'); await pub.click('#rf button'); await pub.waitForSelector('.track'); const code = await pub.textContent('.track'); ok(/SW-/.test(code), 'repair booked ' + code);
await pg.click('.side a:has-text("Enquiries")'); await pg.waitForSelector('text=Hello there'); ok(true, 'enquiry in dashboard');
await pg.click('.side a[data-v=rep]'); await pg.waitForSelector('text=' + code); await pg.screenshot({ path: '/tmp/ad-rep.png' }); ok(true, 'repair in dashboard');
// mobile
const mob = await b.newPage({ viewport: { width: 390, height: 800 } }); await mob.goto('http://localhost:8799/'); ok(await mob.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'public home no horizontal scroll on phone');
await mob.screenshot({ path: '/tmp/pub-mob.png' }); await mob.click('.burger'); ok(await mob.isVisible('nav.m >> text=Services'), 'mobile menu opens');
for (const u of ['/services', '/products', '/about', '/contact', '/repairs', '/learn']) { await mob.goto('http://localhost:8799' + u); if (!(await mob.evaluate(() => document.documentElement.scrollWidth <= innerWidth))) { ok(false, 'overflow on ' + u); } }
const am = await b.newPage({ viewport: { width: 390, height: 800 } }); await am.goto('http://localhost:8799/admin/'); await am.waitForSelector('text=Subwares dashboard'); ok(await am.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'admin login fits phone');
ok(!errs.length, 'no browser errors ' + errs.join('|'));
console.log(fail ? fail + ' FAILED' : 'ALL PASSED'); await b.close(); srv.close(); process.exit(fail ? 1 : 0);
