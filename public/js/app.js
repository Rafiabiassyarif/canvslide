import { api, toast, download, applyVars } from './api.js';
import { PREVIEW_CSS, deckHtml, pageSize, formatLabel, esc } from './preview.js';
import { normalizeTheme, skillMd, slugify, KINDS, RATIOS, PAGES, TITLE_STYLES, PANELS, KIND_RATIO } from './theme.js';
import { ACCEPT, kindOf, readReference } from './refile.js';
import { mePromise } from './nav.js';

// Admin memakai builder khusus untuk template galeri: semua yang disimpan admin masuk galeri.
const isAdmin = (await mePromise.catch(() => null))?.user?.role === 'admin';
if (isAdmin) document.getElementById('saveBtn').textContent = 'Simpan ke galeri';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

const style = document.createElement('style');
style.textContent = PREVIEW_CSS;
document.head.append(style);

const MOODS = ['ceria', 'bold', 'minimalis', 'elegan', 'playful', 'hangat', 'retro', 'futuristik', 'natural', 'mewah', 'lucu', 'profesional', 'edgy', 'kalem'];
const COLOR_LABEL = { primary: 'Utama', secondary: 'Kedua', accent: 'Aksen', ink: 'Tinta', bg: 'Latar', surface: 'Kartu', muted: 'Redup' };
const DECOR_LABEL = { swoosh: 'Swoosh', plus: 'Plus +', star4: 'Bintang 4', circle: 'Lingkaran', squiggle: 'Zig-zag', sparkle: 'Kilau', blob: 'Blob', arrow: 'Panah' };
const ENTER_LABEL = { 'pop-bounce': 'Pop + bounce', 'slide-up': 'Slide naik', fade: 'Fade', zoom: 'Zoom', drop: 'Jatuh + pantul' };
const PATTERN_LABEL = { dots: 'Titik', grid: 'Grid', lines: 'Garis', none: 'Polos' };

const state = {
  mode: 'reference',
  image: null, // dataURL hasil kompres (belum disimpan)
  theme: null,
  meta: null,
  dirty: false,
  moods: new Set(),
};

// ---------- helpers path ----------
const getPath = (o, p) => p.split('.').reduce((a, k) => a?.[k], o);
function setPath(o, p, v) {
  const ks = p.split('.');
  const last = ks.pop();
  ks.reduce((a, k) => (a[k] ??= {}), o)[last] = v;
}

// ---------- tabs ----------
$$('.tab').forEach((b) =>
  b.addEventListener('click', () => {
    state.mode = b.dataset.mode;
    $$('.tab').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    $$('.tab-body').forEach((x) => x.classList.toggle('hidden', x.dataset.for !== state.mode));
  }),
);

// ---------- langkah: 1 Buat tema / 2 Atur detail ----------
// Form panjang dibagi: hanya satu kartu tampil. Langkah 2 aktif setelah ada tema.
// Layar sempit: "Preview" jadi langkah 3 (form dan preview tidak ditumpuk).
const narrow = matchMedia('(max-width: 900px)');
let lastFormStep = 'make';
function goStep(step) {
  if (step === 'preview' && !narrow.matches) step = lastFormStep;
  if (step !== 'preview') lastFormStep = step;
  $$('.step').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.step === step)));
  $$('[data-step-body]').forEach((x) => x.classList.toggle('hidden', x.dataset.stepBody !== step));
  $('.builder').dataset.view = step === 'preview' ? 'preview' : 'form';
  if (step === 'preview') $('.step-pv').classList.remove('ping');
}
$$('.step').forEach((b) =>
  b.addEventListener('click', () => {
    goStep(b.dataset.step);
    // Ganti tampilan di layar sempit: mulai dari atas kartunya, bukan di tengah halaman.
    if (narrow.matches) {
      const top = $('.builder').getBoundingClientRect().top + scrollY - 80;
      if (scrollY > top) scrollTo({ top, behavior: 'instant' });
    }
  }),
);
// Kembali ke layar lebar saat sedang di Preview: tampilkan lagi form terakhir.
narrow.addEventListener('change', () => narrow.matches || $('.builder').dataset.view !== 'preview' || goStep(lastFormStep));

