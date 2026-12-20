import { DatabaseSync } from 'node:sqlite';
import worker from '../src/worker.js';
const db = new DatabaseSync(':memory:');
const nz = a => a.map(x => x === undefined ? null : x);
const mk = (st, a) => ({ first: async () => st.get(...a) || null, all: async () => ({ results: st.all(...a) }), run: async () => { const r = st.run(...a); return { meta: { changes: r.changes } }; }, _run: () => st.run(...a) });
const DB = { prepare(sql) { const st = db.prepare(sql); return Object.assign(mk(st, []), { bind(...a) { return mk(st, nz(a)); } }); }, async batch(l) { for (const s of l) s._run(); return []; } };
const mails = []; const realFetch = globalThis.fetch; globalThis.fetch = async (u, o) => { if (String(u).includes('resend')) { mails.push(JSON.parse(o.body)); return new Response('{}', { status: 200 }); } return realFetch(u, o); };
const env = { DB, JWT_SECRET: 'test-secret', SETUP_CODE: 'letmein', RESEND_API_KEY: 'rk', MAIL_FROM: 'S <n@x.com>', ASSETS: { fetch: async () => new Response('admin-shell') } };
let fail = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (!c && x ? ' ' + JSON.stringify(x).slice(0, 300) : '')); if (!c) fail++; };
const jar = {};
const call = async (who, method, path, body, hdr = {}) => { const r = await worker.fetch(new Request('https://x.test' + path, { method, headers: { 'content-type': 'application/json', 'x-sw': '1', 'cf-connecting-ip': hdr.ip || '1.1.1.1', ...(jar[who] ? { cookie: jar[who] } : {}) }, body: body ? JSON.stringify(body) : undefined }), env); const sc = r.headers.get('set-cookie'); if (sc) jar[who] = sc.split(';')[0]; const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch (e) {} return { s: r.status, j, t, h: r.headers }; };

let r = await call('', 'GET', '/'); ok(r.s === 200 && r.t.includes('Subwares Solutions') && r.t.includes('Smart School Timetable'), 'home renders seeded content');
for (const p of ['/services', '/products', '/projects', '/learn', '/about', '/contact', '/repairs', '/track', '/sitemap.xml', '/robots.txt']) { r = await call('', 'GET', p); ok(r.s === 200, 'GET ' + p); }
r = await call('', 'GET', '/nope'); ok(r.s === 404, '404 page');
r = await call('', 'GET', '/products'); ok(r.t.includes('https://timetable.subwares.com'), 'timetable listed as product with link');
r = await call('', 'GET', '/admin/'); ok(r.t === 'admin-shell', 'admin served via assets');
r = await call('', 'GET', '/api/admin/me'); ok(r.s === 401, 'admin API needs login');
r = await call('', 'GET', '/?preview=1'); ok(r.s === 302, 'preview needs login');

r = await call('', 'GET', '/api/auth/state'); ok(r.j.needsSetup === true, 'needs setup');
r = await call('o', 'POST', '/api/auth/setup', { code: 'bad', email: 'o@x.com', password: 'password1' }); ok(r.s === 403, 'bad setup code');
r = await call('o', 'POST', '/api/auth/setup', { code: 'letmein', name: 'Boss', email: 'o@x.com', password: 'password1' }); ok(r.s === 200 && jar.o, 'owner created + cookie');
r = await call('o2', 'POST', '/api/auth/setup', { code: 'letmein', email: 'z@x.com', password: 'password1' }); ok(r.s === 409, 'second setup refused');
r = await call('o', 'GET', '/api/admin/me'); ok(r.j.user.role === 'owner' && r.j.canPublish, 'me');
r = await worker.fetch(new Request('https://x.test/api/admin/doc', { method: 'PUT', headers: { cookie: jar.o, 'content-type': 'application/json' }, body: '{}' }), env); ok(r.status === 403, 'mutation without x-sw header blocked (CSRF)');

