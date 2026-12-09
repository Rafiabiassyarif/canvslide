// Nav bersama: tampilkan user + tombol keluar, atau Masuk/Daftar kalau belum login.
// Juga: tombol menu di layar kecil dan bayangan saat halaman di-scroll.
import { api, toast, toLogin } from './api.js';
import { esc } from './preview.js';

export const mePromise = api.me().catch(() => ({ user: null }));

// Cek sesi berkala (dan saat tab kembali aktif). Kalau admin men-suspend akun ini,
// halaman yang sedang terbuka langsung keluar ke /login.
mePromise.then(({ user }) => {
  if (!user) return;
  const check = async () => {
    try {
      const r = await fetch('/api/me', { cache: 'no-store' });
      if (!r.ok) return;
      const d = await r.json();
      if (!d.user) toLogin(d.ended === 'suspended');
    } catch {}
  };
  setInterval(check, 20000);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check());
});

const initials = (name) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');

const header = document.querySelector('.nav');
const bar = header?.querySelector('.container');
const links = header?.querySelector('.nav-links');

if (header && bar && links) {
  links.id ||= 'navLinks';
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'nav-toggle';
  toggle.setAttribute('aria-label', 'Buka menu');
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-controls', links.id);
  toggle.innerHTML = '<span></span>';
  bar.insertBefore(toggle, links);
  const setOpen = (open) => {
    header.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Tutup menu' : 'Buka menu');
  };
  toggle.addEventListener('click', () => setOpen(!header.classList.contains('open')));
  links.addEventListener('click', (e) => e.target.closest('a') && setOpen(false));
  document.addEventListener('click', (e) => !header.contains(e.target) && setOpen(false));
  document.addEventListener('keydown', (e) => e.key === 'Escape' && setOpen(false));

  const onScroll = () => header.classList.toggle('is-stuck', scrollY > 8);
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}

// Sidebar di halaman setelah login (builder, galeri, tema saya, akun, admin).
const side = document.querySelector('.side');

// Menu admin (sama dengan sidebar /admin) supaya admin melihat satu menu yang sama di semua halaman.
const ADMIN_ICONS = {
  build: '<path d="M12 3l2.4 5.6L20 11l-5.6 2.4L12 19l-2.4-5.6L4 11l5.6-2.4z"/>',
  gallery: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
};
const ADMIN_TABS = [
  ['users', 'Pengguna', '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c2 .7 3.2 2.5 3.5 5.2"/>'],
  ['themes', 'Tema', '<path d="M12 3a9 9 0 1 0 0 18c1.2 0 2-.8 2-1.9 0-.6-.3-1-.6-1.4-.3-.4-.5-.8-.5-1.3 0-1 .8-1.9 1.9-1.9H17a4 4 0 0 0 4-4c0-4.2-4-7.5-9-7.5z"/><circle cx="7.5" cy="11.5" r="1.2"/><circle cx="10.5" cy="7.5" r="1.2"/><circle cx="15.5" cy="8" r="1.2"/>'],
  ['usage', 'Pemakaian &amp; kuota', '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'],
  ['settings', 'Pengaturan', '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'],
];
const ADMIN_SHORT = { users: 'User', usage: 'Kuota', settings: 'Atur' };
const logoutIcon =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 17l-5-5 5-5"/><path d="M5 12h11"/></svg>';

async function logout() {
  try {
    await api.logout();
    try {
      sessionStorage.removeItem('cs:user');
    } catch {}
    location.href = '/';
  } catch (err) {
    toast(err.message, true);
  }
}

// Tab bar bawah untuk layar kecil (CSS menampilkannya ≤900px, menggantikan menu dropdown).
// Menu utama di tengah (Builder, atau Admin untuk admin) dibuat menonjol; sisanya dibagi kiri-kanan.
const userIcon =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>';