// Lembar "Unduh & lainnya" (layar sempit) ditutup setelah salah satu tombolnya diklik.
$('#actMore').addEventListener('click', (e) => {
  if (e.target.closest('button') && $('#actMore').matches(':popover-open')) $('#actMore').hidePopover();
});

// Editor dibagi per bagian (Dasar, Warna, Font, ...), bukan satu daftar panjang.
$$('.etab').forEach((b) =>
  b.addEventListener('click', () => {
    $$('.etab').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    $$('.esec').forEach((x) => x.classList.toggle('hidden', x.dataset.sec !== b.dataset.sec));
  }),
);

// ---------- upload ----------
const drop = $('#drop');
const fileInput = $('#file');
fileInput.accept = ACCEPT;
fileInput.addEventListener('change', () => fileInput.files[0] && readImage(fileInput.files[0]));
['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => (e.preventDefault(), drop.classList.add('over'))));
['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, () => drop.classList.remove('over')));
drop.addEventListener('drop', (e) => {
  e.preventDefault();
  const f = e.dataTransfer.files[0];
  if (f) readImage(f);
});
window.addEventListener('paste', (e) => {
  const f = [...(e.clipboardData?.files || [])].find((x) => kindOf(x));
  if (f) {
    $('.tab[data-mode="reference"]').click();
    readImage(f);
  }
});

// Gambar, PDF, PPTX/POTX, atau DOCX: diubah di browser jadi satu gambar + info teks (lihat refile.js).
let readSeq = 0;
async function readImage(file) {
  const seq = ++readSeq;
  const hint = $('#dropHint');
  drop.classList.add('loading');
  hint.dataset.prev ??= hint.innerHTML;
  hint.innerHTML = `<b>Membaca file…</b><br><span class="muted">${esc(file.name)}</span>`;
  try {
    const ref = await readReference(file);
    if (seq !== readSeq) return;
    state.image = ref.image;
    state.extracted = ref.extracted;
    showRef(state.image, ref.label);
  } catch (err) {
    if (seq === readSeq) toast(err.message || 'File gagal dibaca.', true);
  } finally {
    if (seq === readSeq) {
      drop.classList.remove('loading');
      hint.innerHTML = hint.dataset.prev;
      fileInput.value = '';
    }
  }
}

function showRef(src, label = '') {
  const img = $('#refImg');
  img.src = src;
  img.classList.remove('hidden');
  drop.classList.add('has-img');
  const cap = $('#refLabel');
  cap.textContent = label || '';
  cap.classList.toggle('hidden', !label);
}

// Tombol di pojok kotak referensi. Di dalam <label>, jadi klik ditahan supaya tidak
// ikut membuka pemilih file (kecuali memang "Ganti").
function clearRef() {
  readSeq++; // batalkan pembacaan file yang mungkin masih berjalan
  state.image = null;
  state.extracted = '';
  const img = $('#refImg');
  img.removeAttribute('src');
  img.classList.add('hidden');
  drop.classList.remove('has-img', 'loading');
  const hint = $('#dropHint');
  if (hint.dataset.prev) hint.innerHTML = hint.dataset.prev;
  $('#refLabel').classList.add('hidden');
  fileInput.value = '';
}
$('#refSwap').addEventListener('click', (e) => {
  e.preventDefault();
  e.stopPropagation();
  fileInput.click();
});
$('#refDel').addEventListener('click', (e) => {
  e.preventDefault();
  e.stopPropagation();
  clearRef();
  toast('File referensi dihapus');
});

// ---------- form "bikin sendiri" ----------
const moodBox = $('#moodChips');
moodBox.innerHTML = MOODS.map((m) => `<button type="button" class="chip" aria-pressed="false" data-m="${m}">${m}</button>`).join('');
moodBox.addEventListener('click', (e) => {
  const b = e.target.closest('.chip');
  if (!b) return;
  const on = b.getAttribute('aria-pressed') !== 'true';
  b.setAttribute('aria-pressed', String(on));
  on ? state.moods.add(b.dataset.m) : state.moods.delete(b.dataset.m);
});
$('#pColor').addEventListener('input', () => ($('#pUseColor').checked = true));
$('#pKind').innerHTML = Object.entries(KINDS)
  .map(([k, label]) => `<option value="${k}">${label} (${KIND_RATIO[k]})</option>`)
  .join('');

// ---------- generate ----------
const loading = $('#loading');
const LOADING_LINES = ['AI lagi ngeracik tema…', 'Nyomot warna dari referensi…', 'Milih font yang pas…', 'Nulis aturan SKILL.md…'];

$('#genBtn').addEventListener('click', async () => {
  const payload = { mode: state.mode, model: $('#model').value };
  if (state.mode === 'reference') {
    if (!state.image) return toast('Upload file referensi dulu ya (gambar, PDF, atau PPTX).', true);
    payload.image = state.image;
    payload.fields = { name: $('#refName').value.trim(), notes: $('#refNotes').value.trim(), extracted: state.extracted || '' };
  } else {
    payload.fields = {
      name: $('#pName').value.trim(),
      mood: [...state.moods],
      primary: $('#pUseColor').checked ? $('#pColor').value : '',
      audience: $('#pAudience').value.trim(),
      description: $('#pDesc').value.trim(),
      kind: $('#pKind').value,
    };
    if (!payload.fields.name && !payload.fields.description && !payload.fields.mood.length)
      return toast('Isi nama, mood, atau deskripsi dulu.', true);
  }
  $('#genBtn').disabled = true;
  loading.classList.remove('hidden');
  let i = 0;
  const tick = setInterval(() => ($('#loadingText').textContent = LOADING_LINES[++i % LOADING_LINES.length]), 2600);
  try {
    const { theme, usage, ms, quota } = await api.generate(payload);
    // Tema hasil generate = tema baru (belum ada id).
    delete theme.id;
    setTheme(theme, { pop: true, dirty: true });
    $('#genInfo').textContent = `Selesai ${(ms / 1000).toFixed(1)} dtk · ${theme.model}${usage ? ` · ${usage.input_tokens + usage.output_tokens} token` : ''}${quota?.limit != null ? ` · sisa jatah ${quota.remaining}/${quota.limit}` : ''}`;
    history.replaceState(null, '', '/app');
    toast('Tema jadi! Atur detailnya di langkah 2, lalu simpan.');
  } catch (err) {
    toast(err.message, true);
  } finally {
    clearInterval(tick);
    loading.classList.add('hidden');
    $('#genBtn').disabled = false;
  }
});

// ---------- editor ----------
const editor = $('#editor');

function fillSelect(sel, opts, labels = {}) {
  sel.innerHTML = opts.map((o) => `<option value="${esc(o)}">${esc(labels[o] || o)}</option>`).join('');
}

function ensureOption(sel, v) {
  if (v && ![...sel.options].some((o) => o.value === v)) sel.add(new Option(v, v));
}

function buildEditor(meta) {
  const allFonts = [...new Set([...meta.fonts.display, ...meta.fonts.body])].sort();
  fillSelect($('#fDisplay'), allFonts);
  fillSelect($('#fBody'), allFonts);
  fillSelect($('#fPattern'), meta.patterns, PATTERN_LABEL);
  fillSelect($('#fEnter'), meta.enter, ENTER_LABEL);
  fillSelect($('#fKind'), Object.keys(KINDS), KINDS);
  fillSelect($('#fRatio'), Object.keys(RATIOS));
  fillSelect($('#fTitle'), Object.keys(TITLE_STYLES), TITLE_STYLES);
  fillSelect($('#fPanel'), Object.keys(PANELS), PANELS);
  $('#decorChips').innerHTML = meta.decor
    .map((d) => `<button type="button" class="chip" aria-pressed="false" data-d="${d}">${DECOR_LABEL[d] || d}</button>`)
    .join('');
  $('#colors').innerHTML = Object.keys(COLOR_LABEL)
    .map(
      (k) =>
        `<label class="color-item"><input type="color" data-k="colors.${k}"><span><b>${COLOR_LABEL[k]}</b><code data-hex="${k}"></code></span></label>`,
    )
    .join('');
}

function syncEditor() {
  const t = state.theme;
  editor.inert = !t;
  $('.step[data-step="edit"]').disabled = !t;
  $('#editorHint').textContent = t ? (t.id ? `Tersimpan sebagai “${t.id}”` : 'Belum disimpan') : 'Generate dulu, atau pakai template dari galeri.';
  if (!t) return;
  ensureOption($('#fDisplay'), t.fonts.display);
  ensureOption($('#fBody'), t.fonts.body);
  $$('[data-k]', editor).forEach((el) => {
    const v = getPath(t, el.dataset.k);
    if (el.hasAttribute('data-list')) el.value = (v || []).join('\n');
    else el.value = v ?? '';
  });
  $$('[data-o]', editor).forEach((o) => (o.textContent = getPath(t, o.dataset.o)));
  $$('[data-hex]', editor).forEach((c) => (c.textContent = t.colors[c.dataset.hex]));
  $$('#decorChips .chip').forEach((b) => b.setAttribute('aria-pressed', String(t.decor.includes(b.dataset.d))));
  renderPageChips();
}

// Chip jenis halaman: jumlah halaman per jenis tampil di chip. Klik jenis baru = tambah
// halaman di akhir; klik jenis yang sudah ada = buang halaman terakhir jenis itu.
function themeSlides() {
  const t = state.theme;
  if (!t.slides?.length) t.slides = (t.format.pages || []).map((type) => ({ type }));
  return t.slides;
}

function renderPageChips() {
  const slides = state.theme ? themeSlides() : [];
  $('#pageChips').innerHTML = Object.entries(PAGES)
    .map(([k, label]) => {
      const n = slides.filter((s) => s.type === k).length;
      return `<button type="button" class="chip" aria-pressed="${n > 0}" data-p="${k}">${label}${n > 1 ? ` ×${n}` : ''}</button>`;
    })
    .join('');
}

$('#pageChips').addEventListener('click', (e) => {
  const b = e.target.closest('.chip');
  if (!b || !state.theme) return;
  const p = b.dataset.p;
  const slides = themeSlides();
  const last = slides.map((s) => s.type).lastIndexOf(p);
  if (last >= 0) {
    if (slides.length <= 1) return toast('Minimal 1 halaman.', true);
    slides.splice(last, 1);
  } else {
    if (slides.length >= 15) return toast('Maksimal 15 halaman.', true);
    slides.push({ type: p });
  }
  state.theme.format.pages = slides.map((s) => s.type);
  renderPageChips();
  markDirty();
  scheduleRender();
});

editor.addEventListener('input', (e) => {
  const el = e.target.closest('[data-k]');
  if (!el || !state.theme) return;
  let v = el.value;
  if (el.hasAttribute('data-num')) v = Number(v);
  if (el.hasAttribute('data-list')) v = v.split('\n').map((s) => s.trim()).filter(Boolean);
  if (el.type === 'color') v = v.toUpperCase();
  setPath(state.theme, el.dataset.k, v);
  // Ganti jenis = rasio ikut bawaan jenis itu.
  if (el.dataset.k === 'format.kind') {
    state.theme.format.ratio = KIND_RATIO[v];
    $('#fRatio').value = KIND_RATIO[v];
  }
  const o = $(`[data-o="${el.dataset.k}"]`, editor);
  if (o) o.textContent = v;
  if (el.dataset.k.startsWith('colors.')) $(`[data-hex="${el.dataset.k.slice(7)}"]`).textContent = v;
  markDirty();
  scheduleRender();
});

$('#decorChips').addEventListener('click', (e) => {
  const b = e.target.closest('.chip');
  if (!b || !state.theme) return;
  const d = b.dataset.d;
  const on = !state.theme.decor.includes(d);
  state.theme.decor = on ? [...state.theme.decor, d] : state.theme.decor.filter((x) => x !== d);
  b.setAttribute('aria-pressed', String(on));
  markDirty();
  scheduleRender();
});

function markDirty() {
  state.dirty = true;
  $('#editorHint').textContent = state.theme.id ? 'Ada perubahan belum disimpan' : 'Belum disimpan';
}

// ---------- preview ----------
let raf = 0;
let rafTimer = 0;
// rAF bisa ditahan browser (tab/panel di latar), jadi ada setTimeout cadangan; yang duluan jalan.
function scheduleRender(pop = false) {
  cancelAnimationFrame(raf);
  clearTimeout(rafTimer);
  const run = () => {
    cancelAnimationFrame(raf);
    clearTimeout(rafTimer);
    render(pop);
  };
  raf = requestAnimationFrame(run);
  rafTimer = setTimeout(run, 60);
}

function render(pop = false) {
  const t = state.theme && normalizeTheme(state.theme);
  $('#stageEmpty').classList.toggle('hidden', !!t);
  $('#stageGrid').classList.toggle('hidden', !t);
  ['#saveBtn', '#zipBtn', '#pptxBtn', '#canvaBtn', '#skillBtn', '#moreBtn'].forEach((s) => ($(s).disabled = !t));
  $('.step-pv').disabled = !t;
  $('.builder').classList.toggle('has-theme', !!t);
  // Tanda kecil di tab Preview: ada perubahan yang belum dilihat.
  if (t && narrow.matches && $('.builder').dataset.view !== 'preview') $('.step-pv').classList.add('ping');
  if (!t) return;
  const grid = $('#stageGrid');
  applyVars(grid, t);
  const deck = $('#pvDeck');
  deck.className = `deck deck-${pageSize(t).orient}`;
  deck.innerHTML = deckHtml(t, (html, p, i) => `<figure style="--i:${i}">${html}<figcaption>${i + 1}. ${PAGES[p] || p}</figcaption></figure>`);
  renderSwatches(t);
  $('#pvName').textContent = t.name;
  $('#pvMeta').textContent = `${formatLabel(t)} · ${t.fonts.display} + ${t.fonts.body}${t.mood.length ? ' · ' + t.mood.join(', ') : ''}`;
  $('#pvMeta').title = $('#pvMeta').textContent; // teks bisa terpotong (…) di layar sempit
  if (pop) {
    grid.classList.remove('pop');
    void grid.offsetWidth;
    grid.classList.add('pop');
  }
}

// Kartu warna di preview: klik kotak warna = ganti warna (preview + editor ikut), klik kode = salin.
// Isi diperbarui di tempat (bukan dibangun ulang) supaya color picker yang sedang terbuka tidak tertutup.
function renderSwatches(t) {
  const box = $('#pvSwatches');
  const keys = Object.keys(t.colors);
  if (box.dataset.keys !== keys.join()) {
    box.dataset.keys = keys.join();
    box.innerHTML = keys
      .map(
        (k) =>
          `<label class="sw" title="Klik untuk ganti warna ${COLOR_LABEL[k]}"><i data-sw-i="${k}"><input type="color" data-sw="${k}" aria-label="Ganti warna ${COLOR_LABEL[k]}"></i><b>${COLOR_LABEL[k]}</b><code data-copy title="Salin kode warna"></code></label>`,
      )
      .join('');
  }
  keys.forEach((k) => {
    const v = t.colors[k];
    const inp = $(`[data-sw="${k}"]`, box);
    if (document.activeElement !== inp) inp.value = v.toLowerCase();
    $(`[data-sw-i="${k}"]`, box).style.background = v;
    inp.closest('.sw').querySelector('code').textContent = v;
  });
}

$('#pvSwatches').addEventListener('input', (e) => {
  const inp = e.target.closest('[data-sw]');
  if (!inp || !state.theme) return;
  const k = inp.dataset.sw;
  const v = inp.value.toUpperCase();
  state.theme.colors[k] = v;
  const ed = $(`[data-k="colors.${k}"]`, editor);
  if (ed) ed.value = inp.value;
  const hex = $(`[data-hex="${k}"]`, editor);
  if (hex) hex.textContent = v;
  markDirty();
  scheduleRender();
});

$('#pvSwatches').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-copy]');
  if (!b) return;
  e.preventDefault(); // jangan buka color picker saat menyalin
  b.dataset.copy = b.textContent;
  try {
    await navigator.clipboard.writeText(b.dataset.copy);
    toast(`${b.dataset.copy} disalin`);
  } catch {
    toast(b.dataset.copy);
  }
});

