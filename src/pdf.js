// Receipt PDF written by hand (no libraries): text, QR code, round stamp and the uploaded signature.
import { qr } from './qr.js';

const W_REG = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const W_BOLD = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];
const clean = s => String(s == null ? '' : s).replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/\u20a6/g, 'NGN ').replace(/[\u2022\u25aa\u00b7]/g, '-').replace(/[\r\n\t]+/g, ' ').replace(/[^\x20-\x7e\xa0-\xff]/g, '?');
export const textW = (s, size, bold) => { const t = bold ? W_BOLD : W_REG; let w = 0; for (const ch of clean(s)) { const c = ch.charCodeAt(0); w += (c >= 32 && c <= 126 ? t[c - 32] : 556); } return w * size / 1000; };
const esc = s => clean(s).replace(/([()\\])/g, '\\$1');
export function wrap(s, size, bold, max) {
  const out = []; let line = '';
  for (const word of clean(s).split(' ')) {
    if (!word) continue; const t = line ? line + ' ' + word : word;
    if (textW(t, size, bold) <= max) { line = t; continue; }
    if (line) out.push(line);
    if (textW(word, size, bold) <= max) line = word; else { let part = ''; for (const ch of word) { if (textW(part + ch, size, bold) > max) { out.push(part); part = ch; } else part += ch; } line = part; }
  }
  if (line) out.push(line); return out;
}
const num = n => (Math.round(n * 100) / 100).toString();
export const NAVY = [0.07, 0.157, 0.42], BLUE = [0.118, 0.533, 0.847], AMBER = [0.96, 0.65, 0.137], GREY = [0.4, 0.45, 0.53], LINE = [0.87, 0.9, 0.96], PALE = [0.94, 0.96, 0.99];
const rg = c => c.map(num).join(' ');

// Letters placed along a circle. Returns [{ c, x, y, rot }] with y pointing up; rot in degrees, counter-clockwise.
export function arcChars(text, r, size, bold, where, track = 0, span = 0) {
  const cs = [...clean(text)]; if (span && cs.length > 1) track = Math.max(0, (span * Math.PI / 180 * r - cs.reduce((a, ch) => a + textW(ch, size, bold), 0)) / (cs.length - 1));
  const chars = cs, ws = chars.map(ch => textW(ch, size, bold) + track), total = ws.reduce((a, b) => a + b, 0) - track, A = total / r, out = []; let cum = 0;
  chars.forEach((c, i) => {
    const mid = cum + (ws[i] - track) / 2; cum += ws[i];
    const th = where === 'top' ? Math.PI / 2 + A / 2 - mid / r : 3 * Math.PI / 2 - A / 2 + mid / r, ph = where === 'top' ? th - Math.PI / 2 : th + Math.PI / 2, hw = (ws[i] - track) / 2;
    out.push({ c, x: r * Math.cos(th) - hw * Math.cos(ph), y: r * Math.sin(th) - hw * Math.sin(ph), rot: ph * 180 / Math.PI });
  });
  return out;
}

