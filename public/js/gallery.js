import { api, toast, download, applyVars, confirmBox } from './api.js';
import { PREVIEW_CSS, pageHtml, pageSize, formatOf, formatLabel, esc } from './preview.js';
import { face, jump } from './peeps.js';
import { mePromise } from './nav.js';

const $ = (s) => document.querySelector(s);
const style = document.createElement('style');
style.textContent = PREVIEW_CSS;
document.head.append(style);

let themes = [];
let filter = 'all';
const mineView = document.body.dataset.view === 'mine';

// Sampul tema sesuai rasionya, dimuat utuh di kotak 4:3.
function thumb(t) {
  const { w, h } = pageSize(t);
  const width = Math.min(100, (68 * w) / h);
  return `<div style="width:${width.toFixed(1)}%">${pageHtml(t, formatOf(t).pages[0], 1, 1)}</div>`;
}

function card(t, i = 0) {
  const sw = ['primary', 'secondary', 'accent', 'ink', 'bg', 'surface'].map((k) => `<i style="background:${t.colors[k]}"></i>`).join('');
  const id = encodeURIComponent(t.id);
  const date = t.updatedAt || t.createdAt;
  // Galeri: user memakai salinan template (?dup). Tema sendiri / admin: buka langsung.
  const open = mineView || t.editable ? `/app?id=${id}` : `/app?dup=${id}`;
  return `<article class="card g-card" data-id="${esc(t.id)}" style="--n:${Math.min(i, 12)}">
  <a class="g-thumb" href="${open}" aria-label="${mineView ? 'Buka' : 'Pakai'} ${esc(t.name)}">
    ${t.hasRef ? `<img class="g-ref" src="/api/themes/${id}/ref" alt="Referensi" loading="lazy">` : ''}
    <div class="g-preview">${thumb(t)}</div>
  </a>
  <div class="g-body">
    <h3>${esc(t.name)}${mineView && t.sample ? ' <span class="tag" style="vertical-align:middle">di galeri</span>' : ''}</h3>
    ${t.tagline ? `<p class="muted" style="margin:0;font-size:14px">${esc(t.tagline)}</p>` : ''}
    <div class="g-sw">${sw}</div>
    <div class="g-meta">
      ${mineView ? `<span>${t.source === 'reference' ? 'dari referensi' : 'dari brief'}</span>` : ''}
      <span>${t.slides?.length || formatOf(t).pages.length} halaman</span>
      <span>${esc(formatLabel(t))}</span>
      <span>${esc(t.fonts.display)}</span>
      ${date ? `<span>${new Date(date).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}</span>` : ''}
    </div>
    <div class="g-actions">
      ${mineView
        ? `<a class="btn btn-sm btn-dark" href="/app?id=${id}">Buka</a>`
        : `<a class="btn btn-sm btn-dark" href="/app?dup=${id}">Pakai template</a>${t.editable ? `<a class="btn btn-sm" href="/app?id=${id}">Edit</a>` : ''}`}
      <button class="btn btn-sm" data-act="pptx">PPTX</button>
      <button class="btn btn-sm" data-act="zip">Unduh zip</button>
      ${mineView ? `<a class="btn btn-sm" href="/app?dup=${id}">Duplikat</a>` : ''}
      ${t.editable ? `<button class="btn btn-sm" data-act="del" aria-label="Hapus ${esc(t.name)}">Hapus</button>` : ''}
    </div>
  </div>
</article>`;
}

function render() {
  const q = $('#q').value.trim().toLowerCase();
  const list = themes.filter((t) => {
    if (filter !== 'all' && (mineView ? t.source : formatOf(t).kind) !== filter) return false;
    if (!q) return true;
    return [t.name, t.tagline, t.description, t.fonts.display, t.fonts.body, ...t.mood].join(' ').toLowerCase().includes(q);
  });
  $('#grid').innerHTML = list.map(card).join('');
  list.forEach((t) => applyVars(document.querySelector(`[data-id="${CSS.escape(t.id)}"] .g-preview`), t));
  const none = list.length === 0;
  $('#empty').classList.toggle('hidden', !none);
  if (none && themes.length) {
    $('#emptyTitle').textContent = 'Tidak ketemu';
    $('#emptyText').textContent = 'Coba kata kunci atau filter lain.';
  }
  if (none) {
    const img = $('#emptyPeep');
    face(img, themes.length ? 'concerned' : mineView ? 'smileBig' : 'cute');
    jump(img);
  }
}

$('#q').addEventListener('input', render);
$('#filter').addEventListener('click', (e) => {
  const b = e.target.closest('.chip');
  if (!b) return;
  filter = b.dataset.f;
  document.querySelectorAll('#filter .chip').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  render();
});

$('#grid').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const id = b.closest('[data-id]').dataset.id;
  const t = themes.find((x) => x.id === id);
  if (b.dataset.act === 'zip' || b.dataset.act === 'pptx') {
    const kind = b.dataset.act;
    const r = await fetch(`/api/themes/${encodeURIComponent(id)}/${kind}`);
    if (!r.ok) return toast(`Gagal bikin ${kind}`, true);
    download(await r.blob(), kind === 'zip' ? `${id}-theme.zip` : `${id}-deck.pptx`);
  } else if (b.dataset.act === 'del') {
    const title = t.sample ? `Hapus template “${t.name}” dari galeri?` : `Hapus tema “${t.name}”?`;
    if (!(await confirmBox({ title, text: t.sample ? 'Template hilang untuk semua user. Tidak bisa dibatalkan.' : 'Tidak bisa dibatalkan.' }))) return;
    try {
      await api.remove(id);
      themes = themes.filter((x) => x.id !== id);
      render();
      toast('Tema dihapus');
    } catch (err) {
      toast(err.message, true);
    }
  }
});

(async () => {
  try {
    // Halaman "Tema saya" (/my) memakai skrip ini juga, tapi hanya menampilkan tema milik user.
    // Galeri (/gallery) hanya menampilkan template galeri buatan admin.
    const all = await api.list();
    themes = mineView ? all.filter((t) => t.mine) : all.filter((t) => t.sample);
  } catch (err) {
    toast(err.message, true);
  }
  render();
  // Admin: tombol "baru" di galeri membuat template galeri.
  const me = await mePromise.catch(() => null);
  if (!mineView && me?.user?.role === 'admin') {
    $('#newBtn').href = '/app?galeri=1';
    $('#newBtn').lastChild.textContent = 'Tambah template';
  }
})();
