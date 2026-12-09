// Klien API kecil + util UI bersama.
import { themeVars, fontsUrl } from './preview.js';

export function toLogin(suspended) {
  const q = new URLSearchParams({ next: location.pathname + location.search });
  if (suspended) q.set('suspended', '1');
  location.href = `/login?${q}`;
}

async function req(method, url, body) {
  const r = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  if (r.status === 401 && !url.startsWith('/api/auth/')) {
    // Sesi habis / akun disuspend → ke halaman masuk, lalu kembali ke halaman ini.
    const d = await r.json().catch(() => ({}));
    toLogin(d.code === 'suspended');
    throw new Error(d.code === 'suspended' ? 'Akun kamu disuspend admin.' : 'Sesi habis, silakan masuk lagi.');
  }
  if (!r.ok) {
    let msg = `HTTP ${r.status}`;
    try {
      msg = (await r.json()).error || msg;
    } catch {}
    throw new Error(msg);
  }
  return r;
}

export const api = {
  meta: () => req('GET', '/api/meta').then((r) => r.json()),
  generate: (payload) => req('POST', '/api/generate', payload).then((r) => r.json()),
  list: () => req('GET', '/api/themes').then((r) => r.json()),
  get: (id) => req('GET', `/api/themes/${encodeURIComponent(id)}`).then((r) => r.json()),
  save: (theme, image) => req('POST', '/api/themes', { theme, image }).then((r) => r.json()),
  remove: (id) => req('DELETE', `/api/themes/${encodeURIComponent(id)}`).then((r) => r.json()),
  exportZip: (theme) => req('POST', '/api/export', { theme }).then((r) => r.blob()),
  exportPptx: (theme, canva = false) => req('POST', `/api/export/pptx${canva ? '?canva=1' : ''}`, { theme }).then((r) => r.blob()),
  canvaStatus: () => req('GET', '/api/canva/status').then((r) => r.json()),
  canvaImport: (theme) => req('POST', '/api/canva/import', { theme }).then((r) => r.json()),
  me: () => req('GET', '/api/me').then((r) => r.json()),
  register: (body) => req('POST', '/api/auth/register', body).then((r) => r.json()),
  login: (body) => req('POST', '/api/auth/login', body).then((r) => r.json()),
  forgotPassword: (email) => req('POST', '/api/auth/forgot-password', { email }).then((r) => r.json()),
  resetPassword: (token, password) => req('POST', '/api/auth/reset-password', { token, password }).then((r) => r.json()),
  logout: () => req('POST', '/api/auth/logout').then((r) => r.json()),
  updateAccount: (body) => req('POST', '/api/account', body).then((r) => r.json()),
  setAvatar: (image) => req('POST', '/api/account/avatar', { image }).then((r) => r.json()),
  removeAvatar: () => req('DELETE', '/api/account/avatar').then((r) => r.json()),
  usage: () => req('GET', '/api/usage').then((r) => r.json()),
  admin: {
    stats: () => req('GET', '/api/admin/stats').then((r) => r.json()),
    users: () => req('GET', '/api/admin/users').then((r) => r.json()),
    addUser: (body) => req('POST', '/api/admin/users', body).then((r) => r.json()),
    setRole: (id, role) => req('PATCH', `/api/admin/users/${encodeURIComponent(id)}`, { role }).then((r) => r.json()),
    updateUser: (id, body) => req('PATCH', `/api/admin/users/${encodeURIComponent(id)}`, body).then((r) => r.json()),
    removeUser: (id) => req('DELETE', `/api/admin/users/${encodeURIComponent(id)}`).then((r) => r.json()),
    themes: () => req('GET', '/api/admin/themes').then((r) => r.json()),
    setSample: (id, sample) => req('PATCH', `/api/admin/themes/${encodeURIComponent(id)}`, { sample }).then((r) => r.json()),
    removeTheme: (id) => req('DELETE', `/api/admin/themes/${encodeURIComponent(id)}`).then((r) => r.json()),
    settings: () => req('GET', '/api/admin/settings').then((r) => r.json()),
    saveSettings: (body) => req('POST', '/api/admin/settings', body).then((r) => r.json()),
    ai: () => req('GET', '/api/admin/ai').then((r) => r.json()),
    aiActive: (id) => req('POST', '/api/admin/ai/active', { id }).then((r) => r.json()),
    aiSave: (body) => req('POST', '/api/admin/ai/providers', body).then((r) => r.json()),
    aiKey: (id, apiKey) => req('PUT', `/api/admin/ai/providers/${encodeURIComponent(id)}/key`, { apiKey }).then((r) => r.json()),
    aiClearKey: (id) => req('DELETE', `/api/admin/ai/providers/${encodeURIComponent(id)}/key`).then((r) => r.json()),
    aiMasterKey: (password) => req('POST', '/api/admin/ai/master-key', { password }).then((r) => r.json()),
    aiRevealKey: (id) => req('GET', `/api/admin/ai/providers/${encodeURIComponent(id)}/key`).then((r) => r.json()),
    aiModels: (id) => req('GET', `/api/admin/ai/providers/${encodeURIComponent(id)}/models`).then((r) => r.json()),
    aiTest: (id, model) => req('POST', `/api/admin/ai/providers/${encodeURIComponent(id)}/test`, { model }).then((r) => r.json()),
  },
};

export function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

let toastEl, toastTimer;
export function toast(msg, isErr = false) {
  if (!toastEl) {
    toastEl = document.createElement('div');
    toastEl.className = 'toast';
    toastEl.setAttribute('role', 'status');
    document.body.append(toastEl);
  }
  toastEl.textContent = msg;
  toastEl.classList.toggle('err', isErr);
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), isErr ? 5000 : 2600);
}

// Pengganti confirm() bawaan browser: dialog bergaya app. Resolve true kalau user setuju.
const trashIcon =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>';
export function confirmBox({ title, text = '', ok = 'Hapus', cancel = 'Batal' }) {
  const d = document.createElement('dialog');
  d.className = 'cfm';
  d.innerHTML =
    `<form method="dialog"><span class="cfm-ico">${trashIcon}</span>` +
    `<h2></h2><p></p><div class="cfm-acts">` +
    `<button class="btn" value="no" type="submit"></button>` +
    `<button class="btn cfm-ok" value="ok" type="submit"></button></div></form>`;
  d.querySelector('h2').textContent = title;
  d.querySelector('p').textContent = text;
  d.querySelector('p').hidden = !text;
  d.querySelector('[value="no"]').textContent = cancel;
  d.querySelector('[value="ok"]').textContent = ok;
  document.body.append(d);
  return new Promise((resolve) => {
    let done = false;
    const finish = (yes) => {
      if (done) return;
      done = true;
      if (d.open) d.close();
      d.remove();
      resolve(yes);
    };
    // Tombol diputus langsung (tidak menunggu event 'close', yang bisa tertunda di tab latar).
    d.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault();
      finish(e.submitter?.value === 'ok');
    });
    d.addEventListener('close', () => finish(false)); // Esc
    d.addEventListener('click', (e) => e.target === d && finish(false));
    d.showModal();
    d.querySelector('[value="no"]').focus();
  });
}

const loadedFonts = new Set();
export function loadFonts(t) {
  const url = fontsUrl(t);
  if (loadedFonts.has(url)) return;
  loadedFonts.add(url);
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = url;
  document.head.append(l);
}

export function applyVars(el, t) {
  for (const [k, v] of Object.entries(themeVars(t))) el.style.setProperty(k, v);
  loadFonts(t);
}