export function starPts(cx, cy, R, r) { const o = []; for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r : R; o.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]); } return o; }
export const nameParts = n => { const w = String(n || 'Subwares Solutions').toUpperCase().split(/\s+/); return w.length > 1 ? [w[0], w.slice(1).join(' ')] : [w[0], '']; };
// ---------- images ----------
function jpegInfo(u8) {
  if (u8[0] !== 0xff || u8[1] !== 0xd8) return null; let i = 2;
  while (i < u8.length - 9) { if (u8[i] !== 0xff) { i++; continue; } const m = u8[i + 1]; if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: (u8[i + 5] << 8) | u8[i + 6], w: (u8[i + 7] << 8) | u8[i + 8], n: u8[i + 9] }; i += 2 + ((u8[i + 2] << 8) | u8[i + 3]); }
  return null;
}
const collect = async (stream) => new Uint8Array(await new Response(stream).arrayBuffer());
const inflate = u8 => collect(new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate')));
const deflate = u8 => collect(new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate')));
async function pngInfo(u8) {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10]; if (u8.length < 33 || sig.some((v, i) => u8[i] !== v)) return null;
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); let p = 8, w = 0, h = 0, depth = 0, ct = 0, il = 0, plte = null, trns = null; const idat = [];
  while (p + 8 <= u8.length) { const len = dv.getUint32(p), type = String.fromCharCode(u8[p + 4], u8[p + 5], u8[p + 6], u8[p + 7]), d = u8.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') { w = dv.getUint32(p + 8); h = dv.getUint32(p + 12); depth = u8[p + 16]; ct = u8[p + 17]; il = u8[p + 20]; } else if (type === 'PLTE') plte = d; else if (type === 'tRNS') trns = d; else if (type === 'IDAT') idat.push(d); else if (type === 'IEND') break; p += 12 + len; }
  if (depth !== 8 || il !== 0 || ![0, 2, 3, 4, 6].includes(ct) || !w || !h || w * h > 4e6) return null;
  const all = new Uint8Array(idat.reduce((a, b) => a + b.length, 0)); let o = 0; for (const d of idat) { all.set(d, o); o += d.length; }
  const raw = await inflate(all), ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ct], stride = w * ch, px = new Uint8Array(stride * h);
  for (let y = 0; y < h; y++) { const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, dst = y * stride;
    for (let x = 0; x < stride; x++) { const a = x >= ch ? px[dst + x - ch] : 0, b = y ? px[dst - stride + x] : 0, c = x >= ch && y ? px[dst - stride + x - ch] : 0; let v = raw[src + x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1; else if (f === 4) { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; } px[dst + x] = v & 255; } }
  const rgb = new Uint8Array(w * h * 3); let alpha = null;
  for (let i = 0; i < w * h; i++) {
    if (ct === 2) { rgb[i * 3] = px[i * 3]; rgb[i * 3 + 1] = px[i * 3 + 1]; rgb[i * 3 + 2] = px[i * 3 + 2]; }
    else if (ct === 6) { rgb.set(px.subarray(i * 4, i * 4 + 3), i * 3); (alpha = alpha || new Uint8Array(w * h))[i] = px[i * 4 + 3]; }
    else if (ct === 0) rgb[i * 3] = rgb[i * 3 + 1] = rgb[i * 3 + 2] = px[i];
    else if (ct === 4) { rgb[i * 3] = rgb[i * 3 + 1] = rgb[i * 3 + 2] = px[i * 2]; (alpha = alpha || new Uint8Array(w * h))[i] = px[i * 2 + 1]; }
    else if (ct === 3 && plte) { const k = px[i]; rgb[i * 3] = plte[k * 3]; rgb[i * 3 + 1] = plte[k * 3 + 1]; rgb[i * 3 + 2] = plte[k * 3 + 2]; if (trns) (alpha = alpha || new Uint8Array(w * h).fill(255))[i] = k < trns.length ? trns[k] : 255; }
  }
  return { w, h, rgb: await deflate(rgb), alpha: alpha ? await deflate(alpha) : null };
}

class Doc {
  constructor() { this.objs = []; this.pages = []; }
  add(body) { this.objs.push(body); return this.objs.length; }
  set(id, body) { this.objs[id - 1] = body; }
  stream(dict, data) { return { dict, data: typeof data === 'string' ? new TextEncoder().encode(data) : data }; }
  bytes() {
    const enc = new TextEncoder(), parts = [], offs = []; let len = 0; const push = u => { parts.push(u); len += u.length; };
    push(enc.encode('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'));
    this.objs.forEach((o, i) => { offs.push(len); push(enc.encode((i + 1) + ' 0 obj\n'));
      if (typeof o === 'string') push(enc.encode(o)); else { push(enc.encode('<< ' + o.dict + ' /Length ' + o.data.length + ' >>\nstream\n')); push(o.data); push(enc.encode('\nendstream')); }
      push(enc.encode('\nendobj\n')); });
    const x = len; push(enc.encode('xref\n0 ' + (this.objs.length + 1) + '\n0000000000 65535 f \n' + offs.map(n => String(n).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<< /Size ' + (this.objs.length + 1) + ' /Root ' + this.root + ' 0 R >>\nstartxref\n' + x + '\n%%EOF'));
    const out = new Uint8Array(len); let p = 0; for (const u of parts) { out.set(u, p); p += u.length; } return out;
  }
}

const money = n => 'NGN ' + String(Math.round(+n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
export const fmtDate = ms => new Date(ms).toLocaleDateString('en-GB', { timeZone: 'Africa/Lagos', day: 'numeric', month: 'short', year: 'numeric' });
export const fmtDateTime = ms => fmtDate(ms) + ', ' + new Date(ms).toLocaleTimeString('en-GB', { timeZone: 'Africa/Lagos', hour: '2-digit', minute: '2-digit' });
export { money };

// d: { order, shop, site, logo: Uint8Array|null, sig: Uint8Array|null, qrText, paid }
export async function receiptPdf(d) {
  const { order: o, shop, site } = d, doc = new Doc(), name = site.name || 'Subwares Solutions', rc = (site.rc || 'RC 10094970');
  const imgs = [];
  const addImage = async (u8, kind) => {
    if (!u8) return null;
    const j = jpegInfo(u8); if (j && (j.n === 3 || j.n === 1)) { const id = doc.add(doc.stream('/Type /XObject /Subtype /Image /Width ' + j.w + ' /Height ' + j.h + ' /ColorSpace /' + (j.n === 3 ? 'DeviceRGB' : 'DeviceGray') + ' /BitsPerComponent 8 /Filter /DCTDecode', u8)); imgs.push([kind, id]); return { id, w: j.w, h: j.h }; }
    const p = await pngInfo(u8).catch(() => null); if (!p) return null;
    let sm = ''; if (p.alpha) { const sid = doc.add(doc.stream('/Type /XObject /Subtype /Image /Width ' + p.w + ' /Height ' + p.h + ' /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode', p.alpha)); sm = ' /SMask ' + sid + ' 0 R'; }
    const id = doc.add(doc.stream('/Type /XObject /Subtype /Image /Width ' + p.w + ' /Height ' + p.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode' + sm, p.rgb)); imgs.push([kind, id]); return { id, w: p.w, h: p.h };
  };
  const logo = await addImage(d.logo, 'Logo'), sig = await addImage(d.sig, 'Sig');
  const PW = 595, PH = 842, M = 40; let c, y, pageNo = 0; const pages = [];
  const T = (x, yy, s, size, o = {}) => { const w = textW(s, size, o.bold); const xx = o.right ? x - w : o.center ? x - w / 2 : x; c.push('BT /' + (o.bold ? 'F2' : 'F1') + ' ' + num(size) + ' Tf ' + rg(o.color || [0.06, 0.09, 0.16]) + ' rg ' + num(xx) + ' ' + num(yy) + ' Td (' + esc(s) + ') Tj ET'); };
  const R = (x, yy, w, h, col) => c.push(rg(col) + ' rg ' + num(x) + ' ' + num(yy) + ' ' + num(w) + ' ' + num(h) + ' re f');
  const L = (x1, y1, x2, y2, col, w = 0.6) => c.push(rg(col) + ' RG ' + num(w) + ' w ' + num(x1) + ' ' + num(y1) + ' m ' + num(x2) + ' ' + num(y2) + ' l S');
  const page = () => { c = []; pages.push(c); pageNo++; y = PH - M; };
  const header = first => {
    if (first) {
      R(0, PH - 86, PW, 86, NAVY); R(0, PH - 90, PW, 4, AMBER);
      if (logo) c.push('q 52 0 0 52 ' + M + ' ' + (PH - 71) + ' cm /Logo Do Q');
      T(M + 64, PH - 36, name.toUpperCase(), 17, { bold: true, color: [1, 1, 1] }); T(M + 64, PH - 51, rc + '  |  ' + (site.tagline || 'Software - Hardware - Expertise'), 8.5, { color: [0.78, 0.86, 0.97] });
      T(M + 64, PH - 64, [site.email || 'info@subwares.com', site.phone || 'WhatsApp +234 916 073 5758'].join('   |   '), 8.5, { color: [0.78, 0.86, 0.97] });
      T(PW - M, PH - 40, d.paid ? 'RECEIPT' : 'ORDER CONFIRMATION', d.paid ? 22 : 15, { bold: true, color: [1, 1, 1], right: true });
      const lab = d.paid ? 'PAID' : 'PAY ON DELIVERY - UNPAID', lw = textW(lab, 8.5, true) + 18; R(PW - M - lw, PH - 66, lw, 17, d.paid ? [0.02, 0.59, 0.41] : AMBER); T(PW - M - lw / 2, PH - 61, lab, 8.5, { bold: true, center: true, color: d.paid ? [1, 1, 1] : [0.07, 0.09, 0.16] });
      y = PH - 118;
    } else { R(0, PH - 30, PW, 30, NAVY); T(M, PH - 20, name.toUpperCase() + '  -  ' + (d.paid ? 'Receipt ' : 'Order ') + o.code, 9.5, { bold: true, color: [1, 1, 1] }); y = PH - 56; }
  };
  page(); header(true);
  // billed to + details
  const label = (x, yy, s) => T(x, yy, s, 7.5, { bold: true, color: BLUE });
  label(M, y, 'BILLED TO'); label(330, y, 'DETAILS');
  let by = y - 14; T(M, by, o.name, 11, { bold: true }); by -= 13;
  for (const s of [o.email, o.phone, ...wrap([o.address, o.city, o.state].filter(Boolean).join(', '), 9, false, 250)]) { T(M, by, s, 9, { color: GREY }); by -= 12; }
  const det = [['Receipt no.', 'RCT-' + o.code.replace(/^SWS-/, '')], ['Order no.', o.code], ['Date', fmtDate(o.paid_at || o.created)], ['Payment', o.method === 'pod' ? 'Pay on delivery' : 'Paystack (card, bank, transfer)'], ['Reference', o.ref || (o.method === 'pod' ? 'Due on delivery' : o.code)]];
  let dy = y - 14; for (const [k, v] of det) { T(330, dy, k, 8.5, { color: GREY }); T(PW - M, dy, v, 9, { bold: true, right: true }); dy -= 13; }
  y = Math.min(by, dy) - 14;
  // items table
  const cols = { n: M + 6, item: M + 28, qty: 392, unit: 470, amt: PW - M - 6 };
  const thead = () => { R(M, y - 16, PW - 2 * M, 18, NAVY); const t = (x, s, r) => T(x, y - 10.5, s, 8, { bold: true, color: [1, 1, 1], right: r }); t(cols.n, '#'); t(cols.item, 'ITEM'); t(cols.qty, 'QTY', true); t(cols.unit, 'UNIT PRICE', true); t(cols.amt, 'AMOUNT', true); y -= 22; };
  thead();
  o.items.forEach((it, i) => {
    const w = cols.qty - cols.item - 34, lines = [];
    lines.push([wrap(it.title, 9.5, true, w).slice(0, 2), 9.5, true, [0.06, 0.09, 0.16]]);
    lines.push([[[it.type, it.cond].filter(Boolean).join('  |  ')], 8, false, BLUE]);
    if (it.desc) lines.push([wrap(it.desc, 8, false, w).slice(0, 2), 8, false, GREY]);
    if (it.specs) lines.push([wrap('Specs: ' + it.specs, 8, false, w).slice(0, 3), 8, false, GREY]);
    const h = lines.reduce((a, l) => a + l[0].length * (l[1] + 2.6), 0) + 10;
    if (y - h < 70) { page(); header(false); thead(); }
    let ty = y - 8; for (const [ls, size, bold, col] of lines) for (const s of ls) { T(cols.item, ty, s, size, { bold, color: col }); ty -= size + 2.6; }
    T(cols.n, y - 8, String(i + 1), 9, { color: GREY }); T(cols.qty, y - 8, String(it.qty), 9.5, { right: true }); T(cols.unit, y - 8, money(it.price), 9.5, { right: true }); T(cols.amt, y - 8, money(it.price * it.qty), 9.5, { bold: true, right: true });
    y -= h; L(M, y, PW - M, y, LINE);
  });
  // totals
  if (y < 300) { page(); header(false); }
  y -= 8; const tx = 360, tv = PW - M - 6;
  T(tx, y - 4, 'Subtotal', 9.5, { color: GREY }); T(tv, y - 4, money(o.subtotal), 9.5, { right: true }); y -= 15;
  T(tx, y - 4, 'Delivery', 9.5, { color: GREY }); T(tv, y - 4, o.delivery ? money(o.delivery) : 'Free / arranged', 9.5, { right: true }); y -= 11;
  R(tx - 10, y - 30, PW - M - tx + 10, 28, PALE); L(tx - 10, y - 2, PW - M, y - 2, BLUE, 1);
  T(tx, y - 20, d.paid ? 'TOTAL PAID' : 'AMOUNT DUE', 10, { bold: true, color: NAVY }); T(tv, y - 20, money(o.total), 13, { bold: true, right: true, color: NAVY }); y -= 46;
  // QR + stamp
  if (y < 230) { page(); header(false); }
  const q = qr(d.qrText, 'L'), cell = Math.max(2, Math.min(3.2, 116 / q.size)), qsize = q.size * cell, qx = M, qy = y - qsize - 6;
  R(qx - 6, qy - 6, qsize + 12, qsize + 12, [1, 1, 1]); c.push(rg(LINE) + ' RG 0.8 w ' + num(qx - 6) + ' ' + num(qy - 6) + ' ' + num(qsize + 12) + ' ' + num(qsize + 12) + ' re S'); c.push(rg(NAVY) + ' rg');
  for (let yy = 0; yy < q.size; yy++) { let xx = 0; while (xx < q.size) { if (q.get(xx, yy)) { let w = 1; while (xx + w < q.size && q.get(xx + w, yy)) w++; c.push(num(qx + xx * cell) + ' ' + num(qy + (q.size - 1 - yy) * cell) + ' ' + num(w * cell + 0.05) + ' ' + num(cell + 0.05) + ' re'); xx += w; } else xx++; } } c.push('f');
  T(qx, qy - 20, 'Scan to see the details of this purchase', 7.5, { color: GREY }); T(qx, qy - 30, 'item, price, specifications, date and buyer', 7.5, { color: GREY });
  // signatory block with stamp
  const sx = 420, sy = qy + qsize / 2 + 8;
  if (d.paid) {
    const Rr = 70, ang = -8 * Math.PI / 180, ca = Math.cos(ang), sa = Math.sin(ang);
    c.push('q ' + [ca, sa, -sa, ca, sx, sy].map(num).join(' ') + ' cm');
    c.push(rg(BLUE) + ' RG 2.4 w ' + circle(0, 0, Rr) + ' S ' + '1 w ' + circle(0, 0, Rr - 5) + ' S ' + '0.9 w ' + circle(0, 0, Rr - 22) + ' S');
    const ring = (s, r, size, where, track, span) => { for (const k of arcChars(s, r, size, true, where, track, span)) { const cr = Math.cos(k.rot * Math.PI / 180), sr = Math.sin(k.rot * Math.PI / 180); c.push('BT /F2 ' + size + ' Tf ' + rg(NAVY) + ' rg ' + [cr, sr, -sr, cr, k.x, k.y].map(num).join(' ') + ' Tm (' + esc(k.c) + ') Tj ET'); } };
    const [nTop, nBot] = nameParts(name); ring(nTop, Rr - 17, 12.5, 'top', 0, 122); if (nBot) ring(nBot, Rr - 9, 12.5, 'bottom', 0, 122);
    c.push(rg(BLUE) + ' rg ' + [-1, 1].map(sg => { const pts = starPts(sg * (Rr - 13.5), 0, 5, 2.1); return pts.map((q, i) => num(q[0]) + ' ' + num(q[1]) + (i ? ' l' : ' m')).join(' ') + ' h f'; }).join(' '));
    if (sig) { const bw = 66, bh = 30, sc = Math.min(bw / sig.w, bh / sig.h), dw = sig.w * sc, dh = sig.h * sc; c.push('q /GS1 gs ' + [dw, 0, 0, dh, -dw / 2, -6 + (bh - dh) / 2].map(num).join(' ') + ' cm /Sig Do Q'); }
    L(-30, -8, 30, -8, NAVY, 0.7); T(0, -20, fmtDate(o.paid_at || o.created).toUpperCase(), 9, { bold: true, center: true, color: NAVY });
    c.push('Q');
  } else { T(sx, sy + 8, 'Stamp and signature are added', 9, { bold: true, center: true, color: GREY }); T(sx, sy - 5, 'once payment is received.', 9, { bold: true, center: true, color: GREY }); }
  L(sx - 80, qy - 8, sx + 80, qy - 8, NAVY, 0.8); T(sx, qy - 20, 'Authorised signatory', 8.5, { bold: true, center: true, color: NAVY }); T(sx, qy - 31, shop.signatoryTitle || 'Sales Manager', 8, { center: true, color: GREY });
  y = qy - 50;
  const note = (shop.receiptNote || 'Goods sold are checked before delivery. Please keep this receipt as proof of purchase. This receipt is valid with the Subwares Solutions stamp and authorised signature.');
  for (const s of wrap(note, 8, false, PW - 2 * M)) { if (y < 56) break; T(M, y, s, 8, { color: GREY }); y -= 10.5; }
  // footers
  const total = pages.length;
  pages.forEach((p, i) => { c = p; L(M, 40, PW - M, 40, LINE); T(M, 28, name + '  |  ' + rc + '  |  ' + (d.paid ? 'Receipt ' : 'Order ') + o.code, 7.5, { color: GREY }); T(PW - M, 28, 'Page ' + (i + 1) + ' of ' + total, 7.5, { color: GREY, right: true }); });
  const f1 = doc.add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'), f2 = doc.add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const res = '<< /Font << /F1 ' + f1 + ' 0 R /F2 ' + f2 + ' 0 R >> /ExtGState << /GS1 << /BM /Multiply >> >>' + (imgs.length ? ' /XObject << ' + imgs.map(([k, id]) => '/' + k + ' ' + id + ' 0 R').join(' ') + ' >>' : '') + ' >>';
  const pagesId = doc.objs.length + 1 + pages.length * 2, pageIds = [];
  pages.forEach(p => { const cid = doc.add(doc.stream('', p.join('\n'))); pageIds.push(doc.add('<< /Type /Page /Parent ' + pagesId + ' 0 R /MediaBox [0 0 ' + PW + ' ' + PH + '] /Resources ' + res + ' /Contents ' + cid + ' 0 R >>')); });
  doc.add('<< /Type /Pages /Kids [' + pageIds.map(i => i + ' 0 R').join(' ') + '] /Count ' + pageIds.length + ' >>');
  doc.root = doc.add('<< /Type /Catalog /Pages ' + pagesId + ' 0 R >>');
  return doc.bytes();
}
// circle as four Bezier curves (subpath, caller strokes or fills)
function circle(cx, cy, r) { const k = 0.5523 * r, f = n => num(n); return f(cx + r) + ' ' + f(cy) + ' m ' + f(cx + r) + ' ' + f(cy + k) + ' ' + f(cx + k) + ' ' + f(cy + r) + ' ' + f(cx) + ' ' + f(cy + r) + ' c ' + f(cx - k) + ' ' + f(cy + r) + ' ' + f(cx - r) + ' ' + f(cy + k) + ' ' + f(cx - r) + ' ' + f(cy) + ' c ' + f(cx - r) + ' ' + f(cy - k) + ' ' + f(cx - k) + ' ' + f(cy - r) + ' ' + f(cx) + ' ' + f(cy - r) + ' c ' + f(cx + k) + ' ' + f(cy - r) + ' ' + f(cx + r) + ' ' + f(cy - k) + ' ' + f(cx + r) + ' ' + f(cy) + ' c h'; }
