// Karakter "Warga Semut": semut 3D aisemut.org (ants.glb) dirender jadi WebP oleh _tools/ants/render.html.
// <img data-who="sari" data-face="smile"> di dalam .peep: berkedip acak,
// senyum + lompat saat disentuh, ganti ekspresi lewat face().
// Tambah data-body="full" untuk versi badan penuh (kaki + perut) dari /peeps/full/.
export const WHO = ['sari', 'dimas', 'rina', 'joko'];
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Pose cute, explaining, hectic memiringkan kepala dan menyembunyikan satu lengan; tampilkan pose tegak yang mirip.
const UPRIGHT = { cute: 'smileBig', explaining: 'smile', hectic: 'awe' };
const file = (f) => UPRIGHT[f] || f;
const src = (img, f) => `/peeps/${img.dataset.body ? 'full/' : ''}${img.dataset.who}-${file(f)}.webp`;
export const pick = (a) => a[Math.floor(Math.random() * a.length)];

function show(img, f) {
  img.dataset.face = f;
  img.src = src(img, f);
}

// Ganti ekspresi dari kode halaman. Mengalahkan ekspresi sementara saat disentuh.
export function face(img, f) {
  if (!img) return;
  delete img.dataset.base;
  show(img, f);
}

export function jump(img) {
  const p = img?.parentElement;
  if (!p || calm) return;
  p.classList.remove('jump');
  void p.offsetWidth;
  p.classList.add('jump');
}

// Ganti isi balon: kempis dulu, lalu muncul dengan teks baru.
export function say(el, txt, delay = 0) {
  if (!el) return;
  if (calm) { el.textContent = txt; el.classList.remove('off'); return; }
  el.classList.add('off');
  setTimeout(() => { el.textContent = txt; el.classList.remove('off'); }, delay + 220);
}

// Muat semua ekspresi semua tokoh supaya ganti wajah tidak berkedip putih.
const FACES = ['concerned', 'smileBig', 'awe', 'eyesClosed', 'smile'];
const dirs = document.querySelector('.peep img[data-body]') ? ['', 'full/'] : [''];
dirs.forEach((d) => WHO.forEach((w) => FACES.forEach((f) => { new Image().src = `/peeps/${d}${w}-${f}.webp`; })));

// Kedip acak untuk tokoh yang terlihat.
if (!calm) {
  setInterval(() => {
    const all = [...document.querySelectorAll('.peep img[data-who]')].filter(
      (i) => i.dataset.face !== 'eyesClosed' && i.getBoundingClientRect().height,
    );
    const img = pick(all);
    if (!img) return;
    img.src = src(img, 'eyesClosed');
    setTimeout(() => { img.src = src(img, img.dataset.face); }, 160);
  }, 1300);
}

// Disentuh: senyum lebar dan lompat; diklik: ekspresi kaget acak.
export function touchable(root = document) {
  root.querySelectorAll('.peep img[data-who]:not([data-touch])').forEach((img) => {
    img.dataset.touch = '1';
    const host = img.parentElement;
    host.style.cursor = 'pointer';
    host.addEventListener('mouseenter', () => { img.dataset.base = img.dataset.face; show(img, 'smileBig'); jump(img); });
    host.addEventListener('mouseleave', () => { if (img.dataset.base) show(img, img.dataset.base); delete img.dataset.base; });
    host.addEventListener('click', () => { show(img, pick(['awe', 'cute', 'hectic'])); jump(img); });
  });
}
touchable();
