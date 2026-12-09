// Tema -> deck PPTX baru (bukan salinan file referensi): rasio, urutan halaman, gaya judul,
// panel, warna, font, outline & bayangan diambil dari theme.format + token tema.
// Semua elemen dibuat sebagai shape/teks/chart asli PowerPoint supaya bisa diedit.
import PptxGenJS from 'pptxgenjs';
import JSZip from 'jszip';
import { normalizeTheme, PAGES } from './theme.js';

// Ukuran slide (inci) per rasio.
const SIZE = {
  '16:9': [13.333, 7.5],
  '4:3': [10, 7.5],
  '1:1': [10, 10],
  '4:5': [8, 10],
  '9:16': [7.5, 13.333],
  A4: [8.27, 11.69],
};

// Pola latar -> preset pattFill PowerPoint.
const PATTERN_PRESET = { dots: 'pct5', grid: 'smGrid', lines: 'ltHorz' };

// Posisi dekorasi, sama dengan PAGE_SLOTS di preview (persen slide, lebar dalam u).
const SLOTS = [
  { top: -5, right: -7, w: 40, rot: 0 },
  { bottom: 5, left: 3, w: 8, rot: 0 },
  { top: 5, left: 3, w: 8, rot: 0 },
  { bottom: -4, right: 14, w: 15, rot: -8 },
  { top: 42, right: 2, w: 8, rot: 10 },
  { bottom: 32, left: -3, w: 11, rot: 0 },
];

// Dekor berbentuk ikon kecil tidak dibesarkan 40u di slot pertama (akan menimpa judul).
const ICONS = ['plus', 'star4', 'sparkle', 'circle'];
const ICON_SLOT = { top: 4, right: 3, w: 10, rot: 0 };

const hx = (c) => String(c).replace('#', '').toUpperCase();

// Campur dua warna hex (a ke b sebanyak p).
function mix(a, b, p) {
  const pa = hx(a).match(/../g).map((x) => parseInt(x, 16));
  const pb = hx(b).match(/../g).map((x) => parseInt(x, 16));
  return pa.map((v, i) => Math.round(v + (pb[i] - v) * p).toString(16).padStart(2, '0')).join('').toUpperCase();
}

