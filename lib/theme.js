// Skema tema CanvSlide: normalisasi, token CSS, dan generator SKILL.md.

export const FONTS = {
  display: [
    'Fredoka', 'Lilita One', 'Baloo 2', 'Poppins', 'Bricolage Grotesque', 'Syne',
    'Archivo Black', 'Bebas Neue', 'Righteous', 'Unbounded', 'Space Grotesk', 'Sora',
    'Outfit', 'DM Serif Display', 'Playfair Display', 'Fraunces', 'Instrument Serif',
    'Chakra Petch', 'Pacifico', 'Caveat', 'Montserrat', 'Rubik', 'Lexend', 'Nunito',
  ],
  body: [
    'Plus Jakarta Sans', 'Inter', 'DM Sans', 'Manrope', 'Outfit', 'Nunito', 'Quicksand',
    'Rubik', 'Lexend', 'Poppins', 'Sora', 'Space Grotesk', 'Montserrat', 'Source Serif 4',
  ],
};

export const PATTERNS = ['dots', 'grid', 'lines', 'none'];
export const DECOR = ['swoosh', 'plus', 'star4', 'circle', 'squiggle', 'sparkle', 'blob', 'arrow'];
export const ENTER = ['pop-bounce', 'slide-up', 'fade', 'zoom', 'drop'];

// Bentuk keluaran tema: jenis media, rasio, dan urutan jenis halaman (ikut file referensi).
export const KINDS = { slides: 'Presentasi', post: 'Post feed', story: 'Story/Reels', document: 'Dokumen' };
export const RATIOS = { '16:9': [16, 9], '4:3': [4, 3], '1:1': [1, 1], '4:5': [4, 5], '9:16': [9, 16], A4: [210, 297] };
export const PAGES = {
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
export const TITLE_STYLES = { pill: 'Pil', plain: 'Polos', underline: 'Garis bawah', band: 'Pita penuh' };
export const PANELS = { card: 'Kartu', flat: 'Datar (tanpa kartu)' };
export const KIND_RATIO = { slides: '16:9', post: '1:1', story: '9:16', document: 'A4' };
export const MAX_PAGES = 15;

export const DEFAULT_THEME = {
  name: 'Tema Baru',
  tagline: '',
  description: '',
  mood: [],
  colors: {
    primary: '#E06A22',
    secondary: '#FFD166',
    accent: '#2EC4B6',
    ink: '#1A1A1A',
    bg: '#F7F7F7',
    surface: '#FFFFFF',
    muted: '#6B6B6B',
  },
  fonts: { display: 'Fredoka', body: 'Plus Jakarta Sans' },
  typography: { titleCase: 'normal', titleWeight: 700, letterSpacing: 0 },
  shape: { radius: 22, outline: 4, shadowX: 6, shadowY: 6, shadowBlur: 0 },
  background: { pattern: 'dots', patternOpacity: 0.18 },
  decor: ['swoosh', 'plus', 'star4'],
  motion: { enter: 'pop-bounce', tagTilt: -4, notes: '' },
  format: { kind: 'slides', ratio: '16:9', pages: ['cover', 'bullets', 'stat', 'closing'], titleStyle: 'pill', align: 'left', panel: 'card' },
  voice: { tone: '', language: 'Indonesia santai', samples: [] },
  layout_rules: [],
  do: [],
  dont: [],
};

const HEX = /^#([0-9a-f]{6})$/i;
const clamp = (n, lo, hi, d) => (Number.isFinite(+n) ? Math.min(hi, Math.max(lo, +n)) : d);
const hex = (v, d) => {
  if (typeof v !== 'string') return d;
  let s = v.trim();
  if (/^#[0-9a-f]{3}$/i.test(s)) s = '#' + [...s.slice(1)].map((c) => c + c).join('');
  return HEX.test(s) ? s.toUpperCase() : d;
};
const str = (v, d = '', max = 400) => (typeof v === 'string' ? v.trim().slice(0, max) : d);
const strList = (v, max = 12, len = 200) =>
  Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim().slice(0, len)).slice(0, max) : [];

export function slugify(s) {
  return (
    String(s || 'tema')
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^\w\s-]/g, '')
      .trim()
      .replace(/[\s_]+/g, '-')
      .replace(/-+/g, '-')
      .slice(0, 48) || 'tema'
  );
}

