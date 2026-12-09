// Akun & sesi: password scrypt, token sesi acak di cookie httpOnly (yang disimpan hanya hash-nya).
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import path from 'node:path';
import { jsonFile, DATA_DIR } from './db.js';
import { getSettings } from './settings.js';

const scrypt = promisify(crypto.scrypt);
const users = jsonFile('users.json', { users: [] });
const sessions = jsonFile('sessions.json', { sessions: {} });
const usage = jsonFile('usage.json', { date: '', counts: {}, history: {} });
const passwordResets = jsonFile('password-resets.json', { tokens: {} });

export const COOKIE = 'cs_session';
const SESSION_DAYS = 30;
const SESSION_MS = SESSION_DAYS * 24 * 60 * 60 * 1000;
const RESET_MS = 60 * 60 * 1000;

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// ---------- password ----------
export async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const hash = await scrypt(pw, salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export async function verifyPassword(pw, stored) {
  const [algo, saltHex, hashHex] = String(stored || '').split('$');
  if (algo !== 'scrypt' || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = await scrypt(pw, Buffer.from(saltHex, 'hex'), expected.length);
  return crypto.timingSafeEqual(actual, expected);
}

// Dipakai saat email tidak ada, supaya waktu respons tidak membocorkan email terdaftar.
const DUMMY_HASH = await hashPassword(crypto.randomBytes(12).toString('hex'));

// ---------- validasi ----------
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const cleanEmail = (e) => String(e || '').trim().toLowerCase();
const cleanName = (n) => String(n || '').replace(/\s+/g, ' ').trim();

function checkPassword(pw) {
  if (typeof pw !== 'string' || pw.length < 8) throw new HttpError(400, 'Password minimal 8 karakter.');
  if (pw.length > 200) throw new HttpError(400, 'Password terlalu panjang.');
}

// Field profil profesional (semua opsional) + batas panjangnya.
const PROFILE = { title: 80, business: 80, bio: 280, location: 60, phone: 24, website: 120, instagram: 40 };
const PROFILE_LABEL = { title: 'Jabatan', business: 'Nama usaha', bio: 'Bio', location: 'Lokasi', phone: 'WhatsApp', website: 'Website', instagram: 'Instagram' };

function cleanProfile(input) {
  const out = {};
  for (const [key, max] of Object.entries(PROFILE)) {
    if (input[key] === undefined) continue;
    let v = String(input[key] ?? '').trim();
    if (key === 'bio') v = v.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n');
    else v = v.replace(/\s+/g, ' ');
    if (v.length > max) throw new HttpError(400, `${PROFILE_LABEL[key]} maksimal ${max} karakter.`);
    if (v && key === 'website') {
      if (!/^https?:\/\//i.test(v)) v = `https://${v}`;
      let url;
      try {
        url = new URL(v);
      } catch {
        throw new HttpError(400, 'Alamat website tidak valid.');
      }
      if (!/^https?:$/.test(url.protocol) || !url.hostname.includes('.')) throw new HttpError(400, 'Alamat website tidak valid.');
      v = url.href;
    }
    if (v && key === 'instagram') {
      v = v.replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/^@/, '').replace(/[/?#].*$/, '');
      if (!/^[A-Za-z0-9._]{1,30}$/.test(v)) throw new HttpError(400, 'Username Instagram tidak valid.');
    }
    if (v && key === 'phone' && !/^\+?[0-9 ()-]{6,24}$/.test(v)) throw new HttpError(400, 'Nomor WhatsApp tidak valid.');
    out[key] = v;
  }
  return out;
}

export const publicUser = (u) =>
  u && {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    createdAt: u.createdAt,
    ...Object.fromEntries(Object.keys(PROFILE).map((k) => [k, u[k] || ''])),
    // Versi di query supaya browser mengambil foto baru setelah diganti.
    avatar: u.avatarAt ? `/api/avatar/${encodeURIComponent(u.id)}?v=${u.avatarAt}` : null,
  };

// ---------- akun ----------
// Mengembalikan { user, first } — first = user pertama (jadi admin).
export async function register({ name, email, password }) {
  name = cleanName(name);
  email = cleanEmail(email);
  if (!name || name.length > 60) throw new HttpError(400, 'Nama wajib diisi (maks 60 karakter).');
  if (!EMAIL_RE.test(email) || email.length > 120) throw new HttpError(400, 'Format email tidak valid.');
  checkPassword(password);
  const passHash = await hashPassword(password);
  return users.update((d) => {
    if (d.users.some((u) => u.email === email)) throw new HttpError(409, 'Email sudah terdaftar. Silakan masuk.');
    const first = d.users.length === 0;
    const user = {
      id: crypto.randomUUID(),
      name,
      email,
      passHash,
      role: first ? 'admin' : 'user',
      createdAt: new Date().toISOString(),
    };
    d.users.push(user);
    return { user, first };
  });
}

// Admin membuat akun baru langsung (tanpa batas pendaftaran/captcha). Peran: user atau admin.
export async function adminCreateUser({ name, email, password, role }) {
  name = cleanName(name);
  email = cleanEmail(email);
  if (!name || name.length > 60) throw new HttpError(400, 'Nama wajib diisi (maks 60 karakter).');
  if (!EMAIL_RE.test(email) || email.length > 120) throw new HttpError(400, 'Format email tidak valid.');
  if (role !== 'user' && role !== 'admin') throw new HttpError(400, 'Peran harus user atau admin.');
  checkPassword(password);
  const passHash = await hashPassword(password);
  return users.update((d) => {
    if (d.users.some((u) => u.email === email)) throw new HttpError(409, 'Email sudah terdaftar.');
    const user = { id: crypto.randomUUID(), name, email, passHash, role, createdAt: new Date().toISOString() };
    d.users.push(user);
    return user;
  });
}

// Masuk dengan Google: cocokkan googleSub, lalu email (akun lama otomatis tertaut).
// Akun baru dibuat hanya kalau allowCreate; user pertama jadi admin seperti pendaftaran biasa.
export async function googleUser({ sub, email, name }, { allowCreate }) {
  email = cleanEmail(email);
  if (!EMAIL_RE.test(email) || email.length > 120) throw new HttpError(400, 'Email Google tidak valid.');
  return users.update((d) => {
    let user = d.users.find((u) => u.googleSub === sub) || d.users.find((u) => u.email === email);
    if (user) {
      user.googleSub ||= sub;
      return { user, created: false, first: false };
    }
    if (!allowCreate) throw new HttpError(403, 'Pendaftaran sedang ditutup.');
    const first = d.users.length === 0;
    user = {
      id: crypto.randomUUID(),
      name: (cleanName(name) || email.split('@')[0]).slice(0, 60),
      email,
      passHash: null,
      googleSub: sub,
      role: first ? 'admin' : 'user',
      createdAt: new Date().toISOString(),
    };
    d.users.push(user);
    return { user, created: true, first };
  });
}

export async function login({ email, password }) {
  email = cleanEmail(email);
  const { users: list } = await users.read();
  const user = list.find((u) => u.email === email);
  const ok = await verifyPassword(String(password || ''), user?.passHash || DUMMY_HASH);
  if (!user || !ok) throw new HttpError(401, 'Email atau password salah.');
  if (isSuspended(user)) throw new HttpError(403, suspendMessage(user));
  return user;
}

export async function getUser(id) {
  return (await users.read()).users.find((u) => u.id === id) || null;
}

export async function userCount() {
  return (await users.read()).users.length;
}

export async function updateAccount(userId, { name, currentPassword, newPassword, profile }, keepToken) {
  const user = await getUser(userId);
  if (!user) throw new HttpError(404, 'Akun tidak ditemukan.');
  const patch = profile && typeof profile === 'object' ? cleanProfile(profile) : {};
  if (name !== undefined) {
    const n = cleanName(name);
    if (!n || n.length > 60) throw new HttpError(400, 'Nama wajib diisi (maks 60 karakter).');
    patch.name = n;
  }
  if (newPassword !== undefined) {
    if (!(await verifyPassword(String(currentPassword || ''), user.passHash)))
      throw new HttpError(400, 'Password lama salah.');
    checkPassword(newPassword);
    patch.passHash = await hashPassword(newPassword);
  }
  const updated = await users.update((d) => {
    const u = d.users.find((x) => x.id === userId);
    Object.assign(u, patch);
    return u;
  });
  // Ganti password: keluarkan sesi lain (perangkat lain), sesi sekarang tetap.
  if (patch.passHash) {
    const keep = keepToken ? sha256(keepToken) : null;
    await sessions.update((d) => {
      for (const [k, s] of Object.entries(d.sessions)) if (s.userId === userId && k !== keep) delete d.sessions[k];
    });
  }
  return updated;
}

// ---------- sesi ----------
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

// ---------- reset password ----------
// Token mentah hanya dikirim lewat email; server menyimpan hash-nya.
export async function createPasswordReset(email) {
  email = cleanEmail(email);
  if (!EMAIL_RE.test(email) || email.length > 120) return null;
  const user = (await users.read()).users.find((u) => u.email === email);
  if (!user) return null;
  const token = crypto.randomBytes(32).toString('base64url');
  const now = Date.now();
  await passwordResets.update((d) => {
    for (const [key, item] of Object.entries(d.tokens)) {
      if (item.exp < now || item.userId === user.id) delete d.tokens[key];
    }
    d.tokens[sha256(token)] = { userId: user.id, exp: now + RESET_MS, createdAt: new Date(now).toISOString() };
  });
  return { token, user: publicUser(user) };
}

export async function revokePasswordReset(token) {
  if (!token) return;
  await passwordResets.update((d) => {
    delete d.tokens[sha256(token)];
  });
}

export async function resetPassword({ token, password }) {
  if (typeof token !== 'string' || token.length < 32 || token.length > 100)
    throw new HttpError(400, 'Tautan reset tidak valid atau sudah kedaluwarsa.');
  checkPassword(password);
  const key = sha256(token);
  const now = Date.now();
  const item = await passwordResets.update((d) => {
    for (const [hash, value] of Object.entries(d.tokens)) if (value.exp < now) delete d.tokens[hash];
    const found = d.tokens[key];
    if (found) delete d.tokens[key];
    return found;
  });
  if (!item || item.exp < now) throw new HttpError(400, 'Tautan reset tidak valid atau sudah kedaluwarsa.');

  const passHash = await hashPassword(password);
  const updated = await users.update((d) => {
    const user = d.users.find((u) => u.id === item.userId);
    if (!user) throw new HttpError(400, 'Tautan reset tidak valid atau sudah kedaluwarsa.');
    user.passHash = passHash;
    user.passwordChangedAt = new Date().toISOString();
    return user;
  });
  await sessions.update((d) => {
    for (const [hash, session] of Object.entries(d.sessions)) if (session.userId === item.userId) delete d.sessions[hash];
  });
  return updated;
}

export async function createSession(userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const now = Date.now();
  await sessions.update((d) => {
    for (const [k, s] of Object.entries(d.sessions)) if (s.exp < now) delete d.sessions[k];
    d.sessions[sha256(token)] = { userId, exp: now + SESSION_MS, createdAt: new Date(now).toISOString() };
  });
  return token;
}

// Suspend: user tidak bisa login dan semua sesinya ditandai berakhir.
// (field lama `disabled` tetap dianggap suspend.)
export const isSuspended = (u) => !!(u && (u.suspended || u.disabled));
const suspendMessage = (u) =>
  `Akun kamu disuspend admin${u.suspendReason ? `: ${u.suspendReason}` : ''}. Hubungi admin untuk membukanya.`;

// Mengembalikan { user, ended }. ended = 'suspended' kalau sesi ini diputus karena suspend,
// supaya halaman bisa memberi tahu user kenapa dia keluar.
export async function sessionInfo(token) {
  if (!token || token.length > 100) return { user: null, ended: null };
  const s = (await sessions.read()).sessions[sha256(token)];
  if (!s || s.exp < Date.now()) return { user: null, ended: null };
  if (s.ended) return { user: null, ended: s.ended };
  const user = await getUser(s.userId);
  if (!user) return { user: null, ended: null };
  if (isSuspended(user)) return { user: null, ended: 'suspended' };
  return { user, ended: null };
}

export async function getSessionUser(token) {
  return (await sessionInfo(token)).user;
}

export async function destroySession(token) {
  if (!token) return;
  await sessions.update((d) => {
    delete d.sessions[sha256(token)];
  });
}

// ---------- cookie ----------
export function readCookie(req, name) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) {
      try {
        return decodeURIComponent(part.slice(i + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

const secureCookie = (req) => req.secure || process.env.COOKIE_SECURE === 'true';

export function setSessionCookie(req, res, token) {
  const parts = [`${COOKIE}=${token}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${SESSION_MS / 1000}`];
  if (secureCookie(req)) parts.push('Secure');
  res.append('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(req, res) {
  const parts = [`${COOKIE}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
  if (secureCookie(req)) parts.push('Secure');
  res.append('Set-Cookie', parts.join('; '));
}

// ---------- middleware ----------
export async function attachUser(req, res, next) {
  try {
    req.sessionToken = readCookie(req, COOKIE);
    const { user, ended } = await sessionInfo(req.sessionToken);
    req.user = user;
    req.sessionEnded = ended;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireAuth(req, res, next) {
  if (!req.user) {
    if (req.sessionEnded === 'suspended')
      return res.status(401).json({ error: 'Akun kamu disuspend admin.', code: 'suspended' });
    return res.status(401).json({ error: 'Silakan masuk dulu.' });
  }
  next();
}

export function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') return res.status(403).json({ error: 'Khusus admin.' });
  next();
}

// Tolak request tulis lintas situs (CSRF) — cookie SameSite=Lax sudah menahan sebagian besar.
export function sameOrigin(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.headers.origin;
  if (origin) {
    let host;
    try {
      host = new URL(origin).host;
    } catch {
      host = null;
    }
    if (host !== req.headers.host) return res.status(403).json({ error: 'Origin tidak diizinkan.' });
  }
  next();
}

// ---------- batas percobaan login ----------
const attempts = new Map();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 10;

export function loginAllowed(key) {
  const now = Date.now();
  const a = attempts.get(key);
  if (!a || a.reset < now) return true;
  return a.n < MAX_ATTEMPTS;
}

export function loginFailed(key) {
  const now = Date.now();
  const a = attempts.get(key);
  if (!a || a.reset < now) attempts.set(key, { n: 1, reset: now + WINDOW_MS });
  else a.n++;
  if (attempts.size > 5000) for (const [k, v] of attempts) if (v.reset < now) attempts.delete(k);
}

export const loginSucceeded = (key) => attempts.delete(key);

// Batasi permintaan reset per kombinasi IP+email.
const resetAttempts = new Map();
const RESET_WINDOW_MS = 60 * 60 * 1000;
const MAX_RESET_ATTEMPTS = 5;

export function resetRequestAllowed(key) {
  const now = Date.now();
  const item = resetAttempts.get(key);
  if (item?.reset > now && item.n >= MAX_RESET_ATTEMPTS) return false;
  if (!item || item.reset < now) resetAttempts.set(key, { n: 1, reset: now + RESET_WINDOW_MS });
  else item.n++;
  if (resetAttempts.size > 5000)
    for (const [k, value] of resetAttempts) if (value.reset < now) resetAttempts.delete(k);
  return true;
}

// Batasi pendaftaran akun baru per IP (cegah bikin banyak akun untuk menggandakan jatah).
const registerAttempts = new Map();
const REGISTER_WINDOW_MS = 24 * 60 * 60 * 1000;
const MAX_REGISTER = 3;

export function registerAllowed(ip) {
  const now = Date.now();
  const a = registerAttempts.get(ip);
  return !a || a.reset < now || a.n < MAX_REGISTER;
}

export function registerDone(ip) {
  const now = Date.now();
  const a = registerAttempts.get(ip);
  if (!a || a.reset < now) registerAttempts.set(ip, { n: 1, reset: now + REGISTER_WINDOW_MS });
  else a.n++;
  if (registerAttempts.size > 5000) for (const [k, v] of registerAttempts) if (v.reset < now) registerAttempts.delete(k);
}

// ---------- kuota generate harian ----------
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
export const dailyLimit = async () => (await getSettings()).dailyLimit;
const HISTORY_DAYS = 60;

// Jatah per user (field user.quota): kosong = ikut bawaan aplikasi, angka = jatah khusus,
// 'unlimited' = tanpa batas. Admin selalu tanpa batas. Infinity = tanpa batas.
const limitOf = (user, def) =>
  user.role === 'admin' || user.quota === 'unlimited' ? Infinity : Number.isInteger(user.quota) ? user.quota : def;

// Mengembalikan { used, limit, remaining } (limit null = tanpa batas).
export async function quotaFor(user) {
  const d = await usage.read();
  const used = d.date === today() ? d.counts[user.id] || 0 : 0;
  const limit = limitOf(user, await dailyLimit());
  if (limit === Infinity) return { used, limit: null, remaining: null };
  return { used, limit, remaining: Math.max(0, limit - used) };
}

// Pesan 1 jatah sebelum generate (atomic, jadi request paralel tidak bisa lewat batas).
export async function reserveQuota(user) {
  const { dailyLimit: def, globalLimit } = await getSettings();
  const limit = limitOf(user, def);
  return usage.update((d) => {
    const t = today();
    if (d.date !== t) {
      d.date = t;
      d.counts = {};
    }
    const used = d.counts[user.id] || 0;
    if (used >= limit) throw new HttpError(429, `Jatah generate hari ini habis (${limit}/hari). Coba lagi besok.`);
    // Batas total aplikasi (admin tidak kena). Dihitung dari semua generate hari ini.
    if (user.role !== 'admin' && globalLimit > 0) {
      const total = Object.values(d.counts).reduce((a, b) => a + b, 0);
      if (total >= globalLimit) throw new HttpError(429, 'Batas generate harian aplikasi sudah tercapai. Coba lagi besok.');
    }
    d.counts[user.id] = used + 1;
    // Riwayat per hari untuk halaman admin; simpan 60 hari terakhir.
    d.history ||= {};
    const day = (d.history[t] ||= {});
    day[user.id] = (day[user.id] || 0) + 1;
    const days = Object.keys(d.history).sort();
    for (const old of days.slice(0, Math.max(0, days.length - HISTORY_DAYS))) delete d.history[old];
  });
}

// Kembalikan jatah kalau generate gagal.
export async function refundQuota(userId) {
  await usage.update((d) => {
    if (d.date === today() && d.counts[userId] > 0) d.counts[userId]--;
    const day = d.history?.[today()];
    if (day?.[userId] > 0) day[userId]--;
  });
}

// ---------- admin ----------
// Daftar user + jumlah generate hari ini, total 60 hari, dan jatahnya.
// quota = pengaturan mentah (null | angka | 'unlimited'); limit = jatah yang berlaku (null = tanpa batas).
export async function listUsers() {
  const { users: list } = await users.read();
  const u = await usage.read();
  const def = await dailyLimit();
  const t = today();
  const total = {};
  for (const day of Object.values(u.history || {})) for (const [id, n] of Object.entries(day)) total[id] = (total[id] || 0) + n;
  return list.map((x) => {
    const limit = limitOf(x, def);
    return {
      ...publicUser(x),
      quota: x.quota ?? null,
      limit: limit === Infinity ? null : limit,
      suspended: isSuspended(x),
      suspendReason: x.suspendReason || '',
      suspendedAt: x.suspendedAt || null,
      today: u.date === t ? u.counts[x.id] || 0 : 0,
      total: total[x.id] || 0,
    };
  });
}

// Admin mengubah data user: nama, email, peran, jatah harian, suspend (+ alasan), password baru,
// dan reset pemakaian hari ini. Semua field opsional; yang tidak dikirim tidak diubah.
export async function adminUpdateUser(actorId, userId, body = {}) {
  const self = actorId === userId;
  const patch = {};
  if (body.name !== undefined) {
    const n = cleanName(body.name);
    if (!n || n.length > 60) throw new HttpError(400, 'Nama wajib diisi (maks 60 karakter).');
    patch.name = n;
  }
  if (body.email !== undefined) {
    const e = cleanEmail(body.email);
    if (!EMAIL_RE.test(e) || e.length > 120) throw new HttpError(400, 'Format email tidak valid.');
    patch.email = e;
  }
  if (body.role !== undefined) {
    if (!['admin', 'user'].includes(body.role)) throw new HttpError(400, 'Peran tidak dikenal.');
    patch.role = body.role;
  }
  if (body.quota !== undefined) {
    const q = body.quota;
    if (!(q === null || q === 'unlimited' || (Number.isInteger(q) && q >= 0 && q <= 10000)))
      throw new HttpError(400, 'Jatah harian harus angka 0–10000.');
    patch.quota = q;
  }
  if (body.suspended !== undefined) {
    if (typeof body.suspended !== 'boolean') throw new HttpError(400, 'Status suspend tidak valid.');
    patch.suspended = body.suspended;
  }
  if (body.suspendReason !== undefined) {
    const r = String(body.suspendReason || '').replace(/\s+/g, ' ').trim();
    if (r.length > 200) throw new HttpError(400, 'Alasan suspend maksimal 200 karakter.');
    patch.suspendReason = r;
  }
  if (body.password !== undefined && body.password !== '') {
    checkPassword(body.password);
    patch.passHash = await hashPassword(body.password);
  }
  const updated = await users.update((d) => {
    const u = d.users.find((x) => x.id === userId);
    if (!u) throw new HttpError(404, 'User tidak ditemukan.');
    if (self && patch.role !== undefined && patch.role !== u.role) throw new HttpError(400, 'Tidak bisa mengubah peran akun sendiri.');
    if (self && patch.suspended) throw new HttpError(400, 'Tidak bisa men-suspend akun sendiri.');
    if (patch.email && patch.email !== u.email && d.users.some((x) => x.email === patch.email))
      throw new HttpError(409, 'Email itu sudah dipakai akun lain.');
    const { quota, suspended, suspendReason, ...rest } = patch;
    Object.assign(u, rest);
    if (quota !== undefined) {
      if (quota === null) delete u.quota;
      else u.quota = quota;
    }
    if (suspended === true) {
      if (!isSuspended(u)) u.suspendedAt = new Date().toISOString();
      u.suspended = true;
    }
    if (suspended === false) {
      delete u.suspended;
      delete u.disabled;
      delete u.suspendedAt;
      delete u.suspendReason;
    }
    if (suspendReason !== undefined && isSuspended(u)) {
      if (suspendReason) u.suspendReason = suspendReason;
      else delete u.suspendReason;
    }
    return u;
  });
  // Suspend: semua sesi user itu ditandai berakhir (halaman yang terbuka langsung keluar).
  // Password diganti admin: sesi dihapus.
  if (patch.suspended || (patch.passHash && !self)) {
    await sessions.update((d) => {
      for (const [k, s] of Object.entries(d.sessions)) {
        if (s.userId !== userId) continue;
        if (patch.suspended) s.ended = 'suspended';
        else delete d.sessions[k];
      }
    });
  }
  if (body.resetToday === true) {
    await usage.update((d) => {
      if (d.date === today()) delete d.counts[userId];
    });
  }
  return publicUser(updated);
}

// Jumlah generate per hari (n hari terakhir, termasuk hari kosong).
export async function usageHistory(n = 14) {
  const u = await usage.read();
  const out = [];
  const base = new Date(`${today()}T00:00:00Z`);
  for (let i = n - 1; i >= 0; i--) {
    const day = new Date(base.getTime() - i * 864e5).toISOString().slice(0, 10);
    const counts = u.history?.[day] || {};
    out.push({ day, count: Object.values(counts).reduce((a, b) => a + b, 0), users: Object.keys(counts).length });
  }
  return out;
}

export async function setRole(actorId, userId, role) {
  if (!['admin', 'user'].includes(role)) throw new HttpError(400, 'Peran tidak dikenal.');
  if (actorId === userId) throw new HttpError(400, 'Tidak bisa mengubah peran akun sendiri.');
  return publicUser(
    await users.update((d) => {
      const u = d.users.find((x) => x.id === userId);
      if (!u) throw new HttpError(404, 'User tidak ditemukan.');
      u.role = role;
      return u;
    }),
  );
}

export async function deleteUser(actorId, userId) {
  if (actorId === userId) throw new HttpError(400, 'Tidak bisa menghapus akun sendiri.');
  const removed = await users.update((d) => {
    const i = d.users.findIndex((x) => x.id === userId);
    if (i < 0) throw new HttpError(404, 'User tidak ditemukan.');
    return d.users.splice(i, 1)[0];
  });
  await sessions.update((d) => {
    for (const [k, s] of Object.entries(d.sessions)) if (s.userId === userId) delete d.sessions[k];
  });
  await passwordResets.update((d) => {
    for (const [k, s] of Object.entries(d.tokens)) if (s.userId === userId) delete d.tokens[k];
  });
  await removeAvatarFiles(userId);
  return publicUser(removed);
}

// ---------- foto profil ----------
// Disimpan sebagai file di data/avatars/<id>.<ext>; tipe dicek dari isi file, bukan dari nama/MIME kiriman.
const AVATARS = path.join(DATA_DIR, 'avatars');
const AVATAR_MAX = 2 * 1024 * 1024;
const AVATAR_TYPES = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };

function sniffImage(buf) {
  if (buf.length > 12 && buf[0] === 0x89 && buf.toString('ascii', 1, 4) === 'PNG') return 'png';
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

async function removeAvatarFiles(userId) {
  await Promise.all(Object.keys(AVATAR_TYPES).map((ext) => fs.rm(path.join(AVATARS, `${userId}.${ext}`), { force: true })));
}

export async function setAvatar(userId, dataUrl) {
  const m = /^data:image\/[a-z+.-]+;base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!m) throw new HttpError(400, 'Foto tidak terbaca. Pakai PNG, JPG, atau WebP.');
  const buf = Buffer.from(m[1], 'base64');
  if (buf.length > AVATAR_MAX) throw new HttpError(413, 'Foto terlalu besar (maks 2 MB).');
  const ext = sniffImage(buf);
  if (!ext) throw new HttpError(400, 'Format foto harus PNG, JPG, atau WebP.');
  if (!(await getUser(userId))) throw new HttpError(404, 'Akun tidak ditemukan.');
  await fs.mkdir(AVATARS, { recursive: true });
  await removeAvatarFiles(userId);
  await fs.writeFile(path.join(AVATARS, `${userId}.${ext}`), buf);
  return users.update((d) => {
    const u = d.users.find((x) => x.id === userId);
    u.avatarAt = Date.now();
    return u;
  });
}

export async function clearAvatar(userId) {
  await removeAvatarFiles(userId);
  return users.update((d) => {
    const u = d.users.find((x) => x.id === userId);
    if (!u) throw new HttpError(404, 'Akun tidak ditemukan.');
    delete u.avatarAt;
    return u;
  });
}

// { file, type } atau null kalau user belum punya foto.
export async function avatarFile(userId) {
  if (!/^[A-Za-z0-9_-]+$/.test(String(userId))) return null;
  for (const [ext, type] of Object.entries(AVATAR_TYPES)) {
    const file = path.join(AVATARS, `${userId}.${ext}`);
    try {
      await fs.access(file);
      return { file, type };
    } catch {}
  }
  return null;
}