const xmlEsc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// opts.canva: grafik digambar pakai kotak + teks biasa, karena impor PowerPoint di Canva
// mengabaikan objek chart.
export async function buildPptx(theme, opts = {}) {
  const t = normalizeTheme(theme);
  const f = t.format;
  const c = t.colors;
  const [W, H] = SIZE[f.ratio] || SIZE['16:9'];
  const S = Math.min(W, H);
  const u = S / 100; // 1u = 1% sisi terpendek (sama dengan --u di preview)
  const px = S / 600; // token px tema (outline, radius, bayangan) relatif ke sisi 600px
  const pt = (inch) => Math.round(inch * 72 * 10) / 10;
  const fs = (n) => pt(n * u); // ukuran font dalam u -> pt
  const center = f.align === 'center';
  const port = W < H;
  const upper = (s) => (t.typography.titleCase === 'upper' ? s.toUpperCase() : s);
  const bold = t.typography.titleWeight >= 600;
  const charSpacing = t.typography.letterSpacing ? pt(t.typography.letterSpacing * 0.5 * u * 8) : undefined;

  const sh = t.shape;
  const lineW = sh.outline ? Math.max(0.5, pt(sh.outline * px)) : 0;
  const line = (w = lineW) => (w ? { color: hx(c.ink), width: w } : { type: 'none' });
  const radius = (k = 1) => Math.min(sh.radius * px * k, S / 4);
  const shadow = () => {
    if (!sh.shadowX && !sh.shadowY && !sh.shadowBlur) return undefined;
    const off = Math.hypot(sh.shadowX, sh.shadowY);
    const angle = Math.round(((Math.atan2(sh.shadowY, sh.shadowX) * 180) / Math.PI + 360) % 360);
    return { type: 'outer', color: hx(c.ink), opacity: 1, blur: pt(sh.shadowBlur * px), offset: pt(off * px), angle };
  };

  const pptx = new PptxGenJS();
  pptx.defineLayout({ name: 'CANVSLIDE', width: W, height: H });
  pptx.layout = 'CANVSLIDE';
  pptx.theme = { headFontFace: t.fonts.display, bodyFontFace: t.fonts.body };
  pptx.title = t.name;
  pptx.subject = t.tagline || 'Deck dari tema CanvSlide';
  pptx.company = 'CanvSlide';

  // ---------- helper gambar ----------
  const box = (s, x, y, w, h, o = {}) =>
    s.addShape(o.round === false || !sh.radius ? 'rect' : 'roundRect', {
      x, y, w, h,
      fill: o.fill === null ? { type: 'none' } : { color: hx(o.fill || c.surface) },
      line: o.noLine ? { type: 'none' } : line(),
      rectRadius: o.round === false ? undefined : radius(o.rk || 1),
      shadow: o.noShadow ? undefined : shadow(),
      rotate: o.rotate,
    });

  // Grafik batang dari bentuk biasa (untuk Canva): batang terakhir warna utama.
  function shapeBars(s, labels, values, p, showValue) {
    const max = Math.max(...values.map((v) => Math.abs(v)), 1);
    const lab = (fs(3.4) * 1.5) / 72;
    const val = showValue ? (fs(3.2) * 1.5) / 72 : 0;
    const gap = p.w / values.length;
    const bw = gap * 0.6;
    const base = p.y + p.h - lab;
    const room = p.h - lab - val;
    values.forEach((v, i) => {
      const bh = Math.max(0.02, (Math.abs(v) / max) * room);
      const x = p.x + gap * i + (gap - bw) / 2;
      s.addShape('rect', {
        x, y: base - bh, w: bw, h: bh,
        fill: { color: hx(i === values.length - 1 ? c.primary : c.secondary) },
        line: lineW ? { color: hx(c.ink), width: Math.max(0.5, lineW * 0.5) } : { type: 'none' },
      });
      if (showValue) text(s, String(v), x - gap * 0.2, base - bh - val, bw + gap * 0.4, val, { size: Math.max(8, fs(3.2)), align: 'center', valign: 'bottom', bold: true });
      text(s, labels[i], p.x + gap * i, base, gap, lab, { size: Math.max(8, fs(3.4)), align: 'center', color: c.muted });
    });
    s.addShape('line', { x: p.x, y: base, w: p.w, h: 0, line: { color: hx(c.ink), width: Math.max(0.75, lineW || 0.75) } });
  }

  // Jarak baris ditulis tetap dalam pt (bukan kelipatan): PowerPoint, WPS dan Canva memakai
  // tinggi baris bawaan font yang berbeda-beda, jarak pasti membuat tinggi teks sama di semuanya.
  const LH = 1.22;
  const spc = (size, lsm) => Math.round(size * LH * lsm * 10) / 10;
  const text = (s, str, x, y, w, h, o = {}) =>
    s.addText(str, {
      x, y, w, h,
      fontFace: o.display ? t.fonts.display : t.fonts.body,
      fontSize: o.size,
      bold: o.bold ?? false,
      color: hx(o.color || c.ink),
      align: o.align || (center ? 'center' : 'left'),
      valign: o.valign || 'top',
      margin: 0,
      fit: 'shrink',
      charSpacing: o.charSpacing,
      rotate: o.rotate,
      lineSpacing: spc(o.size, o.lsm || 1.1),
      paraSpaceAfter: o.psa,
    });

  // Ukuran teks harus sudah benar saat file dibuka: 'shrink' (normAutofit) baru dihitung ulang
  // PowerPoint/WPS/Canva setelah teks diedit, dan kalau font tema tidak terpasang dipakai font
  // pengganti yang biasanya lebih lebar. Jadi lebar huruf diperkirakan agak longgar.
  const charW = (str, size, o = {}) => {
    const s = String(str).replace(/\s/g, '');
    const caps = s.replace(/[^A-Z0-9]/g, '').length / Math.max(1, s.length);
    return (size * (0.56 + 0.16 * caps) * (o.bold ? 1.06 : 1) + (o.cs || 0)) / 72;
  };
  // Perkiraan lebar teks satu baris (inci) untuk pil/tag yang menyesuaikan isi.
  const textW = (str, size, o) => String(str).length * charW(str, size, o);
  // Jumlah baris setelah dibungkus per kata (kata yang terlalu panjang dipotong).
  function wrapLines(str, size, w, o) {
    const max = Math.max(1, Math.floor(w / charW(str, size, o)));
    let lines = 1;
    let cur = 0;
    for (const word of String(str).split(/\s+/).filter(Boolean)) {
      if (cur && cur + 1 + word.length <= max) { cur += 1 + word.length; continue; }
      if (cur) lines++;
      cur = word.length;
      while (cur > max) { lines++; cur -= max; }
    }
    return lines;
  }
  // Kecilkan font sampai teks muat maxLines baris (paling kecil min pt).
  function fitSize(str, size, w, maxLines, min, o) {
    let sz = size;
    while (sz > min && wrapLines(str, sz, w, o) > maxLines) sz = Math.max(min, sz * 0.93);
    return Math.round(sz * 10) / 10;
  }
  const LSM = 1.1; // kelipatan jarak baris bawaan text()
  const lineH = (size, lsm = LSM) => spc(size, lsm) / 72;

  // Teks di kotak tetap: font dikecilkan sampai semua baris muat tinggi kotak.
  function boxText(s, str, x, y, w, h, size, o = {}) {
    const lsm = o.lsm || LSM;
    let sz = size;
    while (sz > size * 0.5 && wrapLines(str, sz, w, o) * lineH(sz, lsm) > h) sz *= 0.93;
    text(s, str, x, y, w, h, { ...o, size: Math.round(sz * 10) / 10 });
  }

  // Paragraf biasa, maksimal maxLines baris. measurePara hanya menghitung.
  function measurePara(str, w, size, maxLines = 4) {
    const sz = fitSize(str, size, w, maxLines, size * 0.7, {});
    return { size: sz, h: lineH(sz) * wrapLines(str, sz, w, {}) };
  }
  function para(s, str, x, y, w, size, o = {}, maxLines = 4) {
    const m = measurePara(str, w, size, maxLines);
    text(s, str, x, y, w, m.h, { ...o, size: m.size });
    return m.h;
  }

  // Tag miring (stiker), selalu satu baris.
  function measureTag(str, maxW) {
    const label = str.toUpperCase();
    const o = { bold };
    const size = fitSize(label, fs(4.4), maxW * 0.92 - (fs(4.4) * 1.6) / 72, 1, fs(2.6), o);
    const w = Math.min(maxW, textW(label, size, o) + (size * 1.6) / 72);
    return { label, size, w, h: (size * 1.1 + size * 0.7) / 72 };
  }
  function tag(s, str, x, y, maxW) {
    const { label, size, w, h } = measureTag(str, maxW);
    const xx = center ? x + (maxW - w) / 2 : x;
    s.addText(label, {
      shape: sh.radius ? 'roundRect' : 'rect',
      x: xx, y, w, h,
      rectRadius: radius(0.5),
      fill: { color: hx(c.primary) },
      line: line(),
      shadow: shadow(),
      rotate: t.motion.tagTilt,
      fontFace: t.fonts.display, fontSize: size, bold, color: hx(c.surface),
      align: 'center', valign: 'middle', margin: 0, fit: 'shrink',
    });
    return h;
  }

  // Judul halaman sesuai titleStyle. Mengembalikan y bawah judul.
  // measureTitle menghitung ukuran (dikecilkan sampai maxLines baris) dan tinggi tanpa menggambar.
  function measureTitle(str, w, k = 8, maxLines = 2) {
    const label = upper(str);
    const o = { bold, cs: charSpacing || 0 };
    const inner = (sz) => (f.titleStyle === 'pill' ? w - (sz * 1.2) / 72 : w);
    let size = fs(k);
    while (size > fs(k * 0.55) && wrapLines(label, size, inner(size), o) > maxLines) size *= 0.93;
    size = Math.round(size * 10) / 10;
    const lines = wrapLines(label, size, inner(size), o);
    const lh = lineH(size, 1);
    const h = f.titleStyle === 'pill' ? lh * lines + (size * 0.36) / 72
      : f.titleStyle === 'band' ? lh * lines + 6 * u
      : f.titleStyle === 'underline' ? lh * lines + (size * 0.2) / 72
      : lh * lines;
    return { label, size, lines, lh, h, o };
  }

  function title(s, str, x, y, w, k = 8, maxLines = 2) {
    const { label, size, lines, lh, o } = measureTitle(str, w, k, maxLines);
    if (f.titleStyle === 'pill') {
      const padX = (size * 0.6) / 72;
      const tw = Math.min(w, (lines > 1 ? w : textW(label, size, o)) + padX * 2);
      const th = lh * lines + (size * 0.36) / 72;
      const xx = center ? x + (w - tw) / 2 : x;
      s.addText(label, {
        shape: sh.radius ? 'roundRect' : 'rect',
        x: xx, y, w: tw, h: th,
        rectRadius: k > 8 ? radius(1.2) : th / 2,
        fill: { color: hx(c.primary) },
        line: line(),
        shadow: shadow(),
        rotate: t.motion.tagTilt * 0.4,
        fontFace: t.fonts.display, fontSize: size, bold, color: hx(c.surface), charSpacing, lineSpacing: spc(size, 1),
        align: 'center', valign: 'middle', margin: [0, padX * 72, 0, padX * 72], fit: 'shrink',
      });
      return y + th;
    }
    if (f.titleStyle === 'band') {
      const th = lh * lines + 6 * u;
      const yy = y <= 8 * u + 0.001 ? 0 : y;
      s.addShape('rect', { x: 0, y: yy, w: W, h: th, fill: { color: hx(c.primary) }, line: { type: 'none' } });
      if (lineW) {
        s.addShape('line', { x: 0, y: yy, w: W, h: 0, line: { color: hx(c.ink), width: lineW } });
        s.addShape('line', { x: 0, y: yy + th, w: W, h: 0, line: { color: hx(c.ink), width: lineW } });
      }
      text(s, label, x, yy + 3 * u, w, lh * lines, { display: true, size, bold, color: c.surface, charSpacing, valign: 'middle', lsm: 1 });
      return yy + th;
    }
    const th = lh * lines;
    text(s, label, x, y, w, th, { display: true, size, bold, charSpacing, valign: 'middle', lsm: 1 });
    if (f.titleStyle === 'underline') {
      const uw = Math.min(w, lines > 1 ? w : textW(label, size, o));
      const ux = center ? x + (w - uw) / 2 : x;
      s.addShape('rect', { x: ux, y: y + th, w: uw, h: (size * 0.13) / 72, fill: { color: hx(c.primary) }, line: { type: 'none' } });
      return y + th + (size * 0.2) / 72;
    }
    return y + th;
  }

  // Panel konten: kartu (outline + bayangan) atau datar.
  function panel(s, x, y, w, h) {
    if (f.panel === 'card') box(s, x, y, w, h);
    const p = f.panel === 'card' ? 5 * u : 0;
    return { x: x + p, y: y + p, w: w - 2 * p, h: h - 2 * p };
  }

  // Path SVG sederhana (M/L/C/Q/Z, koordinat viewBox) -> shape custGeom yang bisa diedit.
  function path(s, o, vb, cmds, style) {
    const sx = o.w / vb[0];
    const sy = o.h / vb[1];
    const P = (x, y) => ({ x: x * sx, y: y * sy });
    const points = cmds.map(([k, ...n]) => {
      if (k === 'M') return { ...P(n[0], n[1]), moveTo: true };
      if (k === 'L') return P(n[0], n[1]);
      if (k === 'C') return { ...P(n[4], n[5]), curve: { type: 'cubic', x1: n[0] * sx, y1: n[1] * sy, x2: n[2] * sx, y2: n[3] * sy } };
      if (k === 'Q') return { ...P(n[2], n[3]), curve: { type: 'quadratic', x1: n[0] * sx, y1: n[1] * sy } };
      return { close: true };
    });
    const sw = style.sw ? Math.max(0.75, pt(style.sw * sx)) : 0;
    s.addShape('custGeom', {
      x: o.x, y: o.y, w: o.w, h: o.h, rotate: o.rotate, points,
      fill: style.fill ? { color: hx(style.fill), transparency: style.tr || 0 } : { type: 'none' },
      line: sw ? { color: hx(style.stroke), width: sw, transparency: style.tr || 0 } : { type: 'none' },
    });
  }

  // Path yang hanya garis lurus (plus, sparkle) digambar sebagai shape garis biasa: custGeom dengan
  // beberapa sub-path dibaca salah oleh impor Canva (jadi garis tipis memanjang).
  function segments(s, o, vb, cmds, style) {
    const sx = o.w / vb[0];
    const sy = o.h / vb[1];
    const width = Math.max(0.75, pt(style.sw * sx));
    const cx = o.x + o.w / 2;
    const cy = o.y + o.h / 2;
    const rad = ((o.rotate || 0) * Math.PI) / 180;
    const R = (x, y) => {
      const dx = o.x + x * sx - cx;
      const dy = o.y + y * sy - cy;
      return [cx + dx * Math.cos(rad) - dy * Math.sin(rad), cy + dx * Math.sin(rad) + dy * Math.cos(rad)];
    };
    let a;
    cmds.forEach(([k, x, y]) => {
      const b = R(x, y);
      if (k === 'L' && a) {
        s.addShape('line', {
          x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(b[0] - a[0]), h: Math.abs(b[1] - a[1]),
          flipH: (b[0] - a[0]) * (b[1] - a[1]) < 0,
          line: { color: hx(style.stroke), width, transparency: style.tr || 0 },
        });
      }
      a = b;
    });
  }

  // Bentuk dekorasi, sama persis dengan DECOR_SVG di preview. [viewBox, path(s)]
  const DECOR_PATHS = {
    swoosh: [[100, 60], [
      [[['M', 6, 50], ['C', 30, 10, 60, 4, 94, 14]], { stroke: c.primary, sw: 9 }],
      [[['M', 22, 56], ['C', 44, 30, 66, 24, 90, 30]], { stroke: c.primary, sw: 5, tr: 40 }],
    ]],
    plus: [[40, 40], [[[['M', 20, 5], ['L', 20, 35], ['M', 5, 20], ['L', 35, 20]], { stroke: c.ink, sw: 7 }]]],
    star4: [[40, 40], [[[['M', 20, 2], ['C', 22, 15, 25, 18, 38, 20], ['C', 25, 22, 22, 25, 20, 38], ['C', 18, 25, 15, 22, 2, 20], ['C', 15, 18, 18, 15, 20, 2], ['Z']], { fill: c.secondary, stroke: c.ink, sw: 2.5 }]]],
    squiggle: [[80, 30], [[[['M', 4, 15], ['Q', 14, 2, 24, 15], ['Q', 34, 28, 44, 15], ['Q', 54, 2, 64, 15], ['Q', 74, 28, 78, 12]], { stroke: c.accent, sw: 6 }]]],
    sparkle: [[40, 40], [[[['M', 20, 4], ['L', 20, 14], ['M', 20, 26], ['L', 20, 36], ['M', 4, 20], ['L', 14, 20], ['M', 26, 20], ['L', 36, 20], ['M', 9, 9], ['L', 15, 15], ['M', 25, 25], ['L', 31, 31], ['M', 31, 9], ['L', 25, 15], ['M', 15, 25], ['L', 9, 31]], { stroke: c.primary, sw: 4 }]]],
    blob: [[60, 60], [[[['M', 30, 4], ['C', 46, 4, 58, 16, 55, 32], ['C', 52, 48, 40, 57, 26, 55], ['C', 10, 53, 3, 40, 6, 26], ['C', 9, 12, 16, 4, 30, 4], ['Z']], { fill: c.secondary, tr: 15 }]]],
    arrow: [[70, 50], [
      [[['M', 6, 40], ['C', 20, 12, 40, 8, 60, 16]], { stroke: c.ink, sw: 5 }],
      [[['M', 48, 8], ['L', 62, 16], ['L', 52, 28]], { stroke: c.ink, sw: 5 }],
    ]],
  };

  // Posisi & ukuran dekor ke-i (null kalau tidak ada / tidak dikenal).
  function decorBox(i) {
    const d = t.decor[i];
    const sl = i === 0 && ICONS.includes(d) ? ICON_SLOT : SLOTS[i];
    const vb = d === 'circle' ? [40, 40] : DECOR_PATHS[d]?.[0];
    if (!sl || !vb) return null;
    const w = sl.w * u;
    const h = (w * vb[1]) / vb[0];
    const x = sl.left !== undefined ? (sl.left / 100) * W : W - (sl.right / 100) * W - w;
    const y = sl.top !== undefined ? (sl.top / 100) * H : H - (sl.bottom / 100) * H - h;
    return { d, vb, x, y, w, h, rotate: sl.rot || undefined };
  }

  function decor(s, full) {
    t.decor.slice(0, full ? 6 : 2).forEach((_, i) => {
      const b = decorBox(i);
      if (!b) return;
      const { d, vb, x, y, w } = b;
      const o = { x, y, w, h: b.h, rotate: b.rotate };
      if (d === 'circle') {
        const k = w / 40;
        s.addShape('ellipse', { x: x + 7 * k, y: y + 7 * k, w: 26 * k, h: 26 * k, fill: { type: 'none' }, line: { color: hx(c.accent), width: pt(6 * k) } });
        return;
      }
      DECOR_PATHS[d][1].forEach(([cmds, style]) => (cmds.every(([k]) => k === 'M' || k === 'L') ? segments(s, o, vb, cmds, style) : path(s, o, vb, cmds, style)));
    });
  }

  // Daftar poin dengan bulatan warna primary ala preview.
  // Ukuran dikecilkan (k) sampai semua poin muat tinggi panel h.
  function bullets(s, items, x, y, w, k = 1, h = Infinity) {
    const dot = 2.8 * u;
    const tw = w - dot - 2.6 * u;
    const o = { bold: true };
    const total = (kk) => items.reduce((a, it) => a + lineH(fs(4.6 * kk), 1.15) * wrapLines(it, fs(4.6 * kk), tw, o) + 3.5 * kk * u, 0);
    while (k > 0.5 && total(k) > h) k *= 0.93;
    const size = Math.round(fs(4.6 * k) * 10) / 10;
    const lh = lineH(size, 1.15);
    let yy = y;
    items.forEach((it) => {
      const lines = wrapLines(it, size, tw, o);
      s.addShape('ellipse', { x, y: yy + (lh - dot) / 2, w: dot, h: dot, fill: { color: hx(c.primary) }, line: line(Math.max(0.5, lineW * 0.5)) });
      text(s, it, x + dot + 2.6 * u, yy, tw, lh * lines, { size, bold: true, align: 'left', lsm: 1.15 });
      yy += lh * lines + 3.5 * k * u;
    });
  }

  // Ilustrasi foto placeholder (langit, matahari, gunung).
  function picture(s, x, y, w, h) {
    box(s, x, y, w, h, { fill: c.secondary });
    s.addShape('ellipse', { x: x + w * 0.68, y: y + h * 0.15, w: h * 0.25, h: h * 0.25, fill: { color: hx(c.surface) }, line: { type: 'none' } });
    s.addShape('triangle', { x: x + w * 0.05, y: y + h * 0.42, w: w * 0.55, h: h * 0.55, fill: { color: hx(c.primary) }, line: { type: 'none' } });
    s.addShape('triangle', { x: x + w * 0.45, y: y + h * 0.55, w: w * 0.5, h: h * 0.42, fill: { color: hx(c.primary) }, line: { type: 'none' } });
  }

  const sample = (i, fb) => t.voice.samples[i] || fb;
  const or = (v, fb) => (v && String(v).trim() ? v : fb);
  const PAD = 8 * u;
  const CW = W - 2 * PAD;
  // Judul halaman isi tidak masuk ke area ikon dekor pojok kanan atas.
  const TW = ICONS.includes(t.decor[0]) ? CW - 10 * u : CW;

  // Halaman tengah (sampul, bab, penutup): blok disusun atas ke bawah lalu ditaruh di tengah vertikal
  // seperti preview. build(k) mengembalikan [{ h, draw(y) }]; k diturunkan sampai semua muat di slide.
  // Area isi tidak menimpa dekor kiri atas (slot 2) dan kiri bawah (slot 1) maupun nomor halaman.
  function centerStack(build) {
    const tl = decorBox(2);
    const bl = decorBox(1);
    const top = Math.max(PAD, tl ? tl.y + tl.h + 2 * u : 0);
    const bottom = Math.min(H - PAD - 2 * u, bl ? bl.y - 2 * u : H);
    const avail = bottom - top;
    const gap = 4 * u;
    const sum = (b) => b.reduce((a, x) => a + x.h, 0) + gap * (b.length - 1);
    let k = 1;
    let blocks = build(k);
    while (sum(blocks) > avail && k > 0.45) blocks = build((k *= 0.92));
    let y = top + Math.max(0, (avail - sum(blocks)) / 2);
    blocks.forEach((b) => { b.draw(y); y += b.h + gap; });
  }

  // ---------- tata letak per jenis halaman ----------
  const LAYOUT = {
    cover(s, n, sl) {
      const kicker = or(sl.kicker, t.mood[0] || 'presentasi').toUpperCase();
      const kcs = pt(0.14 * 3.6 * u);
      const ks = fitSize(kicker, fs(3.6), CW, 1, fs(2.4), { bold: true, cs: kcs });
      const head = or(sl.title, t.name);
      const lead = or(sl.text, t.tagline || 'Subjudul singkat yang menjelaskan isi.');
      const tg = !sl.title || sl.tag ? or(sl.tag, sample(1, 'BARU!')) : null;
      const maxL = port ? 4 : 3;
      centerStack((k) => {
        const ls = fs(5 * Math.max(k, 0.75));
        const b = [
          { h: (ks * 1.4) / 72, draw: (y) => text(s, kicker, PAD, y, CW, (ks * 1.4) / 72, { size: ks, bold: true, color: c.primary, charSpacing: kcs }) },
          { h: measureTitle(head, CW, 13 * k, maxL).h, draw: (y) => title(s, head, PAD, y, CW, 13 * k, maxL) },
          { h: measurePara(lead, CW, ls, 3).h, draw: (y) => para(s, lead, PAD, y, CW, ls, {}, 3) },
        ];
        if (tg) b.push({ h: measureTag(tg, CW).h + u, draw: (y) => tag(s, tg, PAD, y + u / 2, CW) });
        return b;
      });
    },
    section(s, n, sl) {
      const head = or(sl.title, sample(0, 'Bagian berikutnya'));
      const lead = !sl.title || sl.text ? or(sl.text, 'Pengantar singkat untuk bab ini.') : null;
      centerStack((k) => {
        const big = fs(24 * k);
        const ls = fs(5 * Math.max(k, 0.75));
        const b = [
          { h: big / 72, draw: (y) => text(s, String(n).padStart(2, '0'), PAD, y, CW, big / 72, { display: true, size: big, bold, color: c.primary, lsm: 0.9 }) },
          { h: measureTitle(head, CW, 11 * k, 3).h, draw: (y) => title(s, head, PAD, y, CW, 11 * k, 3) },
        ];
        if (lead) b.push({ h: measurePara(lead, CW, ls, 3).h, draw: (y) => para(s, lead, PAD, y, CW, ls, {}, 3) });
        return b;
      });
    },
    bullets(s, n, sl) {
      const y = title(s, or(sl.title, sample(0, 'Poin penting')), PAD, PAD, TW) + 4 * u;
      const p = panel(s, PAD, y, CW, H - PAD - y);
      const items = sl.items?.length ? sl.items : sl.title ? [] : ['Poin pertama yang paling penting', 'Poin kedua, singkat dan jelas', 'Poin ketiga sebagai penutup'];
      if (items.length) bullets(s, items, p.x, p.y, p.w, items.length > 4 ? 0.83 : 1, p.h);
      else boxText(s, sl.text || '', p.x, p.y, p.w, p.h, fs(4.6));
    },
    'two-column'(s, n, sl) {
      const y = title(s, or(sl.title, 'Sebelum vs sesudah'), PAD, PAD, TW) + 4 * u;
      const cols = sl.cols || [];
      const h = H - PAD - y;
      const gap = 5 * u;
      const cells = port
        ? [[PAD, y, CW, (h - gap) / 2], [PAD, y + (h + gap) / 2, CW, (h - gap) / 2]]
        : [[PAD, y, (CW - gap) / 2, h], [PAD + (CW + gap) / 2, y, (CW - gap) / 2, h]];
      [[or(cols[0]?.title, 'Sebelum'), or(cols[0]?.text, 'Masalah yang sering dialami pelanggan.')], [or(cols[1]?.title, 'Sesudah'), or(cols[1]?.text, 'Hasil setelah pakai solusi kamu.')]].forEach(([sub, body], i) => {
        const p = panel(s, ...cells[i]);
        if (f.panel === 'flat' && i === 1) {
          const [cx, cy, cw, ch] = cells[i];
          s.addShape('line', port ? { x: cx, y: cy - gap / 2, w: cw, h: 0, line: { color: hx(c.primary), width: Math.max(1.5, lineW * 0.6) } } : { x: cx - gap / 2, y: cy, w: 0, h: ch, line: { color: hx(c.primary), width: Math.max(1.5, lineW * 0.6) } });
        }
        const ss = fitSize(sub, fs(5.4), p.w, 2, fs(3.4), { bold });
        const sh2 = lineH(ss) * wrapLines(sub, ss, p.w, { bold });
        text(s, sub, p.x, p.y, p.w, sh2, { display: true, size: ss, bold, color: c.primary });
        boxText(s, body, p.x, p.y + sh2 + 2 * u, p.w, Math.max(0.3, p.h - sh2 - 2 * u), fs(4.2), { color: c.muted });
      });
    },
    'image-text'(s, n, sl) {
      const y = title(s, or(sl.title, sample(0, 'Produk unggulan')), PAD, PAD, TW) + 4 * u;
      const h = H - PAD - y;
      const gap = 5 * u;
      const desc = or(sl.text, t.description ? t.description.split(/(?<=\.)\s/)[0] : 'Ceritakan foto atau produk di sini.');
      if (port) {
        picture(s, PAD, y, CW, (h - gap) * 0.55);
        const p = panel(s, PAD, y + (h - gap) * 0.55 + gap, CW, (h - gap) * 0.45);
        boxText(s, desc, p.x, p.y, p.w, p.h, fs(4.2), { color: c.muted });
      } else {
        picture(s, PAD, y, (CW - gap) / 2, h);
        const p = panel(s, PAD + (CW + gap) / 2, y, (CW - gap) / 2, h);
        boxText(s, desc, p.x, p.y, p.w, p.h, fs(4.2), { color: c.muted });
      }
    },
    stat(s, n, sl) {
      const y = title(s, or(sl.title, 'Hasil bulan ini'), PAD, PAD, TW) + 4 * u;
      const p = panel(s, PAD, y, CW, H - PAD - y);
      const value = String(or(sl.value, '87%'));
      const label = or(sl.label, 'pelanggan balik belanja lagi');
      const tg = !sl.value || sl.tag ? or(sl.tag, 'NAIK TERUS!') : null;
      const ls = fitSize(label, fs(4.2), p.w, 2, fs(3), {});
      const lh2 = lineH(ls) * wrapLines(label, ls, p.w, {});
      const tm = tg ? measureTag(tg, p.w) : null;
      const rest = 2.5 * u + lh2 + (tm ? 3 * u + tm.h : 0);
      // Angka besar: muat satu baris dan sisa tinggi panel.
      const big = Math.min(fitSize(value, fs(22), p.w, 1, fs(8), { bold }), Math.max(fs(8), (p.h - rest) * 72));
      const bh = big / 72;
      let yy = p.y + Math.max(0, (p.h - bh - rest) / 2);
      text(s, value, p.x, yy, p.w, bh, { display: true, size: big, bold, color: c.primary, lsm: 0.9 });
      yy += bh + 2.5 * u;
      text(s, label, p.x, yy, p.w, lh2, { size: ls, color: c.muted });
      yy += lh2 + 3 * u;
      if (tg) tag(s, tg, p.x, yy, p.w);
    },
    chart(s, n, sl) {
      const y = title(s, or(sl.title, 'Penjualan per bulan'), PAD, PAD, TW) + 4 * u;
      const p = panel(s, PAD, y, CW, H - PAD - y);
      const has = sl.values?.length > 0;
      const values = has ? sl.values : [38, 58, 46, 82, 100];
      const labels = has ? values.map((_, i) => sl.labels?.[i] || String(i + 1)) : ['Jan', 'Feb', 'Mar', 'Apr', 'Mei'];
      if (opts.canva) return shapeBars(s, labels, values, p, has);
      s.addChart('bar', [{ name: or(sl.title, 'Data'), labels, values }], {
        x: p.x, y: p.y, w: p.w, h: p.h,
        barDir: 'col',
        barGapWidthPct: 40,
        chartColors: values.map((_, i) => hx(i === values.length - 1 ? c.primary : c.secondary)),
        valAxisHidden: true,
        valGridLine: { style: 'none' },
        catAxisLabelColor: hx(c.muted),
        catAxisLabelFontFace: t.fonts.body,
        catAxisLabelFontSize: Math.max(8, fs(3.4)),
        catAxisLineShow: true,
        catAxisLineColor: hx(c.ink),
        showValue: has,
        dataLabelColor: hx(c.ink),
        dataLabelFontSize: Math.max(8, fs(3.2)),
        showLegend: false,
        dataBorder: lineW ? { pt: Math.max(0.5, lineW * 0.5), color: hx(c.ink) } : undefined,
      });
    },
    quote(s, n, sl) {
      const p = panel(s, PAD, PAD, CW, H - 2 * PAD);
      const q = fs(26);
      let yy = p.y + p.h * 0.12;
      text(s, '“', p.x, yy, p.w, (q * 0.6) / 72, { display: true, size: q, color: c.primary, lsm: 0.7 });
      yy += (q * 0.6) / 72 + 3 * u;
      const qt = or(sl.text, sample(2, 'Pelayanannya cepat, hasilnya bikin puas.'));
      const byH = (fs(3.8) * 1.4) / 72;
      // Kutipan maksimal 3 baris; kalau ruang sempit font dikecilkan lagi.
      let qs = fitSize(qt, fs(7), p.w, 3, fs(3.6), {});
      const room = p.y + p.h - byH - 3 * u - yy;
      while (qs > fs(3) && lineH(qs, 1.2) * wrapLines(qt, qs, p.w, {}) > room) qs = Math.round(qs * 0.93 * 10) / 10;
      const qh = lineH(qs, 1.2) * wrapLines(qt, qs, p.w, {});
      text(s, qt, p.x, yy, p.w, qh, { display: true, size: qs, lsm: 1.2 });
      yy += qh + 3 * u;
      text(s, `— ${or(sl.by, 'Nama Pelanggan')}`, p.x, yy, p.w, byH, { size: fs(3.8), bold: true, color: c.muted });
    },
    closing(s, n, sl) {
      const head = or(sl.title, 'Terima kasih!');
      const lead = !sl.title || sl.text ? or(sl.text, 'Simpan dan bagikan ke teman kamu.') : null;
      const labels = sl.buttons?.length ? sl.buttons : sl.title ? [] : ['Hubungi kami', '@akunkamu'];
      const maxBW = CW / 2 - 2 * u;
      const size = Math.min(fs(4.4), ...labels.map((l) => fitSize(l, fs(4.4), maxBW - (fs(4.4) * 2.2) / 72, 1, fs(2.6), { bold: true })));
      const bh = (size * 2.3) / 72;
      const ws = labels.map((l) => Math.min(maxBW, textW(l, size, { bold: true }) + (size * 2.2) / 72));
      const gap = 3 * u;
      const maxL = port ? 4 : 3;
      let y = 0;
      centerStack((k) => {
        const ls = fs(5 * Math.max(k, 0.75));
        const b = [{ h: measureTitle(head, CW, 13 * k, maxL).h, draw: (yy) => title(s, head, PAD, yy, CW, 13 * k, maxL) }];
        if (lead) b.push({ h: measurePara(lead, CW, ls, 3).h, draw: (yy) => para(s, lead, PAD, yy, CW, ls, {}, 3) });
        if (labels.length) b.push({ h: bh + u, draw: (yy) => { y = yy + u; } });
        return b;
      });
      let x = center ? PAD + (CW - ws.reduce((a, b) => a + b, 0) - gap * (ws.length - 1)) / 2 : PAD;
      labels.forEach((l, i) => {
        s.addText(l, {
          shape: sh.radius ? 'roundRect' : 'rect',
          x, y, w: ws[i], h: bh,
          rectRadius: radius(0.6),
          fill: { color: hx(i ? c.surface : c.primary) },
          line: line(),
          shadow: shadow(),
          fontFace: t.fonts.display, fontSize: size, bold: true, color: hx(i ? c.ink : c.surface),
          align: 'center', valign: 'middle', margin: 0, fit: 'shrink',
        });
        x += ws[i] + gap;
      });
    },
  };

  const slides = t.slides;
  slides.forEach((sl, i) => {
    const type = sl.type;
    const s = pptx.addSlide();
    s.background = { color: hx(c.bg) };
    decor(s, ['cover', 'section', 'closing'].includes(type));
    (LAYOUT[type] || LAYOUT.bullets)(s, i + 1, sl);
    if (slides.length > 1) {
      const nsize = fs(3);
      s.addText(`${i + 1}/${slides.length}`, {
        x: W - 4 * u - 1.2, y: H - 3 * u - (nsize * 1.3) / 72, w: 1.2, h: (nsize * 1.3) / 72,
        fontFace: t.fonts.body, fontSize: nsize, bold: true, color: hx(c.muted), align: 'right', margin: 0,
      });
    }
    const note = [sl.title, sl.text, ...(sl.items || []), ...(sl.cols || []).map((x) => `${x.title}: ${x.text}`)].filter(Boolean).join('\n');
    s.addNotes(`${PAGES[type] || type} · tema ${t.name}${note ? `\n${note}` : ''}`);
  });

  const buf = await pptx.write({ outputType: 'nodebuffer' });
  return patchTheme(buf, t);
}

