// Ubah file referensi apa pun (gambar, PDF, PPTX/POTX, DOCX) jadi satu gambar JPEG untuk AI,
// plus teks info tambahan (warna & font tema Office, potongan teks halaman).
// Semua diproses di browser: file asli tidak pernah dikirim ke server.

const MAX = 1568; // sisi terpanjang gambar yang dikirim ke AI
const MAX_PAGES = 9; // halaman/slide yang dijadikan contact sheet (grid 3x3)
const TEXT_PAGES = 15; // halaman/slide yang teksnya dibaca untuk isi deck
const PAGE_CHARS = 600; // teks maks per halaman
const MAX_BYTES = 40 * 1024 * 1024;

export const ACCEPT = [
  'image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml', 'image/bmp', 'image/avif',
  'application/pdf', '.pdf',
  '.pptx', '.potx', '.ppsx', '.docx', '.dotx',
].join(',');

const ext = (name) => (/\.([a-z0-9]+)$/i.exec(name || '')?.[1] || '').toLowerCase();

export function kindOf(file) {
  const e = ext(file.name);
  if (file.type === 'application/pdf' || e === 'pdf') return 'pdf';
  if (['pptx', 'potx', 'ppsx'].includes(e)) return 'pptx';
  if (['docx', 'dotx'].includes(e)) return 'docx';
  if (/^image\//.test(file.type) || ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'bmp', 'avif'].includes(e)) return 'image';
  return null;
}

// { image: dataURL jpeg, extracted: string, label: string }
export async function readReference(file) {
  const kind = kindOf(file);
  if (!kind) throw new Error('Format belum didukung. Pakai gambar, PDF, PPTX, atau DOCX.');
  if (file.size > MAX_BYTES) throw new Error('File terlalu besar (maks 40 MB).');
  if (kind === 'image') return { image: toJpeg(await loadImage(file)), extracted: '', label: file.name };
  if (kind === 'pdf') return readPdf(file);
  return readOffice(file, kind);
}

// ---------- gambar ----------
async function loadImage(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    // SVG tanpa width/height bisa melapor 0.
    if (!img.naturalWidth || !img.naturalHeight) {
      const c = document.createElement('canvas');
      c.width = 1200;
      c.height = 1200;
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return c;
    }
    return img;
  } catch {
    throw new Error('Gambar gagal dibaca.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

const sizeOf = (src) => [src.naturalWidth || src.width, src.naturalHeight || src.height];

function toJpeg(src) {
  const [w, h] = sizeOf(src);
  const k = Math.min(1, MAX / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * k);
  c.height = Math.round(h * k);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.88);
}

// Beberapa halaman disusun jadi satu gambar (grid 2-3 kolom, urut kiri ke kanan lalu ke bawah),
// supaya AI melihat sistem desain dan urutan halamannya.
function contactSheet(items) {
  if (items.length === 1) return toJpeg(items[0]);
  const cols = items.length > 4 ? 3 : 2;
  const rows = Math.ceil(items.length / cols);
  const [w0, h0] = sizeOf(items[0]);
  const gap = 16;
  const cellW = 800;
  const cellH = Math.round((cellW * h0) / w0);
  const c = document.createElement('canvas');
  c.width = cols * cellW + (cols + 1) * gap;
  c.height = rows * cellH + (rows + 1) * gap;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e9e9e9';
  ctx.fillRect(0, 0, c.width, c.height);
  items.forEach((src, i) => {
    const [w, h] = sizeOf(src);
    const k = Math.min(cellW / w, cellH / h);
    const dw = w * k;
    const dh = h * k;
    const x = gap + (i % cols) * (cellW + gap) + (cellW - dw) / 2;
    const y = gap + Math.floor(i / cols) * (cellH + gap) + (cellH - dh) / 2;
    ctx.fillStyle = '#fff';
    ctx.fillRect(x, y, dw, dh);
    ctx.drawImage(src, x, y, dw, dh);
  });
  return toJpeg(c);
}

// ---------- PDF (pdf.js, dimuat saat dibutuhkan) ----------
let pdfjs;
async function loadPdfjs() {
  if (!pdfjs) {
    pdfjs = await import('/vendor/pdf.min.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = '/vendor/pdf.worker.min.mjs';
  }
  return pdfjs;
}

async function readPdf(file) {
  const lib = await loadPdfjs();
  let doc;
  try {
    doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
  } catch (err) {
    throw new Error(err?.name === 'PasswordException' ? 'PDF dikunci password.' : 'PDF gagal dibaca.');
  }
  try {
    const n = Math.min(doc.numPages, MAX_PAGES);
    const pages = [];
    const texts = [];
    for (let i = 1; i <= n; i++) {
      const page = await doc.getPage(i);
      const base = page.getViewport({ scale: 1 });
      const scale = (n === 1 ? MAX : 800) / Math.max(base.width, base.height);
      const vp = page.getViewport({ scale });
      const c = document.createElement('canvas');
      c.width = Math.round(vp.width);
      c.height = Math.round(vp.height);
      await page.render({ canvasContext: c.getContext('2d'), viewport: vp, background: '#ffffff' }).promise;
      pages.push(c);
    }
    // Teks per halaman (lebih banyak dari yang digambar) supaya AI bisa menyalin isi aslinya.
    for (let i = 1; i <= Math.min(doc.numPages, TEXT_PAGES); i++) {
      const tc = await (await doc.getPage(i)).getTextContent();
      const tx = clean(tc.items.map((t) => t.str).join(' '));
      if (tx) texts.push(`Halaman ${i}: ${tx.slice(0, PAGE_CHARS)}`);
    }
    const fonts = await pdfFonts(doc, n);
    const info = [`File PDF ${doc.numPages} halaman; gambar = ${n} halaman pertama (urut kiri ke kanan, atas ke bawah).`];
    if (fonts.length) info.push(`Font tertanam di PDF: ${fonts.join(', ')}.`);
    if (texts.length) info.push(`Teks per halaman:\n${texts.join('\n')}`);
    return { image: contactSheet(pages), extracted: info.join('\n'), label: `${file.name} · ${doc.numPages} hal.` };
  } finally {
    doc.destroy();
  }
}

// Nama font dari halaman yang sudah dirender (mis. "ABCDEF+Poppins-Bold" jadi "Poppins").
async function pdfFonts(doc, n) {
  const names = new Set();
  for (let i = 1; i <= n; i++) {
    const page = await doc.getPage(i);
    await page.getOperatorList();
    for (const [key, obj] of page.commonObjs) {
      if (!String(key).includes('_f') || !obj?.name) continue;
      const nm = String(obj.name).replace(/^[A-Z]{6}\+/, '').split(/[-,]/)[0].replace(/(MT|PS)$/, '').replace(/([a-z])([A-Z])/g, '$1 $2');
      if (nm) names.add(nm);
    }
  }
  return [...names].slice(0, 8);
}

// ---------- PPTX / DOCX (JSZip) ----------
let zipLib;
function loadJszip() {
  zipLib ||= new Promise((resolve, reject) => {
    if (window.JSZip) return resolve(window.JSZip);
    const s = document.createElement('script');
    s.src = '/vendor/jszip.min.js';
    s.onload = () => resolve(window.JSZip);
    s.onerror = () => reject(new Error('Gagal memuat pembaca file.'));
    document.head.append(s);
  });
  return zipLib;
}

const xml = (s) => new DOMParser().parseFromString(s, 'application/xml');
const tags = (doc, name) => [...doc.getElementsByTagNameNS('*', name)];
const clean = (s) => s.replace(/\s+/g, ' ').trim();

function officeTheme(doc) {
  const colors = [];
  const scheme = tags(doc, 'clrScheme')[0];
  for (const el of scheme ? [...scheme.children] : []) {
    const c = el.firstElementChild;
    const hex = c?.getAttribute('val') && c.localName === 'srgbClr' ? c.getAttribute('val') : c?.getAttribute('lastClr');
    if (hex && /^[0-9a-f]{6}$/i.test(hex)) colors.push(`${el.localName}=#${hex.toUpperCase()}`);
  }
  const font = (n) => tags(doc, n)[0]?.getElementsByTagNameNS('*', 'latin')[0]?.getAttribute('typeface') || '';
  return { colors, major: font('majorFont'), minor: font('minorFont'), name: scheme?.getAttribute('name') || '' };
}

async function readOffice(file, kind) {
  const JSZip = await loadJszip();
  let zip;
  try {
    zip = await JSZip.loadAsync(file);
  } catch {
    throw new Error('File gagal dibuka (rusak atau dikunci password?).');
  }
  const root = kind === 'pptx' ? 'ppt' : 'word';
  const read = (p) => zip.file(p)?.async('string');

  const info = [];
  const themeXml = await read(`${root}/theme/theme1.xml`);
  const theme = themeXml ? officeTheme(xml(themeXml)) : null;
  if (theme?.colors.length) info.push(`Warna tema Office${theme.name ? ` "${theme.name}"` : ''}: ${theme.colors.join(', ')}.`);
  if (theme?.major || theme?.minor) info.push(`Font tema: judul ${theme.major || '-'}, isi ${theme.minor || '-'}.`);

  let count = 0;
  let text = '';
  if (kind === 'pptx') {
    const slides = Object.keys(zip.files)
      .filter((p) => /^ppt\/slides\/slide\d+\.xml$/.test(p))
      .sort((a, b) => parseInt(a.match(/\d+/)) - parseInt(b.match(/\d+/)));
    count = slides.length;
    // Teks per slide, per paragraf, supaya AI bisa menyalin isi aslinya.
    const per = [];
    for (const [i, p] of slides.slice(0, TEXT_PAGES).entries()) {
      const paras = tags(xml(await read(p)), 'p')
        .map((el) => clean(tags(el, 't').map((t) => t.textContent).join('')))
        .filter(Boolean);
      if (paras.length) per.push(`Slide ${i + 1}: ${paras.join(' / ').slice(0, PAGE_CHARS)}`);
    }
    if (per.length) info.push(`Teks per slide:\n${per.join('\n')}`);
    // Font & warna yang benar-benar dipakai di slide (selain bawaan tema), urut dari yang paling sering.
    const used = new Set();
    const hexCount = new Map();
    for (const p of slides.slice(0, 6)) {
      const doc = xml(await read(p));
      for (const el of tags(doc, 'latin')) {
        const tf = el.getAttribute('typeface');
        if (tf && !tf.startsWith('+')) used.add(tf);
      }
      for (const el of tags(doc, 'srgbClr')) {
        const v = el.getAttribute('val')?.toUpperCase();
        if (v && /^[0-9A-F]{6}$/.test(v)) hexCount.set(v, (hexCount.get(v) || 0) + 1);
      }
    }
    if (used.size) info.push(`Font dipakai di slide: ${[...used].slice(0, 6).join(', ')}.`);
    const top = [...hexCount].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([v]) => `#${v}`);
    if (top.length) info.push(`Warna dipakai langsung di slide (paling sering dulu): ${top.join(', ')}.`);
  } else {
    const body = await read('word/document.xml');
    if (body) text = tags(xml(body), 't').map((t) => t.textContent).join(' ');
  }
  text = clean(text);
  if (text) info.push(`Contoh teks: "${text.slice(0, 3000)}"`);

  // Gambar: thumbnail dokumen (kalau disimpan) + gambar terbesar di folder media.
  const pics = [];
  const thumb = zip.file(/^docProps\/thumbnail\.(jpe?g|png)$/i)[0];
  const media = zip
    .file(new RegExp(`^${root}/media/.+\\.(png|jpe?g|gif|webp|bmp)$`, 'i'))
    .sort((a, b) => (b._data?.uncompressedSize || 0) - (a._data?.uncompressedSize || 0));
  for (const f of [thumb, ...media].filter(Boolean)) {
    if (pics.length >= MAX_PAGES) break;
    try {
      const img = await loadImage(await f.async('blob'));
      if (Math.max(...sizeOf(img)) >= 120) pics.push(img);
    } catch {}
  }
  if (theme?.colors.length) pics.push(swatches(theme));
  if (!pics.length) throw new Error('Tidak ada gambar atau tema di file ini. Coba export slide jadi PDF/gambar.');

  const unit = kind === 'pptx' ? `${count} slide` : 'dokumen';
  info.unshift(
    `File ${kind.toUpperCase()} (${unit}). Gambar berisi ${thumb ? 'thumbnail dokumen, ' : ''}gambar dari dalam file` +
      `${theme?.colors.length ? ', dan kartu palet tema Office' : ''}` +
      `${kind === 'pptx' ? ' (bukan render tiap slide; tata letak tiap slide tebak dari teksnya)' : ''}. Warna & font tema di bawah adalah data asli dari file, utamakan.`,
  );
  return { image: contactSheet(pics), extracted: info.join('\n'), label: `${file.name}${count ? ` · ${count} slide` : ''}` };
}

// Kartu palet dari warna tema Office, dipakai sebagai "gambar" kalau file minim visual.
function swatches(theme) {
  const c = document.createElement('canvas');
  c.width = 1200;
  c.height = 675;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  const list = theme.colors.map((s) => s.split('='));
  const w = c.width / Math.max(list.length, 1);
  list.forEach(([name, hex], i) => {
    ctx.fillStyle = hex;
    ctx.fillRect(i * w, 0, w, 460);
    ctx.fillStyle = '#111';
    ctx.font = '600 20px sans-serif';
    ctx.fillText(name, i * w + 10, 495);
    ctx.font = '16px monospace';
    ctx.fillText(hex, i * w + 10, 520);
  });
  ctx.fillStyle = '#111';
  ctx.font = '600 34px sans-serif';
  ctx.fillText(`Judul: ${theme.major || '-'}   ·   Isi: ${theme.minor || '-'}`, 24, 610);
  return c;
}
