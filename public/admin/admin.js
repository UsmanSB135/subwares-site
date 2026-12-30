(function () {
'use strict';
const $app = document.getElementById('app');
let ME = null, SCH = {}, DOCS = [], STATS = {}, VIEW = '', DIRTY = false, CHANGES = [];
const h = (tag, a, ...kids) => { const e = document.createElement(tag); for (const k in (a || {})) { const v = a[k]; if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (v === true) e.setAttribute(k, ''); else if (v !== false && v != null) e.setAttribute(k, v); } for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c)); return e; };
const api = async (path, method, body) => { const r = await fetch('/api/' + path, { method: method || 'GET', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-sw': '1' }, body: body ? JSON.stringify(body) : undefined }); let j = {}; try { j = await r.json(); } catch (e) {} if (r.status === 401 && ME) { ME = null; login(); throw new Error('Please sign in again.'); } if (!r.ok) throw new Error(j.error || 'Something went wrong.'); return j; };
function toast(t) { const e = h('div', { class: 'toast' }, t); document.body.append(e); setTimeout(() => e.remove(), 2600); }
const fail = e => toast(e.message || String(e));
const date = t => t ? new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';

// ---------- sign in ----------
async function boot() {
  const hash = location.hash;
  if (hash.startsWith('#reset=')) return resetPage(hash.slice(7));
  try { const me = await api('admin/me'); ME = me.user; ME.canPublish = me.canPublish; SCH = (await api('admin/schema')).schemas; return shell(); } catch (e) {}
  login();
}
async function login() {
  let st = { needsSetup: false }; try { st = await (await fetch('/api/auth/state')).json(); } catch (e) {}
  if (st.needsSetup) return setup();
  const err = h('div'), em = h('input', { type: 'email', autocomplete: 'username', required: true }), pw = h('input', { type: 'password', autocomplete: 'current-password', required: true });
  const f = h('form', { onsubmit: async ev => { ev.preventDefault(); err.replaceChildren(); try { await api('auth/login', 'POST', { email: em.value, password: pw.value }); boot(); } catch (e) { err.replaceChildren(h('div', { class: 'err' }, e.message)); } } },
    err, h('label', { class: 'f' }, 'Email', em), h('label', { class: 'f' }, 'Password', pw), h('button', { class: 'btn pri', type: 'submit' }, 'Sign in'), ' ', h('button', { class: 'btn', type: 'button', onclick: forgot }, 'Forgot password'));
  $app.replaceChildren(h('div', { class: 'auth' }, h('div', { class: 'card' }, h('h1', {}, 'Subwares dashboard'), h('p', {}, 'Sign in to edit the website.'), f)));
}
function forgot() {
  const err = h('div'), em = h('input', { type: 'email', required: true });
  $app.replaceChildren(h('div', { class: 'auth' }, h('div', { class: 'card' }, h('h1', {}, 'Reset password'), h('p', {}, 'We will email you a link.'), err,
    h('form', { onsubmit: async ev => { ev.preventDefault(); try { const j = await api('auth/forgot', 'POST', { email: em.value }); err.replaceChildren(h('div', { class: 'okm' }, j.message)); } catch (e) { err.replaceChildren(h('div', { class: 'err' }, e.message)); } } }, h('label', { class: 'f' }, 'Your email', em), h('button', { class: 'btn pri', type: 'submit' }, 'Send link'), ' ', h('button', { class: 'btn', type: 'button', onclick: login }, 'Back')))));
}
function resetPage(tok) {
  const err = h('div'), pw = h('input', { type: 'password', minlength: 8, required: true, autocomplete: 'new-password' });
  $app.replaceChildren(h('div', { class: 'auth' }, h('div', { class: 'card' }, h('h1', {}, 'Choose a new password'), err,
    h('form', { onsubmit: async ev => { ev.preventDefault(); try { await api('auth/reset', 'POST', { token: tok, password: pw.value }); location.hash = ''; toast('Password changed. Sign in.'); login(); } catch (e) { err.replaceChildren(h('div', { class: 'err' }, e.message)); } } }, h('label', { class: 'f' }, 'New password (8 or more characters)', pw), h('button', { class: 'btn pri', type: 'submit' }, 'Save password')))));
}
function setup() {
  const err = h('div'), v = {}; const fld = (k, l, t, ex) => { v[k] = h('input', { type: t || 'text', required: true, ...(ex || {}) }); return h('label', { class: 'f' }, l, v[k]); };
  $app.replaceChildren(h('div', { class: 'auth' }, h('div', { class: 'card' }, h('h1', {}, 'Create the owner account'), h('p', {}, 'First time here. Use the SETUP_CODE you set when deploying.'), err,
    h('form', { onsubmit: async ev => { ev.preventDefault(); try { await api('auth/setup', 'POST', { code: v.code.value, name: v.name.value, email: v.email.value, password: v.password.value }); boot(); } catch (e) { err.replaceChildren(h('div', { class: 'err' }, e.message)); } } },
      fld('code', 'Setup code', 'password'), fld('name', 'Your name'), fld('email', 'Email', 'email'), fld('password', 'Password (8 or more characters)', 'password', { minlength: 8, autocomplete: 'new-password' }), h('button', { class: 'btn pri', type: 'submit' }, 'Create account')))));
}

// ---------- shell ----------
const SINGLES = [['home', 'page:home', 'Home page'], ['services', 'page:services', 'Services page'], ['products', 'page:products', 'Products page'], ['projects', 'page:projects', 'Projects page'], ['learn', 'page:learn', 'Learn page'], ['about', 'page:about', 'About page'], ['contact', 'page:contact', 'Contact page'], ['repairs', 'page:repairs', 'Repairs page']];
const COLL = [['service', 'Services'], ['product', 'Products'], ['project', 'Projects'], ['course', 'Courses'], ['team', 'Team'], ['testimonial', 'Testimonials'], ['faq', 'FAQs']];
async function refresh() { const [d, s, c] = await Promise.all([api('admin/docs'), api('admin/stats'), api('admin/changes')]); DOCS = d.docs; STATS = s; CHANGES = c.changes; }
async function shell() {
  await refresh();
  const nav = (id, label, badge) => h('a', { 'data-v': id, class: VIEW === id ? 'on' : '', onclick: () => go(id) }, label, badge ? h('span', { class: 'bdg' }, badge) : null);
  const side = h('nav', { class: 'side', id: 'side' }, h('div', { class: 'logo' }, 'Subwares'),
    nav('dash', 'Dashboard'), h('h4', {}, 'Pages'), ...SINGLES.map(s => nav('s:' + s[1], s[2])), nav('pages', 'Extra pages'), nav('s:cfg:nav', 'Menu'),
    h('h4', {}, 'Content'), ...COLL.map(c => nav('c:' + c[0], c[1])),
    h('h4', {}, 'Inbox'), nav('enq', 'Enquiries', STATS.newEnquiries || ''), nav('rep', 'Repairs', STATS.openRepairs || ''),
    (ME.role !== 'editor' ? [h('h4', {}, 'Shop'), nav('shop-o', 'Shop orders'), nav('shop-i', 'Shop listings'), nav('shop-s', 'Sellers'), nav('shop-c', 'Shop settings')] : null), h('h4', {}, 'Site'), nav('media', 'Media library'), nav('s:cfg:site', 'Settings'), nav('s:cfg:theme', 'Look and feel'), nav('hist', 'History'), ME.role === 'owner' ? nav('users', 'Users') : null, nav('me', 'My account'));
  const pub = h('button', { class: 'btn go', id: 'pubbtn', onclick: publishFlow }, ME.canPublish ? 'Publish' + (CHANGES.length ? ' (' + CHANGES.length + ')' : '') : 'Drafts: ' + CHANGES.length);
  if (!ME.canPublish) pub.disabled = true;
  const top = h('div', { class: 'top' }, h('button', { class: 'btn menu sm', onclick: () => side.classList.toggle('open') }, 'Menu'), h('span', { class: 'who' }, ME.name || ME.email, ' (', ME.role, ')'), h('span', { class: 'sp' }), h('a', { class: 'btn sm', href: '/?preview=1', target: '_blank', rel: 'noopener' }, 'Preview'), h('a', { class: 'btn sm', href: '/', target: '_blank', rel: 'noopener' }, 'View site'), pub, h('button', { class: 'btn sm', onclick: async () => { await api('auth/logout', 'POST'); ME = null; login(); } }, 'Sign out'));
  const main = h('div', { class: 'main' }, top, h('div', { class: 'pg', id: 'pg' }));
  $app.replaceChildren(h('div', { class: 'shell' }, side, main));
  go(VIEW || 'dash');
}
async function go(v) { VIEW = v; try { await refresh(); } catch (e) { return fail(e); } const side = document.getElementById('side'); if (!side) return shell(); side.classList.remove('open'); side.querySelectorAll('a[data-v]').forEach(a => a.classList.toggle('on', a.dataset.v === v)); const b = document.getElementById('pubbtn'); if (b) b.textContent = ME.canPublish ? 'Publish' + (CHANGES.length ? ' (' + CHANGES.length + ')' : '') : 'Drafts: ' + CHANGES.length;
  const bd = side.querySelectorAll('.bdg'); const pg = document.getElementById('pg'); pg.replaceChildren(); window.scrollTo(0, 0);
  try { if (v === 'dash') dash(pg); else if (v.startsWith('s:')) single(pg, v.slice(2)); else if (v.startsWith('c:')) coll(pg, v.slice(2)); else if (v.startsWith('e:')) editItem(pg, v.slice(2)); else if (v === 'pages') customPages(pg); else if (v === 'shop-o') shopOrders(pg); else if (v === 'shop-i') shopItems(pg); else if (v === 'shop-s') shopSellers(pg); else if (v === 'shop-c') shopSettings(pg); else if (v.startsWith('shop-e:')) shopEdit(pg, v.slice(7)); else if (v === 'enq') enquiries(pg); else if (v === 'rep') repairs(pg); else if (v === 'media') mediaPage(pg); else if (v === 'hist') history(pg); else if (v === 'users') users(pg); else if (v === 'me') account(pg); } catch (e) { fail(e); } }
const docOf = id => DOCS.find(d => d.id === id);

async function publishFlow() {
  if (!CHANGES.length) return toast('Nothing to publish. The live site is up to date.');
  const lines = CHANGES.map(c => h('li', {}, (c.title || c.id) + ' ', h('span', { class: 'pill ' + c.status }, c.status)));
  const m = modal(h('div', {}, h('h2', {}, 'Publish ' + CHANGES.length + ' change' + (CHANGES.length > 1 ? 's' : '') + '?'), h('p', {}, 'These go live for every visitor.'), h('ul', {}, lines), h('div', { class: 'row' }, h('button', { class: 'btn go', onclick: async () => { try { const r = await api('admin/publish', 'POST', {}); m.remove(); toast('Published ' + r.published + ' change(s). Live now.'); go(VIEW); } catch (e) { fail(e); } } }, 'Publish now'), h('button', { class: 'btn', onclick: () => m.remove() }, 'Cancel'))));
}
function modal(c) { const m = h('div', { class: 'modal', onclick: e => { if (e.target === m) m.remove(); } }, h('div', { class: 'box' }, c)); document.body.append(m); return m; }

// ---------- dashboard ----------
function dash(pg) {
  pg.append(h('h1', {}, 'Welcome, ' + (ME.name || 'there')), h('p', { class: 'sub' }, 'Edit anything on the website here. Changes stay as drafts until you press Publish.'),
    h('div', { class: 'grid' }, stat(CHANGES.length, 'Unpublished changes', 'hist'), stat(STATS.newEnquiries, 'New enquiries', 'enq'), stat(STATS.openRepairs, 'Open repairs', 'rep'), stat(STATS.media, 'Images', 'media')),
    h('div', { class: 'card', style: 'margin-top:16px' }, h('h2', {}, 'Quick links'), h('div', { class: 'row', style: 'margin-top:10px' }, h('button', { class: 'btn', onclick: () => go('s:page:home') }, 'Edit home page'), h('button', { class: 'btn', onclick: () => go('c:product') }, 'Products'), h('button', { class: 'btn', onclick: () => go('c:project') }, 'Add a project'), h('button', { class: 'btn', onclick: () => go('s:cfg:site') }, 'Contact details'))));
  if (CHANGES.length) pg.append(h('div', { class: 'card', style: 'margin-top:16px' }, h('h2', {}, 'Waiting to be published'), h('ul', {}, CHANGES.map(c => h('li', {}, (c.title || c.id) + ' ', h('span', { class: 'pill ' + c.status }, c.status))))));
}
const stat = (n, l, v) => h('div', { class: 'card stat', style: 'cursor:pointer', onclick: () => go(v) }, h('b', {}, String(n || 0)), h('span', {}, l));

// ---------- forms generated from the schema ----------
function form(id, data, onSave, extra) {
  const sc = SCH[id.startsWith('item:') ? id.split(':').slice(0, 2).join(':') : id.startsWith('page:custom:') ? 'page:custom' : id], inputs = {};
  const kids = sc.fields.map(f => {
    let el; const v = data[f.k];
    if (f.t === 'bool') el = h('input', { type: 'checkbox', checked: !!v });
    else if (f.t === 'select') el = h('select', {}, f.opts.map(o => h('option', { value: o[0], selected: o[0] === v }, o[1])));
    else if (f.t === 'color') el = h('input', { type: 'color', value: v || '#000000' });
    else if (f.t === 'number') el = h('input', { type: 'number', value: v || 0 });
    else if (f.t === 'area' || f.t === 'md' || f.t === 'lines') { el = h('textarea', { rows: f.rows || (f.t === 'md' ? 10 : 4) }); el.value = v || ''; }
    else if (f.t === 'media') { el = mediaField(v || ''); }
    else { el = h('input', { type: 'text', value: v || '' }); }
    if (f.ownerOnly && ME.role !== 'owner') { el.disabled = true; }
    inputs[f.k] = [f, el];
    const hint = f.t === 'md' ? 'Formatting: ## Heading, - list item, **bold**, [link](https://...)' : f.help;
    return h('label', { class: 'f' }, f.label, f.t === 'bool' ? [' ', el] : el.nodeType && f.t === 'media' ? el : el, hint ? h('small', {}, hint) : null);
  });
  const read = () => { const o = {}; for (const k in inputs) { const [f, el] = inputs[k]; o[k] = f.t === 'bool' ? el.checked : f.t === 'media' ? el.dataset.value || '' : el.value; } return o; };
  const save = h('button', { class: 'btn pri', type: 'submit' }, 'Save draft');
  return h('form', { onsubmit: async ev => { ev.preventDefault(); save.disabled = true; try { await onSave(read()); } catch (e) { fail(e); } save.disabled = false; } }, h('div', { class: 'card' }, kids), h('div', { class: 'row', style: 'margin-top:14px' }, save, extra));
}
function mediaField(val) {
  const box = h('div', { class: 'mf' }); box.dataset.value = val;
  const draw = () => { box.replaceChildren(); if (box.dataset.value) box.append(h('img', { src: box.dataset.value, alt: '' })); box.append(h('button', { class: 'btn sm', type: 'button', onclick: () => pick(u => { box.dataset.value = u; draw(); }) }, box.dataset.value ? 'Change' : 'Choose image'), box.dataset.value ? h('button', { class: 'btn sm danger', type: 'button', onclick: () => { box.dataset.value = ''; draw(); } }, 'Remove') : null); };
  draw(); return box;
}
async function resize(file) {
  if (file.type === 'image/gif' && file.size < 600 * 1024) return { mime: 'image/gif', b64: await b64(file) };
  const bmp = await createImageBitmap(file); let w = bmp.width, hh = bmp.height; const mx = 1400; if (w > mx) { hh = Math.round(hh * mx / w); w = mx; }
  const cv = document.createElement('canvas'); cv.width = w; cv.height = hh; cv.getContext('2d').drawImage(bmp, 0, 0, w, hh);
  for (const q of [0.85, 0.75, 0.62, 0.5, 0.4]) { const blob = await new Promise(r => cv.toBlob(r, 'image/webp', q)); if (blob && blob.type === 'image/webp' && blob.size <= 640 * 1024) return { mime: 'image/webp', b64: await b64(blob) }; if (blob && blob.type !== 'image/webp') { const j = await new Promise(r => cv.toBlob(r, 'image/jpeg', q)); if (j.size <= 640 * 1024) return { mime: 'image/jpeg', b64: await b64(j) }; } }
  throw new Error('That image is too detailed to shrink enough. Try a smaller picture.');
}
const b64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); });
async function upload(file) { const x = await resize(file); return api('admin/media', 'POST', { name: file.name, mime: x.mime, data: x.b64 }); }
async function pick(cb) {
  const grid = h('div', { class: 'mg' }), inp = h('input', { type: 'file', accept: 'image/*', style: 'display:none', onchange: async () => { if (!inp.files[0]) return; try { const r = await upload(inp.files[0]); m.remove(); cb(r.url); } catch (e) { fail(e); } } });
  const m = modal(h('div', {}, h('h2', {}, 'Choose an image'), h('div', { class: 'row', style: 'margin:10px 0' }, h('button', { class: 'btn pri', type: 'button', onclick: () => inp.click() }, 'Upload new'), inp), grid));
  try { const j = await api('admin/media'); if (!j.media.length) grid.append(h('p', {}, 'No images yet. Upload one.')); j.media.forEach(x => grid.append(h('button', { class: 'm', type: 'button', onclick: () => { m.remove(); cb(x.url); } }, h('img', { src: x.url, alt: x.alt || '' }), h('small', {}, x.name)))); } catch (e) { fail(e); }
}

