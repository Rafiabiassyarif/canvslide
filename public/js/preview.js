// Render preview tema. Modul murni (tanpa DOM) — dipakai di browser dan di server (preview.html dalam zip).

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function rgba(hex, a) {
  const n = parseInt(String(hex).slice(1), 16) || 0;
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

export function fontsUrl(t) {
  const fams = [...new Set([t.fonts.display, t.fonts.body])]
    .map((f) => 'family=' + encodeURIComponent(f).replace(/%20/g, '+') + ':wght@400;600;700;800')
    .join('&');
  return `https://fonts.googleapis.com/css2?${fams}&display=swap`;
}

export function shadow(t, scale = 1) {
  const s = t.shape;
  if (!s.shadowX && !s.shadowY && !s.shadowBlur) return 'none';
  return `${s.shadowX * scale}px ${s.shadowY * scale}px ${s.shadowBlur * scale}px ${t.shape.shadowBlur ? rgba(t.colors.ink, 0.35) : t.colors.ink}`;
}

function patternCss(t) {
  const c = rgba(t.colors.ink, t.background.patternOpacity);
  switch (t.background.pattern) {
    case 'dots':
      return { img: `radial-gradient(${c} 1.4px, transparent 1.6px)`, size: '16px 16px' };
    case 'grid':
      return { img: `linear-gradient(${c} 1px, transparent 1px), linear-gradient(90deg, ${c} 1px, transparent 1px)`, size: '22px 22px' };
    case 'lines':
      return { img: `linear-gradient(${c} 1px, transparent 1px)`, size: '100% 20px' };
    default:
      return { img: 'none', size: 'auto' };
  }
}

// Variabel CSS --t-* untuk satu tema.
export function themeVars(t) {
  const c = t.colors;
  const p = patternCss(t);
  return {
    '--t-primary': c.primary,
    '--t-secondary': c.secondary,
    '--t-accent': c.accent,
    '--t-ink': c.ink,
    '--t-bg': c.bg,
    '--t-surface': c.surface,
    '--t-muted': c.muted,
    '--t-display': `'${t.fonts.display}', system-ui, sans-serif`,
    '--t-body': `'${t.fonts.body}', system-ui, sans-serif`,
    '--t-title-weight': t.typography.titleWeight,
    '--t-title-case': t.typography.titleCase === 'upper' ? 'uppercase' : 'none',
    '--t-tracking': `${t.typography.letterSpacing}em`,
    '--t-radius': `${t.shape.radius}px`,
    '--t-outline': `${t.shape.outline}px`,
    '--t-shadow': shadow(t, 0.75),
    '--t-tilt': `${t.motion.tagTilt}deg`,
    '--t-pattern': p.img,
    '--t-pattern-size': p.size,
  };
}

export const varsToStyle = (vars) =>
  Object.entries(vars)
    .map(([k, v]) => `${k}: ${String(v).replace(/"/g, "'")}`)
    .join('; ');

const DECOR_SVG = {
  swoosh: (c) =>
    `<svg viewBox="0 0 100 60"><path d="M6 50 C 30 10, 60 4, 94 14" fill="none" stroke="${c.primary}" stroke-width="9" stroke-linecap="round"/><path d="M22 56 C 44 30, 66 24, 90 30" fill="none" stroke="${c.primary}" stroke-width="5" stroke-linecap="round" opacity=".6"/></svg>`,
  plus: (c) =>
    `<svg viewBox="0 0 40 40"><path d="M20 5v30M5 20h30" stroke="${c.ink}" stroke-width="7" stroke-linecap="round"/></svg>`,
  star4: (c) =>
    `<svg viewBox="0 0 40 40"><path d="M20 2 C 22 15, 25 18, 38 20 C 25 22, 22 25, 20 38 C 18 25, 15 22, 2 20 C 15 18, 18 15, 20 2Z" fill="${c.secondary}" stroke="${c.ink}" stroke-width="2.5" stroke-linejoin="round"/></svg>`,
  circle: (c) => `<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="13" fill="none" stroke="${c.accent}" stroke-width="6"/></svg>`,
  squiggle: (c) =>
    `<svg viewBox="0 0 80 30"><path d="M4 15 Q 14 2, 24 15 T 44 15 T 64 15 T 78 12" fill="none" stroke="${c.accent}" stroke-width="6" stroke-linecap="round"/></svg>`,
  sparkle: (c) =>
    `<svg viewBox="0 0 40 40"><path d="M20 4v10M20 26v10M4 20h10M26 20h10M9 9l6 6M25 25l6 6M31 9l-6 6M15 25l-6 6" stroke="${c.primary}" stroke-width="4" stroke-linecap="round"/></svg>`,
  blob: (c) =>
    `<svg viewBox="0 0 60 60"><path d="M30 4 C 46 4, 58 16, 55 32 C 52 48, 40 57, 26 55 C 10 53, 3 40, 6 26 C 9 12, 16 4, 30 4Z" fill="${c.secondary}" opacity=".85"/></svg>`,
  arrow: (c) =>
    `<svg viewBox="0 0 70 50"><path d="M6 40 C 20 12, 40 8, 60 16" fill="none" stroke="${c.ink}" stroke-width="5" stroke-linecap="round"/><path d="M48 8 L 62 16 L 52 28" fill="none" stroke="${c.ink}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
};

// Posisi dekorasi di slide (persen + lebar dalam cqw).
const SLOTS = [
  { top: '2%', right: '-6%', w: 34, rot: 0 },
  { top: '33%', left: '4%', w: 9, rot: 0 },
  { top: '52%', right: '6%', w: 11, rot: 10 },
  { top: '9%', left: '6%', w: 10, rot: 0 },
  { bottom: '27%', left: '7%', w: 14, rot: -8 },
  { bottom: '30%', right: '30%', w: 9, rot: 0 },
];

function decorHtml(t) {
  return t.decor
    .map((d, i) => {
      const s = SLOTS[i % SLOTS.length];
      const pos = ['top', 'right', 'bottom', 'left'].filter((k) => s[k]).map((k) => `${k}:${s[k]}`).join(';');
      return `<span class="cs-decor" style="${pos};width:${s.w}cqw;transform:rotate(${s.rot}deg)">${(DECOR_SVG[d] || (() => ''))(t.colors)}</span>`;
    })
    .join('');
}

function sample(t, i, fallback) {
  return t.voice.samples[i] || fallback;
}

// wide: slide presentasi 16:9; tanpa wide: slide vertikal 9:16 (Reels/Story).
export function slideHtml(t, { wide = false } = {}) {
  return `<div class="cs-slide cs-bg${wide ? ' cs-wide' : ''}">
  ${decorHtml(t)}
  <div class="cs-pill">${esc(t.name)}</div>
  <div class="cs-card">
    <span class="cs-badge">1/3</span>
    <h3 class="cs-title">${esc(sample(t, 0, 'Judul poin utama'))}</h3>
    <div class="cs-bars"><i style="height:38%"></i><i style="height:58%"></i><i style="height:46%"></i><i style="height:82%"></i><i style="height:100%"></i></div>
    <p class="cs-text">${esc(t.tagline || 'Teks isi singkat yang menjelaskan poin dengan jelas.')}</p>
  </div>
  <div class="cs-tag">${esc(sample(t, 1, 'PENTING BANGET!'))}</div>
  <div class="cs-sub"><span class="cs-dot"></span>${esc(sample(t, 2, 'Subtitle per kalimat muncul di sini.'))}</div>
</div>`;
}

export function postHtml(t) {
  const sw = ['primary', 'secondary', 'accent', 'ink', 'surface'];
  return `<div class="cs-post cs-bg"><div class="cs-post-in">
  <div class="cs-post-kicker">${esc((t.mood[0] || 'tema').toUpperCase())}</div>
  <h3 class="cs-post-title">${esc(t.name)}</h3>
  <p class="cs-text">${esc(t.description ? t.description.split(/(?<=\.)\s/)[0] : 'Contoh post 1:1 dengan tema ini.')}</p>
  <div class="cs-post-row">
    <span class="cs-btn">Simpan</span>
    <span class="cs-btn cs-btn-ghost">Bagikan</span>
  </div>
  <div class="cs-swatches">${sw.map((k) => `<i style="background:${t.colors[k]}"></i>`).join('')}</div>
</div></div>`;
}

// ---------- Halaman sesuai format tema (rasio + jenis halaman dari referensi) ----------
// Salinan kecil dari lib/theme.js (modul ini juga di-import server dari public/, jadi tidak bisa import theme.js).
export const RATIO_WH = { '16:9': [16, 9], '4:3': [4, 3], '1:1': [1, 1], '4:5': [4, 5], '9:16': [9, 16], A4: [210, 297] };
export const PAGE_LABEL = {
  cover: 'Sampul',
  section: 'Pembatas bab',
  bullets: 'Poin-poin',
  'two-column': 'Dua kolom',
  'image-text': 'Gambar + teks',
  stat: 'Angka besar',
  chart: 'Grafik',
  quote: 'Kutipan',
  closing: 'Penutup',
};
export const KIND_LABEL = { slides: 'Presentasi', post: 'Post feed', story: 'Story/Reels', document: 'Dokumen' };
const FMT_DEFAULT = { kind: 'slides', ratio: '16:9', pages: ['cover', 'bullets', 'stat', 'closing'], titleStyle: 'pill', align: 'left', panel: 'card' };

export const formatOf = (t) => ({ ...FMT_DEFAULT, ...(t.format || {}) });
export function pageSize(t) {
  const [w, h] = RATIO_WH[formatOf(t).ratio] || RATIO_WH['16:9'];
  return { w, h, orient: w > h ? 'land' : w < h ? 'port' : 'square' };
}
export const formatLabel = (t) => `${KIND_LABEL[formatOf(t).kind] || ''} ${formatOf(t).ratio}`.trim();

// Dekorasi di tepi halaman, ukuran dalam u (1u = 1% sisi terpendek).
const PAGE_SLOTS = [
  { top: '-5%', right: '-7%', w: 40, rot: 0 },
  { bottom: '5%', left: '3%', w: 8, rot: 0 },
  { top: '5%', left: '3%', w: 8, rot: 0 },
  { bottom: '-4%', right: '14%', w: 15, rot: -8 },
  { top: '42%', right: '2%', w: 8, rot: 10 },
  { bottom: '32%', left: '-3%', w: 11, rot: 0 },
];

function pageDecor(t, full) {
  return t.decor
    .slice(0, full ? 6 : 2)
    .map((d, i) => {
      const s = PAGE_SLOTS[i];
      const pos = ['top', 'right', 'bottom', 'left'].filter((k) => s[k]).map((k) => `${k}:${s[k]}`).join(';');
      return `<span class="cs-decor" style="${pos};width:calc(var(--u) * ${s.w});transform:rotate(${s.rot}deg)">${(DECOR_SVG[d] || (() => ''))(t.colors)}</span>`;
    })
    .join('');
}

const head = (text, cls = '') => `<h3 class="cp-h ${cls}"><span>${esc(text)}</span></h3>`;
const pic = (c) =>
  `<svg viewBox="0 0 120 80" preserveAspectRatio="xMidYMid slice"><rect width="120" height="80" fill="${c.secondary}"/><circle cx="90" cy="22" r="10" fill="${c.surface}"/><path d="M0 80 L38 34 L62 62 L80 46 L120 80Z" fill="${c.primary}"/></svg>`;

// Isi halaman: pakai teks dari slide (hasil AI) dulu, baru teks contoh kalau kosong.
const or = (v, fb) => (v && String(v).trim() ? v : fb);
const firstSentence = (s) => (s ? s.split(/(?<=\.)\s/)[0] : '');

function bars(sl) {
  const vals = (sl.values || []).filter((v) => Number.isFinite(v));
  if (!vals.length) return '<i style="height:38%"></i><i style="height:58%"></i><i style="height:46%"></i><i style="height:82%"></i><i style="height:100%"></i>';
  const max = Math.max(...vals.map(Math.abs)) || 1;
  return vals
    .map((v, i) => `<i style="height:${Math.max(4, (Math.abs(v) / max) * 100).toFixed(1)}%"><em>${esc(sl.labels?.[i] || '')}</em></i>`)
    .join('');
}

const PAGE_BODY = {
  cover: (t, n, sl) => `<div class="cp-center">
    <span class="cp-kicker">${esc(or(sl.kicker, (t.mood[0] || 'presentasi')).toUpperCase())}</span>
    ${head(or(sl.title, t.name), 'cp-h-xl')}
    <p class="cp-lead">${esc(or(sl.text, t.tagline || 'Subjudul singkat yang menjelaskan isi.'))}</p>
    ${sl.title && !sl.tag ? '' : `<span class="cp-tag">${esc(or(sl.tag, sample(t, 1, 'BARU!')))}</span>`}
  </div>`,
  section: (t, n, sl) => `<div class="cp-center">
    <b class="cp-num">${String(n).padStart(2, '0')}</b>
    ${head(or(sl.title, sample(t, 0, 'Bagian berikutnya')), 'cp-h-lg')}
    ${sl.title && !sl.text ? '' : `<p class="cp-lead">${esc(or(sl.text, 'Pengantar singkat untuk bab ini.'))}</p>`}
  </div>`,
  bullets: (t, n, sl) => {
    const items = sl.items?.length ? sl.items : sl.title ? [] : ['Poin pertama yang paling penting', 'Poin kedua, singkat dan jelas', 'Poin ketiga sebagai penutup'];
    return `${head(or(sl.title, sample(t, 0, 'Poin penting')))}
  <div class="cp-panel">${items.length ? `<ul class="cp-list${items.length > 4 ? ' cp-list-sm' : ''}">${items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : `<p>${esc(sl.text)}</p>`}</div>`;
  },
  'two-column': (t, n, sl) => {
    const c = sl.cols || [];
    return `${head(or(sl.title, 'Sebelum vs sesudah'))}
  <div class="cp-cols">
    <div class="cp-panel"><b class="cp-sub">${esc(or(c[0]?.title, 'Sebelum'))}</b><p>${esc(or(c[0]?.text, 'Masalah yang sering dialami pelanggan.'))}</p></div>
    <div class="cp-panel"><b class="cp-sub">${esc(or(c[1]?.title, 'Sesudah'))}</b><p>${esc(or(c[1]?.text, 'Hasil setelah pakai solusi kamu.'))}</p></div>
  </div>`;
  },
  'image-text': (t, n, sl) => `${head(or(sl.title, sample(t, 0, 'Produk unggulan')))}
  <div class="cp-cols cp-media">
    <div class="cp-img">${pic(t.colors)}</div>
    <div class="cp-panel"><p>${esc(or(sl.text, firstSentence(t.description) || 'Ceritakan foto atau produk di sini.'))}</p></div>
  </div>`,
  stat: (t, n, sl) => `${head(or(sl.title, 'Hasil bulan ini'))}
  <div class="cp-panel cp-stat"><b class="cp-big">${esc(or(sl.value, '87%'))}</b><p>${esc(or(sl.label, 'pelanggan balik belanja lagi'))}</p>${sl.value && !sl.tag ? '' : `<span class="cp-tag">${esc(or(sl.tag, 'NAIK TERUS!'))}</span>`}</div>`,
  chart: (t, n, sl) => `${head(or(sl.title, 'Penjualan per bulan'))}
  <div class="cp-panel cp-chart"><div class="cp-bars${sl.labels?.length ? ' cp-bars-l' : ''}">${bars(sl)}</div></div>`,
  quote: (t, n, sl) => `<div class="cp-panel cp-quote">
    <span class="cp-qmark">&ldquo;</span>
    <p>${esc(or(sl.text, sample(t, 2, 'Pelayanannya cepat, hasilnya bikin puas.')))}</p>
    <small>— ${esc(or(sl.by, 'Nama Pelanggan'))}</small>
  </div>`,
  closing: (t, n, sl) => {
    const btns = sl.buttons?.length ? sl.buttons : sl.title ? [] : ['Hubungi kami', '@akunkamu'];
    return `<div class="cp-center">
    ${head(or(sl.title, 'Terima kasih!'), 'cp-h-xl')}
    ${sl.title && !sl.text ? '' : `<p class="cp-lead">${esc(or(sl.text, 'Simpan dan bagikan ke teman kamu.'))}</p>`}
    ${btns.length ? `<div class="cp-row">${btns.map((x, i) => `<span class="cp-btn${i ? ' cp-btn-ghost' : ''}">${esc(x)}</span>`).join('')}</div>` : ''}
  </div>`;
  },
};

// Daftar halaman tema: slides (isi nyata) kalau ada, kalau tidak dari format.pages.
export function slidesOf(t) {
  if (Array.isArray(t.slides) && t.slides.length) return t.slides;
  return formatOf(t).pages.map((type) => ({ type }));
}

// Satu halaman. n/total = nomor halaman. Ukuran pakai --u (1% sisi terpendek) supaya rasio apa pun tetap proporsional.
export function pageHtml(t, type, n = 1, total = 1, sl = {}) {
  const f = formatOf(t);
  const { w, h, orient } = pageSize(t);
  const u = (Math.min(w, h) / w).toFixed(4);
  const body = PAGE_BODY[type] || PAGE_BODY.bullets;
  const full = ['cover', 'section', 'closing'].includes(type);
  return `<div class="cp cs-bg cp-${orient} cp-t-${f.titleStyle} cp-p-${f.panel} cp-a-${f.align}" data-page="${esc(type)}" style="aspect-ratio:${w}/${h};--u:${u}cqw">
  ${pageDecor(t, full)}<div class="cp-in">${body(t, n, sl || {})}</div>${total > 1 ? `<span class="cp-no">${n}/${total}</span>` : ''}
</div>`;
}

// Semua halaman sesuai urutan.
export function deckHtml(t, wrap = (html) => html) {
  const list = slidesOf(t);
  return list.map((sl, i) => wrap(pageHtml(t, sl.type, i + 1, list.length, sl), sl.type, i)).join('');
}

const U = (n) => `calc(var(--u) * ${n})`;
const PAGE_CSS = `
.cp{position:relative;overflow:hidden;container-type:inline-size;color:var(--t-ink);font-family:var(--t-body);border-radius:10px;width:100%;box-sizing:border-box;}
.cp *{box-sizing:border-box;}
.cp-in{position:absolute;inset:0;z-index:1;display:flex;flex-direction:column;gap:${U(4)};padding:${U(8)};}
.cp-a-center .cp-in,.cp-a-center .cp-center{align-items:center;text-align:center;}
.cp-no{position:absolute;z-index:1;right:${U(4)};bottom:${U(3)};font-size:${U(3)};font-weight:700;color:var(--t-muted);}
.cp p{margin:0;font-size:${U(4.2)};line-height:1.4;color:var(--t-muted);}
.cp-h{margin:0;font-family:var(--t-display);font-weight:var(--t-title-weight);text-transform:var(--t-title-case);letter-spacing:var(--t-tracking);font-size:${U(8)};line-height:1.08;}
.cp-h-lg{font-size:${U(11)};}
.cp-h-xl{font-size:${U(13)};}
.cp-t-pill .cp-h span{display:inline-block;max-width:100%;background:var(--t-primary);color:var(--t-surface);padding:.16em .6em .2em;border:var(--t-outline) solid var(--t-ink);border-radius:999px;box-shadow:var(--t-shadow);transform:rotate(calc(var(--t-tilt) * .4));}
.cp-t-pill .cp-h-xl span,.cp-t-pill .cp-h-lg span{border-radius:calc(var(--t-radius) * 1.2);}
.cp-t-underline .cp-h span{border-bottom:.13em solid var(--t-primary);-webkit-box-decoration-break:clone;box-decoration-break:clone;}
.cp-t-band .cp-h{margin-inline:${U(-8)};padding:${U(3)} ${U(8)};background:var(--t-primary);color:var(--t-surface);border-block:var(--t-outline) solid var(--t-ink);}
.cp-t-band .cp-in>.cp-h:first-child{margin-top:${U(-8)};}
.cp-panel{flex:1;min-height:0;background:var(--t-surface);border:var(--t-outline) solid var(--t-ink);border-radius:var(--t-radius);box-shadow:var(--t-shadow);padding:${U(5)};}
.cp-p-flat .cp-panel{background:none;border:0;box-shadow:none;border-radius:0;padding:0;}
.cp-p-flat .cp-cols .cp-panel+.cp-panel{border-left:max(2px,calc(var(--t-outline) * .6)) solid var(--t-primary);padding-left:${U(5)};}
.cp-center{flex:1;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:${U(4)};}
.cp-kicker{font-size:${U(3.6)};font-weight:800;letter-spacing:.14em;color:var(--t-primary);}
.cp .cp-lead{font-size:${U(5)};color:var(--t-ink);max-width:34em;}
.cp-tag{display:inline-block;align-self:flex-start;transform:rotate(var(--t-tilt));background:var(--t-primary);color:var(--t-surface);font-family:var(--t-display);font-weight:var(--t-title-weight);text-transform:uppercase;font-size:${U(4.4)};line-height:1.1;padding:.35em .8em;border:var(--t-outline) solid var(--t-ink);border-radius:calc(var(--t-radius) * .5);box-shadow:var(--t-shadow);}
.cp-a-center .cp-tag{align-self:center;}
.cp-list{list-style:none;margin:0;padding:0;display:grid;gap:${U(3.5)};text-align:left;}
.cp-list li{display:flex;gap:${U(2.6)};align-items:baseline;font-size:${U(4.6)};line-height:1.35;font-weight:600;}
.cp-list li::before{content:'';flex:none;width:${U(2.8)};height:${U(2.8)};border-radius:50%;background:var(--t-primary);border:max(1px,calc(var(--t-outline) * .5)) solid var(--t-ink);}
.cp-cols{flex:1;min-height:0;display:grid;grid-template-columns:1fr 1fr;gap:${U(5)};}
.cp-port .cp-cols{grid-template-columns:1fr;grid-auto-rows:1fr;}
.cp-cols .cp-panel{min-height:0;}
.cp-sub{display:block;margin-bottom:${U(2)};font-family:var(--t-display);font-weight:var(--t-title-weight);font-size:${U(5.4)};color:var(--t-primary);}
.cp-img{min-height:0;overflow:hidden;border:var(--t-outline) solid var(--t-ink);border-radius:var(--t-radius);box-shadow:var(--t-shadow);}
.cp-img svg{display:block;width:100%;height:100%;}
.cp-stat{display:flex;flex-direction:column;justify-content:center;gap:${U(2.5)};}
.cp-a-center .cp-stat{align-items:center;}
.cp-big{font-family:var(--t-display);font-weight:var(--t-title-weight);font-size:${U(22)};line-height:.95;color:var(--t-primary);}
.cp-chart{display:flex;}
.cp-bars{flex:1;display:flex;align-items:flex-end;gap:${U(3)};padding-bottom:${U(1)};border-bottom:max(1px,calc(var(--t-outline) * .6)) solid var(--t-ink);}
.cp-bars i{flex:1;background:var(--t-secondary);border:max(1px,calc(var(--t-outline) * .5)) solid var(--t-ink);border-radius:calc(var(--t-radius) * .25) calc(var(--t-radius) * .25) 0 0;}
.cp-bars i:last-child{background:var(--t-primary);}
.cp-bars i{position:relative;}
.cp-bars-l{margin-bottom:${U(6)};}
.cp-bars em{position:absolute;top:100%;left:50%;translate:-50% 0;margin-top:${U(1.6)};font-style:normal;font-size:${U(3)};font-weight:700;white-space:nowrap;color:var(--t-muted);}
.cp-list-sm{gap:${U(2.2)};}
.cp-list-sm li{font-size:${U(3.8)};}
.cp-quote{display:flex;flex-direction:column;justify-content:center;gap:${U(3)};}
.cp-qmark{font-family:var(--t-display);font-size:${U(26)};line-height:.7;height:${U(11)};color:var(--t-primary);}
.cp-quote p{font-family:var(--t-display);font-size:${U(7)};line-height:1.2;color:var(--t-ink);}
.cp-quote small{font-size:${U(3.8)};color:var(--t-muted);font-weight:700;}
.cp-num{font-family:var(--t-display);font-weight:var(--t-title-weight);font-size:${U(24)};line-height:.9;color:var(--t-primary);}
.cp-row{display:flex;flex-wrap:wrap;gap:${U(3)};}
.cp-btn{font-family:var(--t-display);font-weight:700;font-size:${U(4.4)};padding:.55em 1.1em;background:var(--t-primary);color:var(--t-surface);border:var(--t-outline) solid var(--t-ink);border-radius:calc(var(--t-radius) * .6);box-shadow:var(--t-shadow);}
.cp-btn-ghost{background:var(--t-surface);color:var(--t-ink);}
`;

export const PREVIEW_CSS = PAGE_CSS + `
.cs-bg{background-color:var(--t-bg);background-image:var(--t-pattern);background-size:var(--t-pattern-size);}
.cs-slide,.cs-post{position:relative;overflow:hidden;container-type:inline-size;color:var(--t-ink);font-family:var(--t-body);border-radius:14px;}
.cs-slide{aspect-ratio:9/16;}
.cs-post{aspect-ratio:1/1;}
.cs-post-in{position:absolute;inset:0;padding:9cqw;display:flex;flex-direction:column;gap:4cqw;box-sizing:border-box;}
.cs-decor{position:absolute;display:block;pointer-events:none;}
.cs-decor svg{display:block;width:100%;height:auto;}
.cs-pill{position:absolute;top:8%;left:50%;transform:translateX(-50%) rotate(calc(var(--t-tilt) * .5));white-space:nowrap;max-width:84%;overflow:hidden;text-overflow:ellipsis;
  background:var(--t-primary);color:var(--t-surface);font-family:var(--t-display);font-weight:var(--t-title-weight);text-transform:var(--t-title-case);letter-spacing:var(--t-tracking);
  font-size:6.4cqw;padding:2.4cqw 6cqw;border:var(--t-outline) solid var(--t-ink);border-radius:999px;box-shadow:var(--t-shadow);}
.cs-card{position:absolute;top:20%;left:8%;right:8%;background:var(--t-surface);border:var(--t-outline) solid var(--t-ink);border-radius:var(--t-radius);box-shadow:var(--t-shadow);padding:6cqw 6cqw 5cqw;}
.cs-badge{position:absolute;top:-4.5cqw;left:5cqw;background:var(--t-ink);color:var(--t-surface);font-family:var(--t-display);font-weight:700;font-size:4cqw;padding:1.2cqw 3cqw;border-radius:999px;}
.cs-title{margin:1cqw 0 3cqw;font-family:var(--t-display);font-weight:var(--t-title-weight);text-transform:var(--t-title-case);letter-spacing:var(--t-tracking);font-size:7.6cqw;line-height:1.08;}
.cs-text{margin:0;font-size:4.1cqw;line-height:1.4;color:var(--t-muted);}
.cs-bars{display:flex;align-items:flex-end;gap:2.4cqw;height:24cqw;margin-bottom:3.5cqw;padding-bottom:1cqw;border-bottom:max(1px,calc(var(--t-outline) * .6)) solid var(--t-ink);}
.cs-bars i{flex:1;background:var(--t-secondary);border:max(1px,calc(var(--t-outline) * .5)) solid var(--t-ink);border-radius:calc(var(--t-radius) * .25) calc(var(--t-radius) * .25) 0 0;}
.cs-bars i:last-child{background:var(--t-primary);}
.cs-tag{position:absolute;top:61%;right:7%;max-width:70%;transform:rotate(var(--t-tilt));background:var(--t-primary);color:var(--t-surface);font-family:var(--t-display);font-weight:var(--t-title-weight);text-transform:uppercase;
  font-size:5cqw;padding:2.2cqw 4.4cqw;border:var(--t-outline) solid var(--t-ink);border-radius:calc(var(--t-radius) * .5);box-shadow:var(--t-shadow);line-height:1.1;}
.cs-sub{position:absolute;bottom:6%;left:8%;right:8%;display:flex;gap:3cqw;align-items:flex-start;background:var(--t-surface);border:var(--t-outline) solid var(--t-ink);border-radius:calc(var(--t-radius) * .7);box-shadow:var(--t-shadow);
  padding:3.4cqw 4.4cqw;font-size:4.4cqw;font-weight:600;line-height:1.35;}
.cs-dot{flex:none;width:3.2cqw;height:3.2cqw;margin-top:1cqw;border-radius:50%;background:var(--t-primary);border:max(1px,calc(var(--t-outline) * .5)) solid var(--t-ink);}
/* Slide 16:9: kartu di kiri, tag + subtitle di kanan. Ukuran tetap pakai cqw (lebar slide). */
.cs-wide{aspect-ratio:16/9;}
.cs-wide .cs-pill{top:7%;left:5%;transform:rotate(calc(var(--t-tilt) * .5));font-size:3cqw;padding:1.1cqw 2.8cqw;max-width:50%;}
.cs-wide .cs-card{top:25%;left:5%;right:auto;width:50%;padding:3cqw 3cqw 2.6cqw;}
.cs-wide .cs-badge{top:-2.2cqw;left:2.6cqw;font-size:1.9cqw;padding:.6cqw 1.5cqw;}
.cs-wide .cs-title{margin:.6cqw 0 1.6cqw;font-size:3.5cqw;}
.cs-wide .cs-bars{gap:1.2cqw;height:9cqw;margin-bottom:1.6cqw;padding-bottom:.5cqw;}
.cs-wide .cs-text{font-size:1.9cqw;}
.cs-wide .cs-tag{top:27%;right:6%;max-width:34%;font-size:2.8cqw;padding:1.2cqw 2.4cqw;}
.cs-wide .cs-sub{bottom:9%;left:auto;right:5%;width:36%;gap:1.4cqw;padding:1.6cqw 2cqw;font-size:2cqw;}
.cs-wide .cs-dot{width:1.6cqw;height:1.6cqw;margin-top:.5cqw;}
.cs-post-kicker{align-self:flex-start;font-size:3.6cqw;font-weight:800;letter-spacing:.12em;color:var(--t-primary);}
.cs-post-title{margin:0;font-family:var(--t-display);font-weight:var(--t-title-weight);text-transform:var(--t-title-case);letter-spacing:var(--t-tracking);font-size:11cqw;line-height:1.02;}
.cs-post .cs-text{font-size:4.4cqw;}
.cs-post-row{display:flex;gap:3cqw;margin-top:auto;}
.cs-btn{font-family:var(--t-display);font-weight:700;font-size:4.6cqw;padding:2.6cqw 5cqw;background:var(--t-primary);color:var(--t-surface);border:var(--t-outline) solid var(--t-ink);border-radius:calc(var(--t-radius) * .6);box-shadow:var(--t-shadow);}
.cs-btn-ghost{background:var(--t-surface);color:var(--t-ink);}
.cs-swatches{display:flex;gap:2cqw;}
.cs-swatches i{flex:1;height:7cqw;border-radius:calc(var(--t-radius) * .3);border:max(1px,calc(var(--t-outline) * .5)) solid var(--t-ink);}
`;

// Dokumen HTML mandiri (untuk preview.html di zip).
export function previewDocument(t) {
  const c = t.colors;
  const sw = Object.entries(c)
    .map(([k, v]) => `<div class="sw"><i style="background:${v}"></i><b>${k}</b><code>${v}</code></div>`)
    .join('');
  return `<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(t.name)} — preview tema</title>
<link rel="stylesheet" href="${fontsUrl(t)}">
<style>${PREVIEW_CSS}
body{margin:0;padding:32px 16px;background:#eee;font-family:system-ui,sans-serif;color:#1a1a1a}
.wrap{max-width:980px;margin:0 auto;display:grid;gap:24px}
h1{font-family:var(--t-display);margin:0}
.row{display:grid;grid-template-columns:minmax(0,300px) minmax(0,420px);gap:24px;align-items:start}
.sws{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px}
.sw{display:flex;align-items:center;gap:8px;background:#fff;padding:8px;border-radius:10px}
.sw i{width:28px;height:28px;border-radius:6px;border:1px solid #0002}.sw b{font-size:13px}.sw code{margin-left:auto;font-size:12px}
.deck{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}
.deck-port,.deck-square{grid-template-columns:repeat(3,minmax(0,1fr))}
.deck figure{margin:0;display:grid;gap:6px}.deck figcaption{font-size:13px;color:#555}
.deck .cp{box-shadow:0 0 0 1px #0003}
@media (max-width:700px){.deck{grid-template-columns:1fr}.deck-port,.deck-square{grid-template-columns:1fr 1fr}}
</style></head>
<body style="${varsToStyle(themeVars(t))}"><div class="wrap">
<h1>${esc(t.name)}</h1><p>${esc(t.description || t.tagline)}</p>
<p><b>Format:</b> ${esc(formatLabel(t))} · ${slidesOf(t).length} halaman</p>
<div class="deck deck-${pageSize(t).orient}">${deckHtml(t, (html, p) => `<figure>${html}<figcaption>${esc(PAGE_LABEL[p] || p)}</figcaption></figure>`)}</div>
<div class="sws">${sw}</div>
<p>Font: <b>${esc(t.fonts.display)}</b> (judul) · <b>${esc(t.fonts.body)}</b> (isi)</p>
</div></body></html>`;
}