function setTheme(t, { pop = false, dirty = false } = {}) {
  const first = !state.theme;
  state.theme = normalizeTheme(t);
  if (t.id) state.theme.id = t.id;
  state.dirty = dirty;
  syncEditor();
  render(pop);
  // Tema pertama / hasil generate baru: langsung ke langkah 2 (layar sempit: lihat preview-nya dulu).
  if (pop && narrow.matches) {
    lastFormStep = 'edit';
    goStep('preview');
  } else if (first || pop) goStep('edit');
}

// ---------- aksi ----------
$('#saveBtn').addEventListener('click', async () => {
  if (!state.theme) return;
  $('#saveBtn').disabled = true;
  try {
    const saved = await api.save(state.theme, state.image);
    state.image = null;
    state.extracted = '';
    setTheme(saved);
    history.replaceState(null, '', `/app?id=${encodeURIComponent(saved.id)}`);
    toast(isAdmin ? 'Tersimpan di galeri template' : 'Tersimpan di Tema saya');
  } catch (err) {
    toast(err.message, true);
  } finally {
    $('#saveBtn').disabled = false;
  }
});

// Deck PPTX baru bergaya tema (bukan salinan file referensi).
async function downloadPptx(btn, canva = false) {
  const t = state.theme;
  const name = `${t.id || slugify(t.name)}-${canva ? 'canva' : 'deck'}.pptx`;
  btn.disabled = true;
  try {
    if (t.id && !state.dirty) {
      const r = await fetch(`/api/themes/${encodeURIComponent(t.id)}/pptx${canva ? '?canva=1' : ''}`);
      if (!r.ok) throw new Error('Gagal bikin PPTX');
      download(await r.blob(), name);
    } else {
      download(await api.exportPptx(t, canva), name);
    }
    return name;
  } catch (err) {
    toast(err.message, true);
    return null;
  } finally {
    btn.disabled = false;
  }
}