// ---------- single documents ----------
function single(pg, id) {
  const d = docOf(id); if (!d) return pg.append(h('p', {}, 'Not found.')); const sc = SCH[id];
  pg.append(h('h1', {}, sc.label), h('p', { class: 'sub' }, 'Status: ', h('span', { class: 'pill ' + d.status }, d.status)));
  pg.append(form(id, d.data || {}, async data => { await api('admin/doc', 'PUT', { id, data }); toast('Saved as draft. Publish to make it live.'); go(VIEW); }, d.status === 'changed' ? h('button', { class: 'btn', type: 'button', onclick: async () => { await api('admin/doc/discard', 'POST', { id }); toast('Draft discarded.'); go(VIEW); } }, 'Discard draft') : null));
}
// ---------- collections ----------
function coll(pg, type) {
  const kind = 'item:' + type, sc = SCH[kind], items = DOCS.filter(d => d.kind === kind && !d.deleted);
  pg.append(h('h1', {}, sc.plural), h('p', { class: 'sub' }, 'Order here is the order on the website.'), h('div', { class: 'row', style: 'margin-bottom:12px' }, h('button', { class: 'btn pri', onclick: async () => { try { const r = await api('admin/doc/create', 'POST', { kind, data: {} }); go('e:' + r.id); } catch (e) { fail(e); } } }, 'Add new')));
  const list = h('div', { class: 'card list' }); if (!items.length) list.append(h('p', {}, 'Nothing here yet.'));
  items.forEach((d, i) => { const move = async dir => { const ids = items.map(x => x.id), j = i + dir; if (j < 0 || j >= ids.length) return; [ids[i], ids[j]] = [ids[j], ids[i]]; await api('admin/doc/sort', 'POST', { ids }); go(VIEW); };
    list.append(h('div', { class: 'it' }, h('div', { class: 't' }, h('b', {}, (d.data && d.data[sc.title]) || '(untitled)'), h('span', { class: 'pill ' + d.status }, d.status)), h('button', { class: 'btn sm', title: 'Move up', onclick: () => move(-1) }, '↑'), h('button', { class: 'btn sm', title: 'Move down', onclick: () => move(1) }, '↓'), h('button', { class: 'btn sm', onclick: () => go('e:' + d.id) }, 'Edit'), h('button', { class: 'btn sm danger', onclick: async () => { if (!(await confirmBox('Delete this?', 'It disappears from the site once you publish.'))) return; await api('admin/doc/delete', 'POST', { id: d.id }); go(VIEW); } }, 'Delete'))); });
  pg.append(list);
}
function confirmBox(t, p) { return new Promise(res => { const m = modal(h('div', {}, h('h2', {}, t), h('p', {}, p), h('div', { class: 'row' }, h('button', { class: 'btn pri', onclick: () => { m.remove(); res(true); } }, 'Yes'), h('button', { class: 'btn', onclick: () => { m.remove(); res(false); } }, 'Cancel')))); }); }
function editItem(pg, id) {
  const d = docOf(id); if (!d) return pg.append(h('p', {}, 'Not found.')); const back = id.startsWith('page:custom:') ? 'pages' : 'c:' + id.split(':')[1];
  pg.append(h('button', { class: 'btn sm', onclick: () => go(back) }, '← Back'), h('h1', { style: 'margin-top:10px' }, 'Edit'));
  pg.append(form(id, d.data || {}, async data => { await api('admin/doc', 'PUT', { id, data }); toast('Saved as draft.'); go(back); }, d.status === 'changed' ? h('button', { class: 'btn', type: 'button', onclick: async () => { await api('admin/doc/discard', 'POST', { id }); go(VIEW); } }, 'Discard draft') : null));
}
function customPages(pg) {
  const items = DOCS.filter(d => d.kind === 'page:custom' && !d.deleted);
  pg.append(h('h1', {}, 'Extra pages'), h('p', { class: 'sub' }, 'Your own pages such as Terms or Privacy. They appear at /p/the-address. Add them to the Menu to link them.'), h('div', { class: 'row', style: 'margin-bottom:12px' }, h('button', { class: 'btn pri', onclick: async () => { const r = await api('admin/doc/create', 'POST', { kind: 'page:custom', data: { title: 'New page' } }); go('e:' + r.id); } }, 'Add page')));
  const list = h('div', { class: 'card list' }); if (!items.length) list.append(h('p', {}, 'No extra pages yet.'));
  items.forEach(d => list.append(h('div', { class: 'it' }, h('div', { class: 't' }, h('b', {}, d.data.title), h('small', {}, '/p/' + d.data.slug), ' ', h('span', { class: 'pill ' + d.status }, d.status)), h('button', { class: 'btn sm', onclick: () => go('e:' + d.id) }, 'Edit'), h('button', { class: 'btn sm danger', onclick: async () => { if (await confirmBox('Delete this page?', 'It is removed when you publish.')) { await api('admin/doc/delete', 'POST', { id: d.id }); go(VIEW); } } }, 'Delete'))));
  pg.append(list);
}
// ---------- inbox ----------
async function enquiries(pg) {
  const j = await api('admin/enquiries'); pg.append(h('h1', {}, 'Enquiries'), h('p', { class: 'sub' }, 'Messages from the contact form.'));
  const names = {}; DOCS.filter(d => d.kind === 'item:product' || d.kind === 'item:service').forEach(d => names[d.id] = d.data.name || d.data.title);
  const list = h('div', { class: 'card list' }); if (!j.enquiries.length) list.append(h('p', {}, 'No messages yet.'));
  j.enquiries.forEach(q => list.append(h('div', { class: 'it', style: 'align-items:flex-start' }, h('div', { class: 't' }, h('b', {}, (q.subject || q.name) + ' '), h('span', { class: 'pill ' + q.status }, q.status), h('small', {}, q.name + ' · ' + q.email + (q.phone ? ' · ' + q.phone : '') + ' · ' + date(q.created) + ' · ' + q.kind + ' · ' + (names[q.product] || q.product || 'general')), h('p', { class: 'msg' }, q.message)),
    h('div', { class: 'row' }, h('a', { class: 'btn sm', href: 'mailto:' + q.email }, 'Reply'), q.status !== 'done' ? h('button', { class: 'btn sm', onclick: async () => { await api('admin/enquiries/status', 'POST', { id: q.id, status: 'done' }); go(VIEW); } }, 'Mark done') : h('button', { class: 'btn sm', onclick: async () => { await api('admin/enquiries/status', 'POST', { id: q.id, status: 'new' }); go(VIEW); } }, 'Reopen'), h('button', { class: 'btn sm danger', onclick: async () => { if (await confirmBox('Delete message?', 'This cannot be undone.')) { await api('admin/enquiries/delete', 'POST', { id: q.id }); go(VIEW); } } }, 'Delete')))));
  pg.append(list);
}
async function repairs(pg) {
  const j = await api('admin/repairs'); pg.append(h('h1', {}, 'Repairs'), h('p', { class: 'sub' }, 'Customers track these on /track with their code and phone. Changing the status emails them if they gave an email.'));
  const label = { received: 'Received', diagnosing: 'Diagnosing', awaiting: 'Waiting for approval', repairing: 'Repairing', ready: 'Ready', collected: 'Collected' };
  const list = h('div', { class: 'card list' }); if (!j.repairs.length) list.append(h('p', {}, 'No repair bookings yet.'));
  j.repairs.forEach(r => { const st = h('select', {}, j.stages.map(s => h('option', { value: s, selected: s === r.status }, label[s]))), pub = h('input', { value: r.public_note || '', placeholder: 'Message the customer sees' }), int = h('input', { value: r.internal_note || '', placeholder: 'Private note (only you)' });
    list.append(h('div', { class: 'it', style: 'align-items:flex-start;flex-wrap:wrap' }, h('div', { class: 't', style: 'min-width:240px' }, h('b', {}, r.code + ' · ' + r.device), h('small', {}, r.name + ' · ' + r.phone + (r.email ? ' · ' + r.email : '') + ' · ' + date(r.created)), h('p', { class: 'msg' }, r.issue)), h('div', { style: 'flex:1;min-width:240px;display:grid;gap:6px' }, st, pub, int, h('button', { class: 'btn sm pri', onclick: async () => { try { await api('admin/repairs/update', 'POST', { code: r.code, status: st.value, public_note: pub.value, internal_note: int.value }); toast('Updated.'); } catch (e) { fail(e); } } }, 'Save update')))); });
  pg.append(list);
}
// ---------- media ----------
async function mediaPage(pg) {
  const j = await api('admin/media'), inp = h('input', { type: 'file', accept: 'image/*', style: 'display:none', onchange: async () => { if (!inp.files[0]) return; try { await upload(inp.files[0]); toast('Uploaded.'); go(VIEW); } catch (e) { fail(e); } } });
  pg.append(h('h1', {}, 'Media library'), h('p', { class: 'sub' }, 'Images are shrunk automatically before upload.'), h('div', { class: 'row', style: 'margin-bottom:12px' }, h('button', { class: 'btn pri', onclick: () => inp.click() }, 'Upload image'), inp));
  const g = h('div', { class: 'mg' }); if (!j.media.length) g.append(h('p', {}, 'No images yet.'));
  j.media.forEach(x => g.append(h('div', { class: 'm', style: 'cursor:default' }, h('img', { src: x.url, alt: '' }), h('small', {}, x.name + ' · ' + Math.round(x.size / 1024) + ' KB'), h('div', { style: 'padding:0 6px 6px' }, h('button', { class: 'btn sm danger', onclick: async () => { if (await confirmBox('Delete image?', 'Pages using it will show a broken image.')) { await api('admin/media/delete', 'POST', { id: x.id }); go(VIEW); } } }, 'Delete')))));
  pg.append(h('div', { class: 'card' }, g));
}
// ---------- history ----------
async function history(pg) {
  pg.append(h('h1', {}, 'History'), h('p', { class: 'sub' }, 'Every publish is saved for 6 months. Restore puts an old version back as a draft; publish it to make it live.'));
  if (CHANGES.length) pg.append(h('div', { class: 'card', style: 'margin-bottom:14px' }, h('h2', {}, 'Unpublished now'), h('ul', {}, CHANGES.map(c => h('li', {}, (c.title || c.id) + ' ', h('span', { class: 'pill ' + c.status }, c.status), ' ', h('button', { class: 'btn sm', onclick: async () => { await api('admin/doc/discard', 'POST', { id: c.id }); toast('Draft discarded.'); go(VIEW); } }, 'Discard'))))));
  const j = await api('admin/versions'), t = h('table', {}, h('tr', {}, h('th', {}, 'When'), h('th', {}, 'What'), h('th', {}, 'Who'), h('th', {}, '')));
  if (!j.versions.length) t.append(h('tr', {}, h('td', { colspan: 4 }, 'Nothing published yet.')));
  j.versions.forEach(v => t.append(h('tr', {}, h('td', {}, date(v.at)), h('td', {}, ((v.data || {}).title || (v.data || {}).name || (v.data || {}).headline || v.doc) + (v.note ? ' (' + v.note + ')' : '')), h('td', {}, v.by), h('td', {}, h('button', { class: 'btn sm', onclick: async () => { try { await api('admin/versions/restore', 'POST', { id: v.id }); toast('Restored as draft. Publish to go live.'); go(VIEW); } catch (e) { fail(e); } } }, 'Restore')))));
  pg.append(h('div', { class: 'card tw' }, t));
}
// ---------- users and account ----------
async function users(pg) {
  const j = await api('admin/users'); pg.append(h('h1', {}, 'Users'), h('p', { class: 'sub' }, 'Owner does everything. Admin edits and publishes. Editor saves drafts only.'));
  const t = h('table', {}, h('tr', {}, ['Name', 'Email', 'Role', 'Last sign-in', ''].map(x => h('th', {}, x))));
  j.users.forEach(u => { const role = h('select', { onchange: async () => { try { await api('admin/users/update', 'POST', { id: u.id, role: role.value }); toast('Role changed.'); } catch (e) { fail(e); go(VIEW); } } }, ['owner', 'admin', 'editor'].map(r => h('option', { value: r, selected: r === u.role }, r)));
    t.append(h('tr', {}, h('td', {}, u.name), h('td', {}, u.email), h('td', {}, role), h('td', {}, date(u.last_login)), h('td', {}, h('div', { class: 'row' }, h('button', { class: 'btn sm', onclick: async () => { try { await api('admin/users/update', 'POST', { id: u.id, disabled: !u.disabled }); go(VIEW); } catch (e) { fail(e); } } }, u.disabled ? 'Unlock' : 'Lock'), h('button', { class: 'btn sm', onclick: () => askPw(u) }, 'Set password'), h('button', { class: 'btn sm danger', onclick: async () => { if (await confirmBox('Delete user?', u.email)) { try { await api('admin/users/delete', 'POST', { id: u.id }); go(VIEW); } catch (e) { fail(e); } } } }, 'Delete')))));  });
  pg.append(h('div', { class: 'card tw' }, t));
  const v = {}, f = (k, l, t, ex) => { v[k] = h('input', { type: t || 'text', required: true, ...(ex || {}) }); return h('label', { class: 'f' }, l, v[k]); }; v.role = h('select', {}, ['editor', 'admin', 'owner'].map(r => h('option', { value: r }, r)));
  pg.append(h('div', { class: 'card', style: 'margin-top:16px' }, h('h2', { style: 'margin-bottom:10px' }, 'Add a user'), h('form', { onsubmit: async ev => { ev.preventDefault(); try { await api('admin/users', 'POST', { name: v.name.value, email: v.email.value, password: v.password.value, role: v.role.value }); toast('User added.'); go(VIEW); } catch (e) { fail(e); } } }, f('name', 'Name'), f('email', 'Email', 'email'), f('password', 'Temporary password (8+ characters)', 'text', { minlength: 8 }), h('label', { class: 'f' }, 'Role', v.role), h('button', { class: 'btn pri', type: 'submit' }, 'Add user'))));
}
function askPw(u) { const pw = h('input', { type: 'text', minlength: 8 }); const m = modal(h('div', {}, h('h2', {}, 'New password for ' + u.email), h('label', { class: 'f' }, 'At least 8 characters', pw), h('div', { class: 'row' }, h('button', { class: 'btn pri', onclick: async () => { try { await api('admin/users/update', 'POST', { id: u.id, password: pw.value }); m.remove(); toast('Password changed.'); } catch (e) { fail(e); } } }, 'Save'), h('button', { class: 'btn', onclick: () => m.remove() }, 'Cancel')))); }
function account(pg) {
  const c = h('input', { type: 'password', autocomplete: 'current-password', required: true }), n = h('input', { type: 'password', autocomplete: 'new-password', minlength: 8, required: true });
  pg.append(h('h1', {}, 'My account'), h('p', { class: 'sub' }, ME.email + ' · ' + ME.role), h('div', { class: 'card' }, h('form', { onsubmit: async ev => { ev.preventDefault(); try { await api('admin/password', 'POST', { current: c.value, password: n.value }); c.value = n.value = ''; toast('Password changed.'); } catch (e) { fail(e); } } }, h('h2', { style: 'margin-bottom:10px' }, 'Change password'), h('label', { class: 'f' }, 'Current password', c), h('label', { class: 'f' }, 'New password (8+ characters)', n), h('button', { class: 'btn pri', type: 'submit' }, 'Change password'))));
}