// draft vs publish
r = await call('o', 'GET', '/api/admin/docs'); const home = r.j.docs.find(d => d.id === 'page:home'); ok(home && home.status === 'live', 'seed is live');
const nd = { ...home.data, headline: 'A brand new headline XYZ' };
r = await call('o', 'PUT', '/api/admin/doc', { id: 'page:home', data: nd }); ok(r.s === 200, 'save draft');
r = await call('', 'GET', '/'); ok(!r.t.includes('brand new headline XYZ'), 'visitor does not see draft');
r = await call('o', 'GET', '/?preview=1'); ok(r.t.includes('brand new headline XYZ') && r.t.includes('Preview of unpublished') && r.t.includes('href="/services?preview=1"'), 'owner preview shows draft, links keep preview');
r = await call('o', 'GET', '/api/admin/changes'); ok(r.j.changes.length === 1, 'one change pending');
r = await call('o', 'POST', '/api/admin/publish', {}); ok(r.j.published === 1, 'publish');
r = await call('', 'GET', '/'); ok(r.t.includes('brand new headline XYZ'), 'visitor sees after publish');
r = await call('o', 'GET', '/api/admin/versions?id=page:home'); ok(r.j.versions.length === 1, 'version stored'); const vid = r.j.versions[0].id;
await call('o', 'PUT', '/api/admin/doc', { id: 'page:home', data: { ...nd, headline: 'Second' } }); await call('o', 'POST', '/api/admin/publish', {});
r = await call('o', 'POST', '/api/admin/versions/restore', { id: vid }); ok(r.s === 200, 'restore');
r = await call('', 'GET', '/'); ok(r.t.includes('Second'), 'restore only drafts');
await call('o', 'POST', '/api/admin/publish', {}); r = await call('', 'GET', '/'); ok(r.t.includes('brand new headline XYZ'), 'restored version published');

// XSS safety
await call('o', 'PUT', '/api/admin/doc', { id: 'page:about', data: { title: '<script>alert(1)</script>', intro: 'x', body: '<img src=x onerror=alert(1)> [bad](javascript:alert(1)) ![i](javascript:x)', values: '' } });
await call('o', 'POST', '/api/admin/publish', {}); r = await call('', 'GET', '/about');
ok(!r.t.includes('<script>alert(1)') && !r.t.includes('<img src=x') && !/href="javascript/i.test(r.t) && !/src="javascript/i.test(r.t), 'content escaped, js: links blocked');

// items + custom pages
r = await call('o', 'POST', '/api/admin/doc/create', { kind: 'item:project', data: { title: 'Solar logger', category: 'hardware', problem: 'p', solution: 's' } }); ok(r.s === 200, 'create project'); const pid = r.j.id;
r = await call('', 'GET', '/projects'); ok(!r.t.includes('Solar logger'), 'new item hidden until publish');
await call('o', 'POST', '/api/admin/publish', {}); r = await call('', 'GET', '/projects'); ok(r.t.includes('Solar logger'), 'item live after publish');
r = await call('o', 'POST', '/api/admin/doc/delete', { id: pid }); await call('o', 'POST', '/api/admin/publish', {}); r = await call('', 'GET', '/projects'); ok(!r.t.includes('Solar logger'), 'deleted item gone after publish');
r = await call('o', 'POST', '/api/admin/doc/create', { kind: 'page:custom', data: { title: 'Privacy', slug: 'Privacy Policy!', body: '## Hello\n- one' } }); const cid = r.j.id;
await call('o', 'POST', '/api/admin/publish', {}); r = await call('', 'GET', '/p/privacy-policy'); ok(r.s === 200 && r.t.includes('<h2>Hello</h2>'), 'custom page + markdown');
r = await call('', 'GET', '/sitemap.xml'); ok(r.t.includes('/p/privacy-policy'), 'sitemap lists custom page');
r = await call('o', 'POST', '/api/admin/doc/delete', { id: 'cfg:site' }); ok(r.s === 400, 'cannot delete core docs');
r = await call('o', 'POST', '/api/admin/doc/create', { kind: 'item:faq', data: { q: 'draft only', a: 'a' } }); const fid = r.j.id; await call('o', 'POST', '/api/admin/doc/discard', { id: fid }); r = await call('o', 'GET', '/api/admin/docs'); ok(!r.j.docs.find(d => d.id === fid), 'discarding a never-published item removes it');