$('#pptxBtn').addEventListener('click', () => state.theme && downloadPptx($('#pptxBtn')));

// Canva belum bisa diisi langsung dari sini (perlu app Canva Connect sendiri), jadi:
// unduh PPTX versi Canva, buka Canva, lalu user upload file-nya (drag ke beranda / Upload).
// Kalau server punya integrasi Canva Connect: impor langsung ke akun Canva user lalu buka desainnya.
// Tab dibuka duluan (sebelum await) supaya tidak diblokir popup blocker.
async function canvaStatus() {
  try {
    return await api.canvaStatus();
  } catch {
    return { ready: false, connected: false };
  }
}

async function manualCanva(tab) {
  const name = await downloadPptx($('#canvaBtn'), true);
  if (!name) return tab?.close();
  if (tab) {
    tab.opener = null;
    tab.location.href = 'https://www.canva.com/';
  }
  toast(`${name} terunduh. Di Canva: seret file ke beranda, atau klik Upload lalu pilih file itu.`);
}

$('#canvaBtn').addEventListener('click', async () => {
  if (!state.theme) return;
  const btn = $('#canvaBtn');
  const tab = window.open('about:blank', '_blank');
  const st = await canvaStatus();
  if (!st.ready) return manualCanva(tab);
  if (!st.connected) {
    // Login Canva di tab itu; setelah selesai tab menutup sendiri, user klik tombol ini lagi.
    const next = location.pathname + location.search;
    if (!tab) return toast('Browser memblokir tab baru. Izinkan pop-up untuk situs ini lalu coba lagi.', true);
    tab.location.href = `/canva/connect?next=${encodeURIComponent(next)}`;
    toast('Masuk ke Canva dan izinkan CanvSlide, lalu klik "Buka di Canva" lagi.');
    return;
  }
  btn.disabled = true;
  const label = btn.textContent;
  btn.textContent = 'Mengirim ke Canva…';
  if (tab) tab.document.body.textContent = 'Mengirim desain ke Canva, tunggu sebentar…';
  try {
    const { url, designs } = await api.canvaImport(state.theme);
    if (tab) {
      tab.opener = null;
      tab.location.href = url;
    } else {
      window.open(url, '_blank', 'noopener');
    }
    toast(designs > 1 ? `Terbuka di Canva (dipecah jadi ${designs} desain, cek Projects).` : 'Desain terbuka di Canva.');
  } catch (err) {
    tab?.close();
    toast(err.message, true);
  } finally {
    btn.disabled = !state.theme;
    btn.textContent = label;
  }
});