function buildTabbar(user) {
  const here = location.pathname;
  const links = [...side.querySelectorAll('.side-links a:not([hidden])')];
  const main = links.find((a) => a.getAttribute('href') === '/app') || links.find((a) => a.getAttribute('href') === '/admin') || links[0];
  const item = (href, icon, label) => {
    const a = document.createElement('a');
    a.href = href;
    a.innerHTML = `${icon}<span>${esc(label)}</span>`;
    const u = new URL(href, location.origin);
    // Tautan #tab (menu admin) aktif hanya kalau tab-nya yang sedang dibuka.
    if (here === u.pathname && (!u.hash || u.hash === (location.hash || '#users'))) a.setAttribute('aria-current', 'page');
    return a;
  };
  const label = (a) => a.dataset.short || a.textContent.trim();
  const rest = links.filter((a) => a !== main).map((a) => item(a.getAttribute('href'), a.querySelector('svg')?.outerHTML || '', label(a)));
  const ava = user.avatar ? `<i class="tb-ava"><img src="${esc(user.avatar)}" alt=""></i>` : userIcon;
  rest.push(item('/account', ava, 'Akun'));
  const out = document.createElement('button');
  out.type = 'button';
  out.innerHTML = `${logoutIcon}<span>Keluar</span>`;
  out.addEventListener('click', logout);
  rest.push(out);

  const center = item(main.getAttribute('href'), main.querySelector('svg')?.outerHTML || '', label(main));
  center.className = 'tb-main';
  const half = Math.ceil(rest.length / 2);
  const nav = document.createElement('nav');
  nav.className = 'tabbar';
  nav.setAttribute('aria-label', 'Menu bawah');
  nav.append(...rest.slice(0, half), center, ...rest.slice(half));
  document.body.append(nav);
  document.body.classList.add('has-tabbar');
}

// Halaman admin ganti tab lewat #hash: tandai tab aktif di tab bar bawah juga.
addEventListener('hashchange', () => {
  document.querySelectorAll('.tabbar > a').forEach((a) => {
    const u = new URL(a.href);
    if (!u.hash || u.pathname !== location.pathname) return;
    a.toggleAttribute('aria-current', u.hash === location.hash);
    if (u.hash === location.hash) a.setAttribute('aria-current', 'page');
  });
});

if (side) {
  const toggle = side.querySelector('.side-toggle');
  const setOpen = (open) => {
    side.classList.toggle('open', open);
    toggle?.setAttribute('aria-expanded', String(open));
    toggle?.setAttribute('aria-label', open ? 'Tutup menu' : 'Buka menu');
  };
  toggle?.addEventListener('click', () => setOpen(!side.classList.contains('open')));
  side.addEventListener('click', (e) => e.target.closest('.side-body a') && setOpen(false));
  document.addEventListener('click', (e) => !side.contains(e.target) && setOpen(false));
  document.addEventListener('keydown', (e) => e.key === 'Escape' && setOpen(false));

  const chip = document.createElement('a');
  chip.href = '/account';
  chip.className = 'side-user';
  if (location.pathname === '/account') chip.setAttribute('aria-current', 'page');
  chip.title = 'Profil & akun';
  // Dipanggil ulang lewat event 'cs:user' saat halaman profil menyimpan nama/foto baru.
  const renderChip = (user) => {
    const ava = user.avatar ? `<img src="${esc(user.avatar)}" alt="">` : esc(initials(user.name) || '?');
    chip.innerHTML =
      `<i aria-hidden="true">${ava}</i>` +
      `<span><b>${esc(user.name)}</b><small>${esc(user.email || '')}</small></span>` +
      (user.role === 'admin' ? '<em>Admin</em>' : '');
  };
  addEventListener('cs:user', (e) => e.detail && renderChip(e.detail));

  // Admin: menu sidebar SAMA di semua halaman (builder, galeri, akun, admin):
  //   Menu   → Buat template, Galeri
  //   Kelola → Pengguna, Tema, Pemakaian & kuota, Pengaturan (bagian /admin)
  const applyRole = (user) => {
    if (user.role !== 'admin' || side.dataset.adminMenu) return;
    side.dataset.adminMenu = '1';
    const body = side.querySelector('.side-body');
    const nav = side.querySelector('.side-links');
    if (!body || !nav) return;
    const onAdmin = location.pathname === '/admin';
    const here = location.pathname;
    const mk = (href, icon, label, extra = '') =>
      `<a href="${href}"${extra}${here === new URL(href, location.origin).pathname && !onAdmin ? ' aria-current="page"' : ''}>` +
      `<svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg><span>${label}</span></a>`;
    const mainLinks =
      mk('/app?galeri=1', ADMIN_ICONS.build, 'Buat template', ' data-short="Buat"') + mk('/gallery', ADMIN_ICONS.gallery, 'Galeri');
    if (onAdmin) {
      // Halaman admin sudah punya menu Kelola (#tab): tambahkan menu utama di atasnya.
      body.querySelector('.side-cap')?.insertAdjacentHTML(
        'beforebegin',
        `<p class="side-cap">Menu</p><nav class="side-links" aria-label="Menu utama">${mainLinks}</nav>`,
      );
    } else {
      nav.innerHTML = mainLinks;
      nav.insertAdjacentHTML(
        'afterend',
        `<p class="side-cap">Kelola</p><nav class="side-links" aria-label="Menu admin">` +
          ADMIN_TABS.map(([tab, label, icon]) => mk(`/admin#${tab}`, icon, label, ` data-tab-link="${tab}"`)).join('') +
          '</nav>',
      );
    }
    // Label pendek untuk tab bar bawah di layar kecil.
    side.querySelectorAll('.side-links a').forEach((a) => {
      const tab = a.dataset.tab || a.dataset.tabLink;
      if (ADMIN_SHORT[tab]) a.dataset.short = ADMIN_SHORT[tab];
    });
    side.querySelectorAll('.brand[href="/app"]').forEach((a) => (a.href = '/admin'));
  };
  // User dari halaman sebelumnya (sessionStorage): tab bar langsung dipasang tanpa menunggu /api/me,
  // supaya tidak "muncul belakangan" setiap pindah halaman.
  let cached = null;
  try {
    cached = JSON.parse(sessionStorage.getItem('cs:user') || 'null');
  } catch {}
  if (cached) {
    applyRole(cached);
    buildTabbar(cached);
  }

  mePromise.then(({ user }) => {
    try {
      if (user) sessionStorage.setItem('cs:user', JSON.stringify({ role: user.role, avatar: user.avatar || '' }));
      else sessionStorage.removeItem('cs:user');
    } catch {}
    if (!user) return;
    const same = cached && cached.role === user.role && (cached.avatar || '') === (user.avatar || '');
    if (!same) {
      // Cache beda / belum ada: susun ulang sesuai data terbaru.
      document.querySelector('.tabbar')?.remove();
      applyRole(user);
      buildTabbar(user);
    }
    const foot = side.querySelector('.side-foot');
    if (!foot) return;
    renderChip(user);
    const out = document.createElement('button');
    out.type = 'button';
    out.className = 'side-out';
    out.innerHTML = `${logoutIcon}<span>Keluar</span>`;
    out.addEventListener('click', logout);
    foot.append(chip, out);
  });
}