// custom css owner only + roles
await call('o', 'POST', '/api/admin/users', { email: 'ed@x.com', name: 'Ed', password: 'password1', role: 'editor' });
await call('o', 'POST', '/api/admin/users', { email: 'ad@x.com', name: 'Ad', password: 'password1', role: 'admin' });
r = await call('e', 'POST', '/api/auth/login', { email: 'ed@x.com', password: 'password1' }); ok(r.s === 200, 'editor login');
r = await call('a', 'POST', '/api/auth/login', { email: 'ad@x.com', password: 'password1' }); ok(r.s === 200, 'admin login');
r = await call('e', 'POST', '/api/admin/publish', {}); ok(r.s === 403, 'editor cannot publish');
r = await call('e', 'GET', '/api/admin/users'); ok(r.s === 403, 'editor cannot list users');
const th = (await call('o', 'GET', '/api/admin/docs')).j.docs.find(d => d.id === 'cfg:theme').data;
await call('a', 'PUT', '/api/admin/doc', { id: 'cfg:theme', data: { ...th, customCss: 'body{background:red}' } });
r = await call('o', 'GET', '/api/admin/docs'); ok(!r.j.docs.find(d => d.id === 'cfg:theme').data.customCss, 'admin cannot set custom CSS');
await call('o', 'PUT', '/api/admin/doc', { id: 'cfg:theme', data: { ...th, customCss: 'h1{color:red}</style><script>x</script>' } }); await call('o', 'POST', '/api/admin/publish', {});
r = await call('', 'GET', '/'); ok(r.t.includes('h1{color:red}') && !r.t.includes('</style><script>x'), 'owner custom css applied, style breakout stripped');
await call('e', 'PUT', '/api/admin/doc', { id: 'page:about', data: { title: 'Ed was here', intro: '', body: '', values: '' } }); r = await call('', 'GET', '/about'); ok(!r.t.includes('Ed was here'), 'editor draft not public');
r = await call('o', 'POST', '/api/admin/users/update', { id: (await call('o', 'GET', '/api/admin/me')).j.user && undefined, role: 'admin' }); 
r = await call('o', 'GET', '/api/admin/users'); const me = r.j.users.find(u => u.email === 'o@x.com'); r = await call('o', 'POST', '/api/admin/users/update', { id: me.id, role: 'editor' }); ok(r.s === 400, 'owner cannot demote self');
const edu = (await call('o', 'GET', '/api/admin/users')).j.users.find(u => u.email === 'ed@x.com'); await call('o', 'POST', '/api/admin/users/update', { id: edu.id, disabled: true }); r = await call('e', 'GET', '/api/admin/me'); ok(r.s === 401, 'locked user is out immediately');

// media
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
r = await call('o', 'POST', '/api/admin/media', { name: 't.png', mime: 'image/png', data: png }); ok(r.s === 200, 'upload image'); const mu = r.j.url;
r = await worker.fetch(new Request('https://x.test' + mu), env); ok(r.status === 200 && r.headers.get('content-type') === 'image/png' && (await r.arrayBuffer()).byteLength > 50, 'media served');
r = await call('o', 'POST', '/api/admin/media', { name: 'x.svg', mime: 'image/svg+xml', data: png }); ok(r.s === 400, 'svg refused');
r = await call('o', 'POST', '/api/admin/media', { name: 'big.png', mime: 'image/png', data: 'A'.repeat(1100000) }); ok(r.s === 400, 'oversize refused');

// enquiries
await call('o', 'PUT', '/api/admin/doc', { id: 'cfg:site', data: { ...(await call('o', 'GET', '/api/admin/docs')).j.docs.find(d => d.id === 'cfg:site').data, notifyEmail: 'boss@subwares.com' } });
r = await call('', 'POST', '/api/contact', { name: 'Ada', email: 'ada@x.com', message: 'Need support please', product: 'item:product:p1', kind: 'support' }); ok(r.s === 200, 'contact form');
ok(mails.some(m => m.to[0] === 'boss@subwares.com' && /Support/.test(m.subject) && m.text.includes('item:product:p1')), 'owner emailed with product');
r = await call('', 'POST', '/api/contact', { name: 'Bot', email: 'b@x.com', message: 'spam spam', website: 'x' }); r = await call('o', 'GET', '/api/admin/enquiries'); ok(r.j.enquiries.length === 1, 'honeypot not stored');
r = await call('', 'POST', '/api/contact', { name: '', email: 'bad', message: '' }); ok(r.s === 400, 'validation');
let last; for (let i = 0; i < 10; i++) last = await call('', 'POST', '/api/contact', { name: 'S', email: 's@x.com', message: 'hello there' }, { ip: '9.9.9.9' }); ok(last.s === 429, 'contact rate limit');