export function isSafeId(id) {
  return typeof id === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(id);
}

export function normalizeFormat(fm = {}) {
  const d = DEFAULT_THEME.format;
  const kind = fm.kind in KINDS ? fm.kind : d.kind;
  // Jenis halaman boleh berulang (mis. 3 halaman poin-poin), urut seperti referensi.
  const pages = Array.isArray(fm.pages) ? fm.pages.filter((p) => p in PAGES).slice(0, MAX_PAGES) : [];
  return {
    kind,
    ratio: fm.ratio in RATIOS ? fm.ratio : KIND_RATIO[kind],
    pages: pages.length ? pages : [...d.pages],
    titleStyle: fm.titleStyle in TITLE_STYLES ? fm.titleStyle : d.titleStyle,
    align: fm.align === 'center' ? 'center' : 'left',
    panel: fm.panel in PANELS ? fm.panel : d.panel,
  };
}

// Isi tiap halaman (teks asli dari referensi atau tulisan AI untuk brief).
// Field kosong = renderer pakai teks contoh.
export function normalizeSlide(raw = {}) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const type = r.type in PAGES ? r.type : 'bullets';
  const cols = Array.isArray(r.cols)
    ? r.cols.slice(0, 2).map((c) => ({ title: str(c?.title, '', 60), text: str(c?.text, '', 300) }))
    : [];
  const values = Array.isArray(r.values) ? r.values.slice(0, 8).map((v) => clamp(v, -1e9, 1e9, 0)) : [];
  return {
    type,
    kicker: str(r.kicker, '', 40),
    title: str(r.title, '', 120),
    text: str(r.text, '', 400),
    items: strList(r.items, 6, 140),
    cols,
    value: str(r.value == null ? '' : String(r.value), '', 16),
    label: str(r.label, '', 120),
    tag: str(r.tag, '', 30),
    labels: strList(r.labels, 8, 16),
    values,
    by: str(r.by, '', 60),
    buttons: strList(r.buttons, 2, 30),
  };
}

export function normalizeSlides(list, pages) {
  if (Array.isArray(list) && list.length) return list.slice(0, MAX_PAGES).map(normalizeSlide);
  return pages.map((type) => normalizeSlide({ type }));
}

// Terima objek apa pun (hasil AI atau editor) → tema valid dengan default.
export function normalizeTheme(raw = {}) {
  const d = DEFAULT_THEME;
  const c = raw.colors || {};
  const f = raw.fonts || {};
  const t = raw.typography || {};
  const sh = raw.shape || {};
  const bg = raw.background || {};
  const m = raw.motion || {};
  const v = raw.voice || {};
  const format = normalizeFormat(raw.format || {});
  const slides = normalizeSlides(raw.slides, format.pages);
  format.pages = slides.map((x) => x.type);
  return {
    id: isSafeId(raw.id) ? raw.id : undefined,
    name: str(raw.name, d.name, 60) || d.name,
    tagline: str(raw.tagline, '', 120),
    description: str(raw.description, '', 600),
    mood: strList(raw.mood, 6, 24),
    colors: Object.fromEntries(Object.keys(d.colors).map((k) => [k, hex(c[k], d.colors[k])])),
    fonts: {
      display: str(f.display, d.fonts.display, 40) || d.fonts.display,
      body: str(f.body, d.fonts.body, 40) || d.fonts.body,
    },
    typography: {
      titleCase: t.titleCase === 'upper' ? 'upper' : 'normal',
      titleWeight: clamp(t.titleWeight, 400, 900, d.typography.titleWeight),
      letterSpacing: clamp(t.letterSpacing, -0.05, 0.2, 0),
    },
    shape: {
      radius: clamp(sh.radius, 0, 48, d.shape.radius),
      outline: clamp(sh.outline, 0, 8, d.shape.outline),
      shadowX: clamp(sh.shadowX, -16, 16, d.shape.shadowX),
      shadowY: clamp(sh.shadowY, -16, 16, d.shape.shadowY),
      shadowBlur: clamp(sh.shadowBlur, 0, 40, 0),
    },
    background: {
      pattern: PATTERNS.includes(bg.pattern) ? bg.pattern : d.background.pattern,
      patternOpacity: clamp(bg.patternOpacity, 0, 0.6, d.background.patternOpacity),
    },
    decor: Array.isArray(raw.decor) ? raw.decor.filter((x) => DECOR.includes(x)).slice(0, 6) : d.decor,
    motion: {
      enter: ENTER.includes(m.enter) ? m.enter : d.motion.enter,
      tagTilt: clamp(m.tagTilt, -12, 12, d.motion.tagTilt),
      notes: str(m.notes, '', 300),
    },
    format,
    slides,
    voice: {
      tone: str(v.tone, '', 200),
      language: str(v.language, d.voice.language, 60),
      samples: strList(v.samples, 6, 120),
    },
    layout_rules: strList(raw.layout_rules, 10),
    do: strList(raw.do, 10),
    dont: strList(raw.dont, 10),
    source: raw.source === 'reference' ? 'reference' : 'prompt',
    hasRef: !!raw.hasRef,
    model: str(raw.model, '', 60),
    createdAt: str(raw.createdAt, '', 40),
    updatedAt: str(raw.updatedAt, '', 40),
  };
}