$('#zipBtn').addEventListener('click', async () => {
  if (!state.theme) return;
  try {
    const t = state.theme;
    const name = `${t.id || slugify(t.name)}-theme.zip`;
    if (t.id && !state.dirty) {
      const r = await fetch(`/api/themes/${encodeURIComponent(t.id)}/zip`);
      if (!r.ok) throw new Error('Gagal bikin zip');
      download(await r.blob(), name);
    } else {
      download(await api.exportZip(t), name);
    }
  } catch (err) {
    toast(err.message, true);
  }
});

const modal = $('#skillModal');
$('#skillBtn').addEventListener('click', () => {
  if (!state.theme) return;
  $('#skillText').textContent = skillMd(normalizeTheme(state.theme));
  modal.showModal();
});
$('#closeSkill').addEventListener('click', () => modal.close());
modal.addEventListener('click', (e) => e.target === modal && modal.close());
$('#copySkill').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('#skillText').textContent);
    toast('SKILL.md disalin');
  } catch {
    toast('Gagal menyalin', true);
  }
});

// Tanpa dialog "Leave site?": tema yang belum disimpan dititip di sessionStorage saat pindah
// halaman, lalu dipulihkan waktu URL builder yang sama dibuka lagi di tab ini.
const DRAFT_KEY = 'cs:draft:builder';
window.addEventListener('pagehide', () => {
  try {
    if (state.dirty && state.theme) {
      const draft = { at: location.pathname + location.search, theme: state.theme, image: state.image };
      try {
        sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
      } catch {
        // Gambar referensi terlalu besar untuk sessionStorage: titip temanya saja.
        sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ ...draft, image: null }));
      }
    } else sessionStorage.removeItem(DRAFT_KEY);
  } catch {}
});
function takeDraft() {
  try {
    const d = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || 'null');
    sessionStorage.removeItem(DRAFT_KEY);
    return d && d.at === location.pathname + location.search && d.theme ? d : null;
  } catch {
    return null;
  }
}