// repairs
r = await call('', 'POST', '/api/repair', { name: 'Tom', phone: '08031234567', email: 'tom@x.com', device: 'HP laptop', issue: 'No display' }); ok(r.s === 200 && /^SW-[A-Z0-9]{6}$/.test(r.j.code), 'book repair'); const code = r.j.code;
r = await call('', 'GET', '/track?code=' + code + '&phone=08031234567'); ok(r.t.includes('HP laptop') && r.t.includes('Received'), 'track with code+phone');
r = await call('', 'GET', '/track?code=' + code + '&phone=0000000'); ok(r.t.includes('could not find') && !r.t.includes('HP laptop'), 'wrong phone shows nothing');
mails.length = 0; r = await call('o', 'POST', '/api/admin/repairs/update', { code, status: 'ready', public_note: 'Come collect' }); ok(r.s === 200 && mails.some(m => m.to[0] === 'tom@x.com' && /Ready/.test(m.subject)), 'status change emails customer');
r = await call('', 'GET', '/track?code=' + code + '&phone=08031234567'); ok(r.t.includes('Come collect'), 'public note visible');
r = await call('', 'GET', '/track?code=' + code + '&phone=08031234567'); ok(!r.t.includes('internal'), 'no internal notes leak');

// login rate limit + forgot/reset
for (let i = 0; i < 9; i++) r = await call('x', 'POST', '/api/auth/login', { email: 'ad@x.com', password: 'wrongpass' }, { ip: '5.5.5.5' }); ok(r.s === 429, 'login lockout after repeated failures');
mails.length = 0; r = await call('', 'POST', '/api/auth/forgot', { email: 'nobody@x.com' }); ok(r.s === 200 && !mails.length, 'forgot neutral for unknown email');
r = await call('', 'POST', '/api/auth/forgot', { email: 'o@x.com' }, { ip: '7.7.7.7' }); const tok = (mails[0].text.match(/#reset=(\S+)/) || [])[1]; ok(tok, 'reset email sent');
r = await call('', 'POST', '/api/auth/reset', { token: tok, password: 'newpassword1' }); ok(r.s === 200, 'reset password');
r = await call('', 'POST', '/api/auth/reset', { token: tok, password: 'another123' }); ok(r.s === 400, 'reset link single use');
r = await call('o3', 'POST', '/api/auth/login', { email: 'o@x.com', password: 'newpassword1' }); ok(r.s === 200, 'login with new password');

// ---- upgrade + learn + book
r = await call('', 'GET', '/learn'); ok(r.s === 200 && r.t.includes('learn.subwares.com') && r.t.includes('School of Embedded Systems') && r.t.includes('id="teach"'), 'learn page full');
r = await call('', 'GET', '/book'); ok(r.s === 200 && r.t.includes('/api/book'), 'book page');
r = await call('', 'GET', '/products'); ok(r.t.includes('Subwares Learning Portal'), 'learn listed as product');
r = await call('', 'GET', '/p/privacy'); ok(r.s === 200, 'privacy page'); r = await call('', 'GET', '/p/terms'); ok(r.s === 200, 'terms page');
r = await call('', 'GET', '/'); ok(r.t.includes('#1E88D8') || r.t.includes('#1e88d8'), 'new blue theme applied'); ok(r.t.includes('class="ld"') || r.t.includes('class="ld '), 'loader present');
r = await call('', 'POST', '/api/book', { name: '', email: 'bad' }); ok(r.s === 400, 'book validates');
const m0 = mails.length;
r = await call('', 'POST', '/api/book', { name: 'Ada', email: 'ada@x.com', phone: '08011111111', message: 'Need a website for my shop', service: '', ip: '' }, { ip: '7.7.7.7' }); ok(r.s === 200, 'book accepted', r.j);
ok(mails.length > m0, 'book emails sent');
r = await call('', 'POST', '/api/contact', { name: 'Tutor', email: 't@x.com', message: 'I can teach electronics well', kind: 'teach', ip: '' }, { ip: '8.8.8.8' }); ok(r.s === 200, 'teach application accepted', r.j);
r = await call('o', 'GET', '/api/admin/docs'); ok(r.j.docs.some(d => d.id === 'page:custom:privacy'), 'privacy doc in admin'); ok(r.j.docs.filter(d => d.id === 'page:learn').length === 1, 'single learn doc');
r = await call('', 'GET', '/brand/logo.jpg'); ok(r.s === 200, 'brand asset route');
console.log(fail ? fail + ' FAILED' : 'ALL PASSED'); process.exit(fail ? 1 : 0);