export function shadowCss(t) {
  const s = t.shape;
  if (!s.shadowX && !s.shadowY && !s.shadowBlur) return 'none';
  return `${s.shadowX}px ${s.shadowY}px ${s.shadowBlur}px ${t.colors.ink}`;
}

export function tokensCss(t) {
  const c = t.colors;
  return `/* ${t.name} — token CSS dari CanvSlide */
@import url('${googleFontsUrl(t)}');

:root {
  --color-primary: ${c.primary};
  --color-secondary: ${c.secondary};
  --color-accent: ${c.accent};
  --color-ink: ${c.ink};
  --color-bg: ${c.bg};
  --color-surface: ${c.surface};
  --color-muted: ${c.muted};

  --font-display: '${t.fonts.display}', system-ui, sans-serif;
  --font-body: '${t.fonts.body}', system-ui, sans-serif;
  --title-weight: ${t.typography.titleWeight};
  --title-case: ${t.typography.titleCase === 'upper' ? 'uppercase' : 'none'};
  --title-tracking: ${t.typography.letterSpacing}em;

  --radius: ${t.shape.radius}px;
  --outline: ${t.shape.outline}px solid ${c.ink};
  --shadow: ${shadowCss(t)};
  --tag-tilt: ${t.motion.tagTilt}deg;
}
`;
}

export function googleFontsUrl(t) {
  const fams = [...new Set([t.fonts.display, t.fonts.body])]
    .map((f) => 'family=' + encodeURIComponent(f).replace(/%20/g, '+') + ':wght@400;600;700;800')
    .join('&');
  return `https://fonts.googleapis.com/css2?${fams}&display=swap`;
}

const DECOR_LABEL = {
  swoosh: 'garis swoosh di pojok',
  plus: 'tanda "+"',
  star4: 'bintang 4 sudut',
  circle: 'lingkaran kecil',
  squiggle: 'garis zig-zag/squiggle',
  sparkle: 'kilau/sparkle',
  blob: 'blob organik',
  arrow: 'panah coretan tangan',
};
const ENTER_LABEL = {
  'pop-bounce': 'pop/scale dengan bounce (overshoot)',
  'slide-up': 'slide dari bawah, ease-out',
  fade: 'fade halus',
  zoom: 'zoom-in pelan',
  drop: 'jatuh dari atas dengan sedikit pantulan',
};

const bullets = (arr, empty = '- (belum ada)') => (arr.length ? arr.map((x) => `- ${x}`).join('\n') : empty);