// ---------- init ----------
(async function init() {
  try {
    state.meta = await api.meta();
  } catch (err) {
    return toast('Server tidak bisa dihubungi: ' + err.message, true);
  }
  const sel = $('#model');
  fillSelect(sel, state.meta.models);
  sel.value = state.meta.defaultModel;
  if (!state.meta.aiReady) {
    $('#genBtn').disabled = true;
    $('#genInfo').textContent = 'Penyedia AI belum diatur admin — generate dimatikan.';
  }
  buildEditor(state.meta);

  const params = new URLSearchParams(location.search);
  const id = params.get('id');
  const dup = params.get('dup');
  const draft = takeDraft();
  if (draft) {
    state.image = draft.image || null;
    if (state.image) showRef(state.image);
    setTheme(draft.theme, { dirty: true });
    toast('Perubahan yang belum disimpan dikembalikan.');
  } else if (id || dup) {
    try {
      const t = await api.get(id || dup);
      if (dup) {
        delete t.id;
        // Pakai template galeri: nama tetap; duplikat tema sendiri (atau admin menggandakan template): tandai salinan.
        if (!t.sample || isAdmin) t.name = `${t.name} (salinan)`;
        setTheme(t, { dirty: true });
        if (t.sample && !isAdmin) toast('Template dipakai — ganti isinya, lalu simpan jadi milikmu.');
      } else {
        setTheme(t);
        if (t.mine === false && !t.editable) toast('Template galeri — kalau disimpan, jadi salinan milikmu.');
        if (t.hasRef) {
          showRef(`/api/themes/${encodeURIComponent(t.id)}/ref`);
        }
      }
    } catch (err) {
      toast(err.message, true);
    }
  }
  if (params.get('mode') === 'prompt') $('.tab[data-mode="prompt"]').click();
  if (isAdmin && params.has('galeri') && !id && !dup) toast('Mode template galeri: yang kamu simpan langsung masuk galeri.');
  syncEditor();
  render(true);
})();
