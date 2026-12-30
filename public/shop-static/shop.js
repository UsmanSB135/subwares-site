(function () {
'use strict';
var KEY = 'sw_cart_v1';
function load() { try { var a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a.filter(function (x) { return x && typeof x.id === 'string'; }).slice(0, 10) : []; } catch (e) { return []; } }
function save(a) { try { localStorage.setItem(KEY, JSON.stringify(a)); } catch (e) {} badge(); }
function count() { return load().reduce(function (n, x) { return n + (x.qty || 1); }, 0); }
function badge() { var b = document.getElementById('cartn'); if (b) b.textContent = count(); }
function add(id, qty) { var c = load(), f = c.find(function (x) { return x.id === id; }); if (f) f.qty = Math.min(20, f.qty + qty); else c.push({ id: id, qty: qty }); save(c); }
function money(n) { return 'NGN ' + String(Math.round(+n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
function h(tag, a) { var e = document.createElement(tag); a = a || {}; for (var k in a) { var v = a[k]; if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k.indexOf('on') === 0) e.addEventListener(k.slice(2), v); else if (v === true) e.setAttribute(k, ''); else if (v !== false && v != null) e.setAttribute(k, v); } for (var i = 2; i < arguments.length; i++) { var c = arguments[i]; if (Array.isArray(c)) c.forEach(function (x) { if (x != null && x !== false) e.append(x.nodeType ? x : document.createTextNode(x)); }); else if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c)); } return e; }
function api(path, method, body) { return fetch('/api/shop/' + path, { method: method || 'GET', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-sw': '1' }, body: body ? JSON.stringify(body) : undefined }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.error || 'Something went wrong. Please try again.'); e.status = r.status; throw e; } return j; }); }); }
function flash(btn, t) { var o = btn.textContent; btn.textContent = t; btn.disabled = true; setTimeout(function () { btn.textContent = o; btn.disabled = false; }, 1200); }

// ---- add to cart buttons (store, item, home) ----
document.addEventListener('click', function (e) {
  var a = e.target.closest && e.target.closest('[data-add]'); if (a) { var q = 1; if (a.dataset.withqty) { var i = document.getElementById('qty'); q = Math.max(1, Math.min(20, parseInt(i && i.value, 10) || 1)); } add(a.dataset.add, q); flash(a, 'Added to cart'); return; }
  var m = e.target.closest && e.target.closest('[data-q]'); if (m) { var inp = document.getElementById('qty'); var v = (parseInt(inp.value, 10) || 1) + parseInt(m.dataset.q, 10); inp.value = Math.max(1, Math.min(+inp.max || 20, v)); upBuy(); return; }
  var t = e.target.closest && e.target.closest('[data-img]'); if (t) { document.getElementById('bigimg').src = t.dataset.img; document.querySelectorAll('[data-img]').forEach(function (x) { x.classList.toggle('on', x === t); }); }
});
function upBuy() { var b = document.getElementById('buynow'), i = document.getElementById('qty'); if (b && i) { var id = b.getAttribute('href').split('buy=')[1].split('&')[0]; b.setAttribute('href', '/shop/cart?buy=' + id + '&qty=' + (parseInt(i.value, 10) || 1)); } }
var qi = document.getElementById('qty'); if (qi) qi.addEventListener('input', upBuy);
badge();

var root = document.getElementById('shop-root'), view = root && root.dataset.view;

// ---- cart and checkout ----
function cartView() {
  var qs = new URLSearchParams(location.search), buy = qs.get('buy');
  if (buy) { var c = load().filter(function (x) { return x.id !== buy; }); c.push({ id: buy, qty: Math.max(1, Math.min(20, parseInt(qs.get('qty'), 10) || 1)) }); save(c); history.replaceState({}, '', '/shop/cart'); }
  var lines = document.getElementById('cartlines'), full = document.getElementById('cartfull'), empty = document.getElementById('cartempty'), form = document.getElementById('co'), msg = document.getElementById('com'), state = { total: 0 };
  function draw() {
    var c = load(); if (!c.length) { full.hidden = true; empty.hidden = false; return; }
    api('cart/price', 'POST', { items: c }).then(function (r) {
      if (!r.items.length) { save([]); full.hidden = true; empty.hidden = false; return; }
      save(r.items.map(function (x) { return { id: x.id, qty: x.qty }; })); full.hidden = false; empty.hidden = true; lines.replaceChildren();
      if (r.problems.length) lines.append(h('div', { class: 'msg bad', text: 'Some devices in your cart are no longer available and were removed.' }));
      r.items.forEach(function (x) {
        var qty = h('input', { type: 'number', min: 1, max: Math.min(20, x.stock), value: x.qty, 'aria-label': 'Quantity', style: 'width:70px;margin:0;padding:6px 8px', onchange: function () { var c2 = load(), f = c2.find(function (y) { return y.id === x.id; }); if (f) f.qty = Math.max(1, Math.min(Math.min(20, x.stock), parseInt(qty.value, 10) || 1)); save(c2); draw(); } });
        lines.append(h('div', { class: 'ci' }, x.image ? h('img', { src: x.image, alt: '' }) : h('span'), h('div', {}, h('h4', {}, h('a', { href: '/shop/item/' + x.id, text: x.title })), h('small', { text: x.type + ' | ' + x.cond }), h('div', { style: 'margin-top:6px' }, qty, ' ', h('button', { class: 'rm', type: 'button', onclick: function () { save(load().filter(function (y) { return y.id !== x.id; })); draw(); } }, 'Remove'))), h('strong', { text: money(x.price * x.qty) })));
      });
      document.getElementById('sub').textContent = money(r.subtotal); if (r.delivery) document.getElementById('del').textContent = money(r.delivery); document.getElementById('tot').textContent = money(r.total); state.total = r.total;
      var pod = form.querySelector('input[value=pod]'); if (pod && !r.pod) pod.closest('label').remove();
    }).catch(function (e) { lines.replaceChildren(h('div', { class: 'msg bad', text: e.message })); full.hidden = false; });
  }
  draw();
  form.addEventListener('submit', function (ev) {
    ev.preventDefault(); msg.replaceChildren(); var fd = new FormData(form), btn = document.getElementById('placebtn'), method = fd.get('method') || 'paystack';
    var buyer = {}; ['name', 'phone', 'email', 'address', 'city', 'state', 'note'].forEach(function (k) { buyer[k] = String(fd.get(k) || '').trim(); });
    btn.disabled = true; btn.textContent = method === 'pod' ? 'Placing your order...' : 'Taking you to Paystack...';
    api('order', 'POST', { items: load(), buyer: buyer, method: method, website: fd.get('website') }).then(function (r) { if (method === 'pod') save([]); if (r.pay) { try { sessionStorage.setItem('sw_last_order', r.url); } catch (e) {} save([]); location.href = r.pay; } else location.href = r.url; })
      .catch(function (e) { msg.replaceChildren(h('div', { class: 'msg bad', text: e.message })); btn.disabled = false; btn.textContent = 'Place order'; window.scrollTo({ top: form.offsetTop - 80, behavior: 'smooth' }); });
  });
}

function orderView() {
  var b = document.getElementById('retrypay'); if (b) b.addEventListener('click', function () { b.disabled = true; api('order/pay', 'POST', { code: b.dataset.code, k: b.dataset.k }).then(function (r) { location.href = r.pay; }).catch(function (e) { alert(e.message); b.disabled = false; }); });
  if (new URLSearchParams(location.search).get('paid')) save([]);
}
function lookupView() {
  var f = document.getElementById('lookup'), m = document.getElementById('lkm');
  f.addEventListener('submit', function (ev) { ev.preventDefault(); m.replaceChildren(); var fd = new FormData(f); api('order/lookup', 'POST', { code: fd.get('code'), email: fd.get('email') }).then(function (r) { location.href = r.url; }).catch(function (e) { m.replaceChildren(h('div', { class: 'msg bad', text: e.message })); }); });
}

// ---- seller portal ----
function shrink(file) {
  return createImageBitmap(file).then(function (bmp) {
    var w = bmp.width, hh = bmp.height, mx = 1100; if (w > mx) { hh = Math.round(hh * mx / w); w = mx; }
    var cv = document.createElement('canvas'); cv.width = w; cv.height = hh; var cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, hh); cx.drawImage(bmp, 0, 0, w, hh);
    var tryQ = function (qs) { var q = qs.shift(); return new Promise(function (res) { cv.toBlob(res, 'image/jpeg', q); }).then(function (bl) { if (bl && bl.size <= 600 * 1024) return bl; if (!qs.length) throw new Error('That photo is too detailed to shrink enough. Try another.'); return tryQ(qs); }); };
    return tryQ([0.85, 0.72, 0.6, 0.45, 0.35]);
  });
}
function b64(blob) { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(String(r.result).split(',')[1]); }; r.onerror = rej; r.readAsDataURL(blob); }); }
var STAT = { pending: 'Waiting for approval', live: 'Live', rejected: 'Not approved', hidden: 'Hidden', sold: 'Sold' };
function sellView() {
  var box = document.getElementById('sell'), ME = null;
  function authScreen(tab) {
    var err = h('div'), hash = location.hash;
    if (hash.indexOf('#reset=') === 0) { var pw = h('input', { type: 'password', minlength: 8, required: true, autocomplete: 'new-password' }); return box.replaceChildren(h('form', { class: 'f', style: 'max-width:460px', onsubmit: function (e) { e.preventDefault(); api('seller/reset', 'POST', { token: hash.slice(7), password: pw.value }).then(function () { location.hash = ''; authScreen('in'); err.replaceChildren(h('div', { class: 'msg ok', text: 'Password changed. Sign in.' })); }).catch(function (x) { err.replaceChildren(h('div', { class: 'msg bad', text: x.message })); }); } }, h('h2', { text: 'Choose a new password' }), err, h('label', {}, 'New password (8 or more characters)', pw), h('button', { class: 'btn pri', type: 'submit' }, 'Save password'))); }
    var f = function (n, l, t, x) { return h('label', {}, l, h('input', Object.assign({ name: n, type: t || 'text', required: true }, x || {}))); };
    var reg = tab === 'reg', form = h('form', { class: 'f', style: 'max-width:460px', onsubmit: function (e) { e.preventDefault(); err.replaceChildren(); var fd = new FormData(form), o = {}; fd.forEach(function (v, k) { o[k] = v; }); api('seller/' + (reg ? 'register' : 'login'), 'POST', o).then(dash).catch(function (x) { err.replaceChildren(h('div', { class: 'msg bad', text: x.message })); }); } },
      err, reg ? f('name', 'Your name', 'text', { autocomplete: 'name' }) : null, f('email', 'Email', 'email', { autocomplete: 'username' }), reg ? f('phone', 'Phone / WhatsApp number', 'tel', { autocomplete: 'tel' }) : null, f('password', reg ? 'Password (8 or more characters)' : 'Password', 'password', { autocomplete: reg ? 'new-password' : 'current-password', minlength: 8 }), reg ? h('input', { class: 'hp', name: 'website', tabindex: -1, autocomplete: 'off' }) : null,
      h('button', { class: 'btn pri', type: 'submit' }, reg ? 'Create seller account' : 'Sign in'), ' ', !reg ? h('button', { class: 'btn', type: 'button', onclick: forgot }, 'Forgot password') : null);
    box.replaceChildren(h('div', { class: 'tabs2' }, h('button', { class: reg ? '' : 'on', type: 'button', onclick: function () { authScreen('in'); } }, 'Sign in'), h('button', { class: reg ? 'on' : '', type: 'button', onclick: function () { authScreen('reg'); } }, 'Create seller account')), form,
      h('div', { class: 'box', style: 'max-width:460px' }, h('strong', { text: 'How selling works' }), h('ol', { style: 'margin:8px 0 0;padding-left:18px;color:var(--muted)' }, h('li', { text: 'Create an account and add your device with photos, specifications and price.' }), h('li', { text: 'We review the listing, then it goes live in the shop.' }), h('li', { text: 'When it sells, we contact you to arrange the handover and your payout.' }))));
  }
  function forgot() { var em = h('input', { type: 'email', required: true }), m = h('div'); box.replaceChildren(h('form', { class: 'f', style: 'max-width:460px', onsubmit: function (e) { e.preventDefault(); api('seller/forgot', 'POST', { email: em.value }).then(function (r) { m.replaceChildren(h('div', { class: 'msg ok', text: r.message })); }).catch(function (x) { m.replaceChildren(h('div', { class: 'msg bad', text: x.message })); }); } }, h('h2', { text: 'Reset your password' }), m, h('label', {}, 'Your email', em), h('button', { class: 'btn pri', type: 'submit' }, 'Send link'), ' ', h('button', { class: 'btn', type: 'button', onclick: function () { authScreen('in'); } }, 'Back'))); }
  function dash() {
    api('seller/me').then(function (d) {
      ME = d; var tab = 'items';
      function paint() {
        var head = h('div', { class: 'row', style: 'justify-content:space-between;align-items:center;margin:0 0 16px' }, h('div', {}, h('h2', { style: 'margin:0', text: 'Hello, ' + d.seller.name }), h('small', { style: 'color:var(--muted)', text: d.seller.email + ' | ' + d.seller.phone })), h('div', { class: 'row', style: 'margin:0' }, h('button', { class: 'btn pri', type: 'button', onclick: function () { edit(null); } }, 'Add a device'), h('button', { class: 'btn', type: 'button', onclick: function () { api('seller/logout', 'POST').then(function () { authScreen('in'); }); } }, 'Sign out')));
        var tabs = h('div', { class: 'tabs2' }, ['items', 'sales'].map(function (t) { return h('button', { type: 'button', class: tab === t ? 'on' : '', onclick: function () { tab = t; paint(); } }, t === 'items' ? 'My devices (' + d.items.length + ')' : 'My sales (' + d.sales.length + ')'); }));
        var body = tab === 'items' ? (d.items.length ? h('div', { class: 'sl' }, d.items.map(function (i) {
          return h('div', { class: 'listrow' }, i.images[0] ? h('img', { src: i.images[0], alt: '' }) : h('span'), h('div', {}, h('strong', { text: i.title }), h('div', { style: 'color:var(--muted);font-size:.9rem' }, money(i.price) + ' | qty ' + i.qty + ' | ', h('span', { class: 'pill ' + (i.status === 'live' ? 'live' : i.status === 'pending' ? 'beta' : ''), text: STAT[i.status] || i.status }))),
            h('div', { class: 'row', style: 'margin:0' }, h('button', { class: 'btn', style: 'padding:7px 12px', type: 'button', onclick: function () { edit(i); } }, 'Edit'), i.status !== 'sold' ? h('button', { class: 'btn', style: 'padding:7px 12px', type: 'button', onclick: function () { if (confirm('Mark this device as sold?')) api('seller/item/sold', 'POST', { id: i.id }).then(dash); } }, 'Mark sold') : null, h('button', { class: 'btn', style: 'padding:7px 12px;color:#b91c1c', type: 'button', onclick: function () { if (confirm('Delete this listing?')) api('seller/item/delete', 'POST', { id: i.id }).then(dash); } }, 'Delete')));
        })) : h('div', { class: 'card', style: 'border-style:dashed;background:transparent' }, h('h3', { text: 'No devices yet' }), h('p', { text: 'Add your first device. Good photos and clear specifications sell faster.' }))) :
          (d.sales.length ? h('div', { class: 'sl' }, d.sales.map(function (s) { return h('div', { class: 'listrow', style: 'grid-template-columns:1fr auto' }, h('div', {}, h('strong', { text: s.title + ' x' + s.qty }), h('div', { style: 'color:var(--muted);font-size:.9rem', text: 'Order ' + s.code + ' | ' + new Date(s.date).toLocaleDateString('en-GB') + ' | ' + (s.paid ? 'Paid' : 'Pay on delivery') })), h('strong', { text: money(s.price * s.qty) })); }).concat([h('p', { style: 'color:var(--muted)', text: 'Subwares Solutions contacts you to arrange the handover and your payout.' })])) : h('p', { text: 'No sales yet.' }));
        box.replaceChildren(head, tabs, body);
      }
      paint();
    }).catch(function (e) { if (e.status === 401) authScreen('in'); else box.replaceChildren(h('div', { class: 'msg bad', text: e.message })); });
  }
  function edit(it) {
    var d = ME, v = it || { title: '', cat: '', cond: '', price: '', qty: 1, brand: '', descr: '', specs: '', images: [] }, images = v.images.slice(), err = h('div'), gal = h('div', { class: 'imgs' });
    function drawImgs() { gal.replaceChildren(); images.forEach(function (u, i) { gal.append(h('div', { class: 'ib' }, h('img', { src: u, alt: '' }), h('button', { type: 'button', 'aria-label': 'Remove photo', onclick: function () { images.splice(i, 1); drawImgs(); } }, 'x'))); }); if (images.length < 4) { var fi = h('input', { type: 'file', accept: 'image/*', multiple: true, style: 'display:none', onchange: function () { var files = Array.prototype.slice.call(fi.files).slice(0, 4 - images.length), p = Promise.resolve(); files.forEach(function (f) { p = p.then(function () { return shrink(f).then(b64).then(function (data) { return api('seller/image', 'POST', { mime: 'image/jpeg', data: data, name: f.name }); }).then(function (r) { images.push(r.url); drawImgs(); }); }); }); p.catch(function (e) { err.replaceChildren(h('div', { class: 'msg bad', text: e.message })); }); } }); gal.append(h('button', { class: 'btn', type: 'button', style: 'height:72px', onclick: function () { fi.click(); } }, '+ Add photo'), fi); } }
    drawImgs();
    var I = function (n, l, x) { return h('label', {}, l, h('input', Object.assign({ name: n, value: v[n] == null ? '' : v[n] }, x || {}))); };
    var form = h('form', { class: 'f', onsubmit: function (e) { e.preventDefault(); err.replaceChildren(); var fd = new FormData(form), o = { id: it && it.id, images: images }; fd.forEach(function (val, k) { o[k] = val; }); var sb = form.querySelector('[type=submit]'); sb.disabled = true; api('seller/item', 'POST', o).then(function (r) { if (r.status === 'pending') alert('Saved. Your listing will appear in the shop once we approve it.'); dash(); }).catch(function (x) { err.replaceChildren(h('div', { class: 'msg bad', text: x.message })); sb.disabled = false; window.scrollTo({ top: 0, behavior: 'smooth' }); }); } },
      h('h2', { text: it ? 'Edit device' : 'Add a device' }), err, I('title', 'Title (brand, model and key spec)', { required: true, maxlength: 120, placeholder: 'HP EliteBook 840 G5, Core i7, 16GB RAM, 512GB SSD' }),
      h('div', { class: 'cols' }, h('label', {}, 'Category', h('select', { name: 'cat', required: true }, h('option', { value: '', text: 'Choose...' }), d.cats.map(function (c) { return h('option', { value: c[0], selected: c[0] === v.cat, text: c[1] }); }))), h('label', {}, 'Condition', h('select', { name: 'cond', required: true }, h('option', { value: '', text: 'Choose...' }), d.conds.map(function (c) { return h('option', { value: c[0], selected: c[0] === v.cond, text: c[1] }); })))),
      h('div', { class: 'cols' }, I('brand', 'Brand', { maxlength: 50 }), I('price', 'Price (NGN)', { type: 'number', min: 100, required: true, inputmode: 'numeric' }), I('qty', 'Quantity available', { type: 'number', min: 1, max: 999, required: true })),
      h('label', {}, 'Description (condition, what is included, warranty)', h('textarea', { name: 'descr', rows: 5, maxlength: 2000 }, v.descr)),
      h('label', {}, 'Specifications (one per line, like Processor: Intel Core i7)', h('textarea', { name: 'specs', rows: 7, maxlength: 3000, placeholder: 'Processor: Intel Core i7-8650U\nRAM: 16GB DDR4\nStorage: 512GB SSD\nScreen: 14 inch Full HD\nBattery: about 3 hours' }, v.specs)),
      h('div', { style: 'margin-bottom:14px' }, h('strong', { text: 'Photos (up to 4)' }), h('div', { style: 'margin-top:6px' }, gal)),
      d.approval ? h('p', { style: 'color:var(--muted)', text: 'Every new or changed listing is checked by Subwares before it goes live.' }) : null,
      h('div', { class: 'row' }, h('button', { class: 'btn pri', type: 'submit' }, 'Save device'), h('button', { class: 'btn', type: 'button', onclick: dash }, 'Cancel')));
    box.replaceChildren(form); window.scrollTo({ top: 0 });
  }
  dash();
}
if (view === 'cart') cartView(); else if (view === 'order') orderView(); else if (view === 'lookup') lookupView(); else if (view === 'sell') sellView();
})();