mePromise.then(({ user }) => {
  if (!links) return;
  const here = location.pathname;
  if (user) {
    links.querySelector('[data-guest]')?.remove();
    links.querySelectorAll('[data-user]').forEach((a) => (a.hidden = false));
    // Di landing, tombol "Mulai" jadi "Buka builder" untuk user yang sudah masuk.
    links.querySelectorAll('.btn[href="/app"]').forEach((a) => ((a.querySelector('span') || a).textContent = 'Buka builder'));
    // Tautan "Tema saya" untuk semua user, "Admin" hanya untuk admin. Disisipkan sebelum tombol (kalau ada).
    const extra = [['/my', 'Tema saya']];
    if (user.role === 'admin') extra.push(['/admin', 'Admin']);
    const before = links.querySelector('.btn');
    // Landing punya navbar sendiri (anchor section), jadi tidak ditambah di sana.
    for (const [href, label] of here === '/' ? [] : extra) {
      if (links.querySelector(`a[href="${href}"]`)) continue;
      const a = document.createElement('a');
      a.href = href;
      a.textContent = label;
      if (here === new URL(href, location.origin).pathname) a.setAttribute('aria-current', 'page');
      links.insertBefore(a, before);
    }
    const chip = document.createElement('a');
    chip.href = '/account';
    chip.className = 'user-chip';
    if (here === '/account') chip.setAttribute('aria-current', 'page');
    chip.title = `${user.name} — pengaturan akun`;
    chip.innerHTML = `<i aria-hidden="true">${esc(initials(user.name) || '?')}</i><span>${esc(user.name.split(' ')[0])}</span>`;
    const out = document.createElement('button');
    out.className = 'nav-out';
    out.type = 'button';
    out.title = 'Keluar';
    out.innerHTML = `${logoutIcon}<span>Keluar</span>`;
    out.addEventListener('click', logout);
    links.append(chip, out);
  } else {
    // Tamu: tombol menuju builder diarahkan ke daftar dulu.
    document.querySelectorAll('a[href^="/app"]').forEach((a) => {
      a.href = `/register?next=${encodeURIComponent(a.getAttribute('href'))}`;
    });
    // Galeri butuh login: sembunyikan dari navbar tamu daripada lempar ke halaman masuk.
    links.querySelectorAll('a[href="/gallery"]').forEach((a) => a.remove());
    links.querySelector('[data-guest]')?.remove();
    // Landing cukup satu ajakan (tombol Mulai), jadi link Masuk tidak dipasang di sana.
    if (!/^\/(login|register)?$/.test(here)) {
      const login = document.createElement('a');
      login.href = '/login';
      login.textContent = 'Masuk';
      const last = links.lastElementChild;
      links.insertBefore(login, last?.classList.contains('btn') ? last : null);
    }
  }
});