// ---------- shop ----------
const NGN = n => 'NGN ' + String(Math.round(+n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
async function shopOrders(pg) {
  const j = await api('admin/shop/orders'); pg.append(h('h1', {}, 'Shop orders'), h('p', { class: 'sub' }, 'Paystack orders become Paid automatically. For pay on delivery, press Mark paid when the money is collected: that issues the stamped receipt and emails the buyer.'));
  const list = h('div', { class: 'card list' }); if (!j.orders.length) list.append(h('p', {}, 'No orders yet.'));
  const lab = { awaiting_payment: 'Awaiting payment', paid: 'Paid', pod: 'Pay on delivery', delivered: 'Delivered', cancelled: 'Cancelled' };
  j.orders.forEach(o => { const act = (a, t, cls) => h('button', { class: 'btn sm ' + (cls || ''), onclick: async () => { if (a === 'cancel' && !await confirmBox('Cancel this order?', 'The devices go back on sale.')) return; try { await api('admin/shop/order/update', 'POST', { code: o.code, action: a }); toast('Updated.'); go(VIEW); } catch (e) { fail(e); } } }, t);
    const note = h('input', { value: o.admin_note || '', placeholder: 'Private note', onchange: async () => { try { await api('admin/shop/order/update', 'POST', { code: o.code, note: note.value }); toast('Note saved.'); } catch (e) { fail(e); } } });
    list.append(h('div', { class: 'it', style: 'align-items:flex-start;flex-wrap:wrap' }, h('div', { class: 't', style: 'min-width:260px' }, h('b', {}, o.code + ' · ' + NGN(o.total)), ' ', h('span', { class: 'pill ' + (o.paid_at ? 'live' : 'new') }, (lab[o.status] || o.status) + (o.paid_at ? '' : '')),
      h('small', {}, o.name + ' · ' + o.phone + ' · ' + o.email + ' · ' + date(o.created)), h('small', {}, [o.address, o.city, o.state].filter(Boolean).join(', ')), h('p', { class: 'msg' }, o.items.map(i => i.title + ' x' + i.qty + (i.seller_id ? ' (seller item)' : '')).join('\n') + (o.note ? '\nBuyer note: ' + o.note : '')), o.admin_note && /^STOCK/.test(o.admin_note) ? h('div', { class: 'err' }, o.admin_note) : null, note),
      h('div', { class: 'row' }, !o.paid_at && o.status !== 'cancelled' ? act('paid', 'Mark paid', 'go') : null, o.status !== 'delivered' && o.status !== 'cancelled' ? act('delivered', 'Mark delivered') : null, !o.paid_at && o.status !== 'cancelled' ? act('cancel', 'Cancel', 'danger') : null, h('a', { class: 'btn sm', href: o.link, target: '_blank', rel: 'noopener' }, 'Receipt'))));
  });
  pg.append(list);
}
async function shopItems(pg) {
  const j = await api('admin/shop/items'); pg.append(h('h1', {}, 'Shop listings'), h('p', { class: 'sub' }, 'Seller listings wait here for approval. Your own listings go live straight away.'), h('div', { class: 'row', style: 'margin-bottom:12px' }, h('button', { class: 'btn pri', onclick: () => go('shop-e:new') }, 'Add a device')));
  const list = h('div', { class: 'card list' }); if (!j.items.length) list.append(h('p', {}, 'No devices yet.'));
  j.items.forEach(i => { const st = (v, t, cls) => h('button', { class: 'btn sm ' + (cls || ''), onclick: async () => { try { await api('admin/shop/item/status', 'POST', { id: i.id, status: v }); go(VIEW); } catch (e) { fail(e); } } }, t);
    list.append(h('div', { class: 'it', style: 'align-items:flex-start;flex-wrap:wrap' }, i.images[0] ? h('img', { src: i.images[0], alt: '', style: 'width:64px;height:48px;object-fit:contain;border-radius:6px;background:#fff' }) : null, h('div', { class: 't', style: 'min-width:220px' }, h('b', {}, i.title), ' ', h('span', { class: 'pill ' + (i.status === 'live' ? 'live' : i.status === 'pending' ? 'new' : '') }, i.status), h('small', {}, NGN(i.price) + ' · qty ' + i.qty + ' · ' + (i.seller_name ? 'Seller: ' + i.seller_name + ' (' + i.seller_email + ')' : 'Subwares'))),
      h('div', { class: 'row' }, i.status !== 'live' ? st('live', i.status === 'pending' ? 'Approve' : 'Make live', 'go') : st('hidden', 'Hide'), i.status === 'pending' ? st('rejected', 'Reject') : null, h('button', { class: 'btn sm', onclick: () => go('shop-e:' + i.id) }, 'Edit'), h('button', { class: 'btn sm danger', onclick: async () => { if (await confirmBox('Delete this listing?', 'This cannot be undone.')) { await api('admin/shop/item/delete', 'POST', { id: i.id }); go(VIEW); } } }, 'Delete'))));
  });
  pg.append(list); window._shopItems = j;
}
async function shopEdit(pg, id) {
  const j = await api('admin/shop/items'), it = id === 'new' ? null : j.items.find(x => x.id === id); if (id !== 'new' && !it) return pg.append(h('p', {}, 'Not found.'));
  const v = it || { title: '', cat: 'laptops', cond: 'new', price: '', qty: 1, brand: '', descr: '', specs: '', images: [], featured: 0 }, I = (k, l, ex) => { const el = h('input', { value: v[k] == null ? '' : v[k], ...(ex || {}) }); el.name = k; return [l, el]; };
  const f = { title: I('title', 'Title'), brand: I('brand', 'Brand'), price: I('price', 'Price (NGN)', { type: 'number', min: 100 }), qty: I('qty', 'Quantity', { type: 'number', min: 1 }) };
  const cat = h('select', {}, j.cats.map(c => h('option', { value: c[0], selected: c[0] === v.cat }, c[1]))), cond = h('select', {}, j.conds.map(c => h('option', { value: c[0], selected: c[0] === v.cond }, c[1]))), descr = h('textarea', { rows: 5 }), specs = h('textarea', { rows: 7, placeholder: 'Processor: Intel Core i7\nRAM: 16GB' }), feat = h('input', { type: 'checkbox', checked: !!v.featured }); descr.value = v.descr || ''; specs.value = v.specs || '';
  const imgsF = [0, 1, 2, 3].map(n => mediaField(v.images[n] || ''));
  pg.append(h('button', { class: 'btn sm', onclick: () => go('shop-i') }, '← Back'), h('h1', { style: 'margin-top:10px' }, it ? 'Edit device' : 'Add a device'), h('form', { onsubmit: async ev => { ev.preventDefault(); try { await api('admin/shop/item', 'POST', { id: it && it.id, title: f.title[1].value, brand: f.brand[1].value, price: f.price[1].value, qty: f.qty[1].value, cat: cat.value, cond: cond.value, descr: descr.value, specs: specs.value, featured: feat.checked, images: imgsF.map(x => x.dataset.value).filter(Boolean) }); toast('Saved.'); go('shop-i'); } catch (e) { fail(e); } } },
    h('div', { class: 'card' }, ...Object.values(f).map(([l, el]) => h('label', { class: 'f' }, l, el)), h('label', { class: 'f' }, 'Category', cat), h('label', { class: 'f' }, 'Condition', cond), h('label', { class: 'f' }, 'Description', descr), h('label', { class: 'f' }, 'Specifications', specs, h('small', {}, 'One per line, like Processor: Intel Core i7')), h('label', { class: 'f' }, 'Photos (up to 4)', ...imgsF), h('label', { class: 'f' }, 'Show first in the shop and on the home page ', feat)), h('div', { class: 'row', style: 'margin-top:14px' }, h('button', { class: 'btn pri', type: 'submit' }, 'Save'))));
}
async function shopSellers(pg) {
  const j = await api('admin/shop/sellers'); pg.append(h('h1', {}, 'Sellers'), h('p', { class: 'sub' }, 'People who registered to sell devices. Locking an account stops them signing in; their listings stay as they are.'));
  const t = h('table', {}, h('tr', {}, ['Name', 'Email', 'Phone', 'Devices', 'Joined', ''].map(x => h('th', {}, x))));
  if (!j.sellers.length) t.append(h('tr', {}, h('td', { colspan: 6 }, 'No sellers yet.')));
  j.sellers.forEach(s => t.append(h('tr', {}, h('td', {}, s.name), h('td', {}, s.email), h('td', {}, s.phone), h('td', {}, String(s.items)), h('td', {}, date(s.created)), h('td', {}, h('button', { class: 'btn sm', onclick: async () => { await api('admin/shop/seller/update', 'POST', { id: s.id, disabled: !s.disabled }); go(VIEW); } }, s.disabled ? 'Unlock' : 'Lock')))));
  pg.append(h('div', { class: 'card tw' }, t));
}
async function cleanSignature(file) {
  const bmp = await createImageBitmap(file); let w = bmp.width, hh = bmp.height; const mx = 600; if (w > mx) { hh = Math.round(hh * mx / w); w = mx; }
  const cv = document.createElement('canvas'); cv.width = w; cv.height = hh; const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(bmp, 0, 0, w, hh); const im = cx.getImageData(0, 0, w, hh), d = im.data;
  for (let i = 0; i < d.length; i += 4) { const lum = Math.min(d[i], d[i + 1], d[i + 2]); const a = d[i + 3] * Math.max(0, Math.min(1, (235 - lum) / 110)); d[i + 3] = a; if (a) { d[i] = Math.round(d[i] * 0.35); d[i + 1] = Math.round(d[i + 1] * 0.4); d[i + 2] = Math.min(255, Math.round(d[i + 2] * 0.5 + 40)); } }
  cx.putImageData(im, 0, 0); const blob = await new Promise(r => cv.toBlob(r, 'image/png')); if (!blob || blob.size > 650 * 1024) throw new Error('That signature image is too detailed. Use a simpler picture.'); return { mime: 'image/png', b64: await b64(blob) };
}
async function shopSettings(pg) {
  const { settings: st } = await api('admin/shop/settings'); let sig = st.signature;
  pg.append(h('h1', {}, 'Shop settings'), h('p', { class: 'sub' }, 'These apply to checkout and to the stamped receipts. Changes are live straight away.'));
  const prev = h('div', { class: 'mf' }), draw = () => { prev.replaceChildren(sig ? h('img', { src: sig, alt: '', style: 'width:140px;height:auto;object-fit:contain;background:#fff' }) : h('small', {}, 'No signature uploaded yet.')); }; draw();
  const inp = h('input', { type: 'file', accept: 'image/*', style: 'display:none', onchange: async () => { if (!inp.files[0]) return; try { const x = await cleanSignature(inp.files[0]); const r = await api('admin/media', 'POST', { name: 'signature.png', mime: x.mime, data: x.b64 }); sig = r.url; draw(); toast('Signature ready. Press Save settings.'); } catch (e) { fail(e); } } });
  const title = h('input', { value: st.signatoryTitle }), fee = h('input', { type: 'number', min: 0, value: st.deliveryFee }), pod = h('input', { type: 'checkbox', checked: st.podEnabled }), appr = h('input', { type: 'checkbox', checked: st.approval }), dnote = h('input', { value: st.deliveryNote }), rnote = h('textarea', { rows: 3 }); rnote.value = st.receiptNote || '';
  pg.append(h('form', { onsubmit: async ev => { ev.preventDefault(); try { await api('admin/shop/settings', 'POST', { signature: sig, signatoryTitle: title.value, deliveryFee: fee.value, podEnabled: pod.checked, approval: appr.checked, deliveryNote: dnote.value, receiptNote: rnote.value }); toast('Saved.'); } catch (e) { fail(e); } } },
    h('div', { class: 'card' }, h('h2', { style: 'margin-bottom:8px' }, 'Signature on receipts'), h('p', { class: 'sub', style: 'margin-bottom:8px' }, 'Upload a photo or scan of the signature. The white background is removed automatically and it appears inside the stamp.'), prev, h('div', { class: 'row', style: 'margin-top:8px' }, h('button', { class: 'btn', type: 'button', onclick: () => inp.click() }, 'Upload signature'), sig ? h('button', { class: 'btn danger', type: 'button', onclick: () => { sig = ''; draw(); } }, 'Remove') : null, inp), h('label', { class: 'f', style: 'margin-top:14px' }, 'Signatory title (printed under the signature)', title)),
    h('div', { class: 'card', style: 'margin-top:14px' }, h('label', { class: 'f' }, 'Delivery fee (NGN, 0 means arranged with the buyer)', fee), h('label', { class: 'f' }, 'Delivery note shown at checkout', dnote), h('label', { class: 'f' }, 'Receipt note', rnote, h('small', {}, 'Leave empty for the standard note.')), h('label', { class: 'f' }, 'Allow pay on delivery ', pod), h('label', { class: 'f' }, 'Approve seller listings before they go live ', appr)),
    h('div', { class: 'row', style: 'margin-top:14px' }, h('button', { class: 'btn pri', type: 'submit' }, 'Save settings'))));
  pg.append(h('div', { class: 'card', style: 'margin-top:14px' }, h('h2', {}, 'Paystack'), h('p', { class: 'sub', style: 'margin:6px 0 0' }, 'Card payments need the secret key PAYSTACK_SECRET_KEY in Cloudflare (Workers & Pages > subwares-home > Settings > Variables and Secrets). Use the same Paystack account as the learning portal. No webhook is needed: every payment is checked with Paystack when the buyer returns to the site or opens their order page.')));
}
window.addEventListener('hashchange', () => { if (location.hash.startsWith('#reset=')) boot(); });
boot();
})();