// Ganti skema warna & font tema Office supaya warna tema ikut di menu PowerPoint,
// lalu pasang pola latar (dots/grid/lines) sebagai pattFill di tiap slide.
async function patchTheme(buf, t) {
  const c = t.colors;
  const zip = await JSZip.loadAsync(buf);
  const themePath = Object.keys(zip.files).find((p) => /^ppt\/theme\/theme\d+\.xml$/.test(p));
  if (themePath) {
    let x = await zip.file(themePath).async('string');
    const slot = (name, color) => `<a:${name}><a:srgbClr val="${hx(color)}"/></a:${name}>`;
    const scheme = `<a:clrScheme name="${xmlEsc(t.name)}">${[
      slot('dk1', c.ink), slot('lt1', c.surface), slot('dk2', c.ink), slot('lt2', c.bg),
      slot('accent1', c.primary), slot('accent2', c.secondary), slot('accent3', c.accent), slot('accent4', c.muted),
      slot('accent5', mix(c.primary, c.ink, 0.35)), slot('accent6', mix(c.accent, c.ink, 0.35)),
      slot('hlink', c.primary), slot('folHlink', mix(c.primary, c.ink, 0.35)),
    ].join('')}</a:clrScheme>`;
    x = x.replace(/<a:clrScheme[\s\S]*?<\/a:clrScheme>/, scheme);
    zip.file(themePath, x);
  }

  const preset = PATTERN_PRESET[t.background.pattern];
  if (preset) {
    const fg = mix(c.bg, c.ink, Math.min(0.6, t.background.patternOpacity * 1.6));
    const fill = `<p:bg><p:bgPr><a:pattFill prst="${preset}"><a:fgClr><a:srgbClr val="${fg}"/></a:fgClr><a:bgClr><a:srgbClr val="${hx(c.bg)}"/></a:bgClr></a:pattFill><a:effectLst/></p:bgPr></p:bg>`;
    for (const p of Object.keys(zip.files).filter((p) => /^ppt\/slides\/slide\d+\.xml$/.test(p))) {
      const x = await zip.file(p).async('string');
      zip.file(p, x.replace(/<p:bg>[\s\S]*?<\/p:bg>/, fill));
    }
  }
  for (const p of Object.keys(zip.files).filter((p) => /^ppt\/slides\/slide\d+\.xml$/.test(p))) {
    const x = await zip.file(p).async('string');
    zip.file(p, x.replace(/<a:ln w="/g, '<a:ln cap="rnd" w="'));
  }
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