export function skillMd(t) {
  const slug = (t.id || slugify(t.name)) + '-theme';
  const c = t.colors;
  const desc = `Terapkan tema visual "${t.name}"${t.tagline ? ` (${t.tagline})` : ''} ke slide, post, thumbnail, atau video. Pakai skill ini setiap kali user minta desain/konten "gaya ${t.name}" atau menyebut tema ini.`;
  return `---
name: ${slug}
description: ${JSON.stringify(desc)}
---

# Tema: ${t.name}

${t.description || t.tagline || ''}

${t.mood.length ? `**Mood:** ${t.mood.join(', ')}` : ''}

File di skill ini:
- \`theme.json\` — sumber kebenaran semua token (warna, font, bentuk, motion).
- \`tokens.css\` — variabel CSS siap pakai (\`@import\` font sudah termasuk).
- \`preview.html\` — contoh render tema; buka di browser untuk cek rasa.

## Palet warna

| Peran | Hex | Pakai untuk |
|---|---|---|
| primary | \`${c.primary}\` | aksen utama, tag/stiker, tombol, highlight |
| secondary | \`${c.secondary}\` | aksen kedua, badge, latar elemen pendukung |
| accent | \`${c.accent}\` | titik perhatian kecil; hemat |
| ink | \`${c.ink}\` | teks utama, outline, bayangan |
| bg | \`${c.bg}\` | latar kanvas |
| surface | \`${c.surface}\` | kartu/panel konten |
| muted | \`${c.muted}\` | teks sekunder, caption |

Aturan: satu warna dominan (primary) per layar. Jangan tambah warna di luar palet.

## Tipografi

- Judul: **${t.fonts.display}**, weight ${t.typography.titleWeight}${t.typography.titleCase === 'upper' ? ', HURUF KAPITAL' : ''}${t.typography.letterSpacing ? `, letter-spacing ${t.typography.letterSpacing}em` : ''}.
- Isi & subtitle: **${t.fonts.body}**.
- Keduanya Google Fonts (lihat \`tokens.css\`).

## Bentuk & bayangan

- Sudut membulat ${t.shape.radius}px.
- Outline ${t.shape.outline ? `${t.shape.outline}px warna ink` : 'tidak dipakai'}.
- Bayangan: ${shadowCss(t) === 'none' ? 'tidak dipakai' : `\`${shadowCss(t)}\`${t.shape.shadowBlur ? '' : ' (solid, tanpa blur)'}`}.

## Latar & dekorasi

- Latar \`bg\` dengan pola: **${t.background.pattern}** (opasitas ~${t.background.patternOpacity}).
- Dekorasi: ${t.decor.length ? t.decor.map((d) => DECOR_LABEL[d] || d).join(', ') : 'tidak ada'}.
- Tag/stiker miring ${t.motion.tagTilt}°.

## Format & jenis halaman

- Jenis: **${KINDS[t.format.kind]}**, rasio **${t.format.ratio}**.
- Urutan halaman (${t.slides.length}): ${t.slides.map((p, i) => `${i + 1}. ${PAGES[p.type]}${p.title ? ` "${p.title}"` : ''}`).join(' · ')}.
- Judul gaya ${TITLE_STYLES[t.format.titleStyle].toLowerCase()}, rata ${t.format.align === 'center' ? 'tengah' : 'kiri'}, konten ${t.format.panel === 'card' ? 'di dalam kartu' : 'langsung di latar (tanpa kartu)'}.
- \`deck.pptx\` berisi semua halaman di atas lengkap dengan isinya; buka di PowerPoint/Google Slides atau upload ke Canva, lalu sunting.

## Aturan layout

${bullets(t.layout_rules)}

## Motion

- Elemen masuk: ${ENTER_LABEL[t.motion.enter] || t.motion.enter}.
- Tag/stiker masuk miring ${t.motion.tagTilt}° dengan sedikit overshoot.
${t.motion.notes ? `- ${t.motion.notes}` : ''}

## Gaya bahasa

- Nada: ${t.voice.tone || '-'}
- Bahasa: ${t.voice.language}
${t.voice.samples.length ? `- Contoh frasa: ${t.voice.samples.map((s) => `"${s}"`).join(', ')}` : ''}

## Lakukan

${bullets(t.do)}

## Hindari

${bullets(t.dont)}
`.replace(/\n{3,}/g, '\n\n');
}

export function brandKitMd(t) {
  const c = t.colors;
  return `# Brand kit — ${t.name}

Salin ke Brand Kit aplikasi desainmu (isi manual, satu per satu):

## Warna (salin hex)
${Object.entries(c).map(([k, v]) => `- ${k}: ${v}`).join('\n')}

## Font
- Heading: ${t.fonts.display}
- Body: ${t.fonts.body}
(Kalau font belum tersedia di aplikasimu, unduh dari Google Fonts.)

## Catatan gaya
- Sudut ${t.shape.radius}px, outline ${t.shape.outline}px, bayangan ${shadowCss(t)}
- Pola latar: ${t.background.pattern}
`;
}
