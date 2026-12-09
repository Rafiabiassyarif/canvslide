import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';
import { generateTheme, aiMeta, testProvider, listProviderModels } from './lib/ai.js';
import * as aiConfig from './lib/ai-config.js';
import { listThemes, getTheme, saveTheme, deleteTheme, getRef, canView, canEdit, toPublic, claimUnowned, listAllThemes, setSample, deleteThemesOf } from './lib/store.js';
import { normalizeTheme, skillMd, tokensCss, brandKitMd, slugify, FONTS, PATTERNS, DECOR, ENTER } from './lib/theme.js';
import * as auth from './lib/auth.js';
import { passwordEmailReady, sendPasswordResetEmail } from './lib/email.js';
import { getSettings, updateSettings } from './lib/settings.js';
import { previewDocument } from './public/js/preview.js';
import { buildPptx } from './lib/pptx.js';
import * as canva from './lib/canva.js';
import * as google from './lib/google-login.js';
import { captchaProvider, captchaSiteKey, checkCaptcha } from './lib/captcha.js';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const PUB = path.join(DIR, 'public');
// Saklar pendaftaran bisa diubah admin di /admin (bawaan dari ALLOW_REGISTER di .env).
const canRegister = async () => (await getSettings()).allowRegister || (await auth.userCount()) === 0;

const app = express();
app.disable('x-powered-by');
if (process.env.TRUST_PROXY) app.set('trust proxy', process.env.TRUST_PROXY === 'true' ? 1 : process.env.TRUST_PROXY);
// Header keamanan dasar untuk semua respons.
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  });
  if (req.secure) res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  next();
});
app.use(express.json({ limit: '12mb' }));
app.use(auth.attachUser);

const wrap = (fn) => (req, res) =>
  fn(req, res).catch((err) => {
    const status = err.status || 500;
    if (status >= 500) console.error('[canvslide]', req.method, req.path, err.message);
    // Error tak terduga (tanpa status) tidak dikirim mentah ke browser; detailnya cukup di log.
    res.status(status).json({ error: err.status ? err.message : 'Terjadi kesalahan di server. Coba lagi sebentar.' });
  });

// ---------- API: auth ----------
app.use('/api', auth.sameOrigin);

app.post(
  '/api/auth/register',
  wrap(async (req, res) => {
    // Pendaftaran tetap terbuka untuk user pertama (pemilik) walau ALLOW_REGISTER=false.
    if (!(await canRegister()))
      return res.status(403).json({ error: 'Pendaftaran sedang ditutup.' });
    if (!auth.registerAllowed(req.ip))
      return res.status(429).json({ error: 'Terlalu banyak akun dibuat dari jaringan ini. Coba lagi besok.' });
    await checkCaptcha(req);
    const { user, first } = await auth.register(req.body || {});
    auth.registerDone(req.ip);
    if (first) await claimUnowned(user.id);
    auth.setSessionCookie(req, res, await auth.createSession(user.id));
    res.status(201).json({ user: auth.publicUser(user) });
  }),
);

app.post(
  '/api/auth/login',
  wrap(async (req, res) => {
    const key = `${req.ip}|${String(req.body?.email || '').trim().toLowerCase()}`;
    if (!auth.loginAllowed(key))
      return res.status(429).json({ error: 'Terlalu banyak percobaan. Coba lagi 15 menit lagi.' });
    await checkCaptcha(req);
    let user;
    try {
      user = await auth.login(req.body || {});
    } catch (err) {
      if (err.status === 401) auth.loginFailed(key);
      throw err;
    }
    auth.loginSucceeded(key);
    auth.setSessionCookie(req, res, await auth.createSession(user.id));
    res.json({ user: auth.publicUser(user) });
  }),
);

app.post(
  '/api/auth/logout',
  wrap(async (req, res) => {
    await auth.destroySession(req.sessionToken);
    auth.clearSessionCookie(req, res);
    res.json({ ok: true });
  }),
);

app.post(
  '/api/auth/forgot-password',
  wrap(async (req, res) => {
    if (!passwordEmailReady())
      return res.status(503).json({ error: 'Email pemulihan belum dikonfigurasi oleh admin.' });
    const email = String(req.body?.email || '').trim().toLowerCase();
    const key = `${req.ip}|${email}`;
    if (!auth.resetRequestAllowed(key))
      return res.status(429).json({ error: 'Terlalu banyak permintaan. Coba lagi satu jam lagi.' });

    const reset = await auth.createPasswordReset(email);
    if (reset) {
      try {
        await sendPasswordResetEmail({ to: reset.user.email, name: reset.user.name, token: reset.token });
      } catch (err) {
        await auth.revokePasswordReset(reset.token);
        console.error('[canvslide] email reset gagal:', err.message);
      }
    } else {
      // Samakan waktu respons agar keberadaan akun lebih sulit ditebak.
      await new Promise((resolve) => setTimeout(resolve, 450));
    }
    res.json({ message: 'Jika email terdaftar, tautan reset akan segera dikirim.' });
  }),
);

app.post(
  '/api/auth/reset-password',
  wrap(async (req, res) => {
    await auth.resetPassword({ token: req.body?.token, password: req.body?.password });
    auth.clearSessionCookie(req, res);
    res.json({ message: 'Password berhasil diperbarui. Silakan masuk kembali.' });
  }),
);

app.get(
  '/api/me',
  wrap(async (req, res) => {
    if (!req.user)
      return res.json({
        user: null,
        ended: req.sessionEnded || null,
        allowRegister: await canRegister(),
        googleLogin: google.googleLoginReady(),
        captchaSiteKey: captchaSiteKey(),
        captchaProvider: captchaProvider(),
      });
    res.json({ user: auth.publicUser(req.user), quota: await auth.quotaFor(req.user), allowRegister: await canRegister() });
  }),
);

app.post(
  '/api/account',
  auth.requireAuth,
  wrap(async (req, res) => {
    const { name, currentPassword, newPassword, profile } = req.body || {};
    const u = await auth.updateAccount(req.user.id, { name, currentPassword, newPassword, profile }, req.sessionToken);
    res.json({ user: auth.publicUser(u) });
  }),
);

app.post(
  '/api/account/avatar',
  auth.requireAuth,
  wrap(async (req, res) => {
    res.json({ user: auth.publicUser(await auth.setAvatar(req.user.id, req.body?.image)) });
  }),
);

app.delete(
  '/api/account/avatar',
  auth.requireAuth,
  wrap(async (req, res) => {
    res.json({ user: auth.publicUser(await auth.clearAvatar(req.user.id)) });
  }),
);

// Foto profil hanya untuk yang sudah masuk (dipakai di sidebar & daftar admin).
app.get(
  '/api/avatar/:id',
  auth.requireAuth,
  wrap(async (req, res) => {
    const a = await auth.avatarFile(req.params.id);
    if (!a) return res.status(404).json({ error: 'Belum ada foto.' });
    res.set({ 'Cache-Control': 'private, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff', 'Content-Type': a.type });
    res.sendFile(a.file);
  }),
);

// ---------- API: tema ----------
app.get('/api/meta', wrap(async (req, res) => {
  const ai = await aiMeta();
  res.json({
    models: ai.models,
    defaultModel: ai.defaultModel,
    fonts: FONTS,
    patterns: PATTERNS,
    decor: DECOR,
    enter: ENTER,
    aiReady: ai.aiReady,
  });
}));

// Tema contoh untuk landing page (publik).
app.get(
  '/api/samples',
  wrap(async (req, res) => res.json((await listThemes(null)).map((t) => toPublic(t, null)))),
);

// Semua route tema di bawah ini butuh login.
app.use(['/api/generate', '/api/themes', '/api/export', '/api/usage'], auth.requireAuth);

app.post(
  '/api/generate',
  wrap(async (req, res) => {
    const { mode, image, fields, model } = req.body || {};
    if (mode === 'reference' && !image) return res.status(400).json({ error: 'Upload gambar referensi dulu.' });
    if (mode !== 'reference' && !fields?.description && !fields?.name && !(fields?.mood || []).length)
      return res.status(400).json({ error: 'Isi minimal nama, mood, atau deskripsi tema.' });
    if (model && !(await aiMeta()).models.includes(model)) return res.status(400).json({ error: 'Model tidak dikenal.' });
    await auth.reserveQuota(req.user);
    const t0 = Date.now();
    try {
      const { theme, usage } = await generateTheme({ mode, image, fields, model });
      res.json({ theme, usage, ms: Date.now() - t0, quota: await auth.quotaFor(req.user) });
    } catch (err) {
      await auth.refundQuota(req.user.id);
      throw err;
    }
  }),
);

app.get(
  '/api/themes',
  wrap(async (req, res) => res.json((await listThemes(req.user.id)).map((t) => toPublic(t, req.user)))),
);

// Ambil tema yang boleh dilihat user; 404 kalau tidak ada / bukan haknya.
async function viewable(req, res) {
  const t = await getTheme(req.params.id);
  if (!canView(t, req.user)) {
    res.status(404).json({ error: 'Tema tidak ditemukan.' });
    return null;
  }
  return t;
}

app.get(
  '/api/themes/:id',
  wrap(async (req, res) => {
    const t = await viewable(req, res);
    if (t) res.json(toPublic(t, req.user));
  }),
);

app.post(
  '/api/themes',
  wrap(async (req, res) => {
    const { theme, image } = req.body || {};
    if (!theme) return res.status(400).json({ error: 'Data tema kosong.' });
    res.json(toPublic(await saveTheme(theme, image, req.user), req.user));
  }),
);

app.delete(
  '/api/themes/:id',
  wrap(async (req, res) => {
    const t = await viewable(req, res);
    if (!t) return;
    if (!canEdit(t, req.user)) return res.status(403).json({ error: 'Hanya pemilik yang bisa menghapus tema ini.' });
    res.json({ ok: await deleteTheme(t.id) });
  }),
);

app.get(
  '/api/themes/:id/ref',
  wrap(async (req, res) => {
    const t = await viewable(req, res);
    if (!t) return;
    const ref = await getRef(t.id);
    if (!ref) return res.status(404).end();
    res.set('Cache-Control', 'private, max-age=300').sendFile(ref.path);
  }),
);

async function buildZip(theme, refFile) {
  const t = normalizeTheme(theme);
  const slug = (t.id || slugify(t.name)) + '-theme';
  const zip = new JSZip();
  const root = zip.folder(slug);
  const { id, hasRef, model, ...pub } = t;
  root.file('SKILL.md', skillMd(t));
  root.file('theme.json', JSON.stringify({ id: t.id || slugify(t.name), ...pub }, null, 2));
  root.file('tokens.css', tokensCss(t));
  root.file('preview.html', previewDocument(t));
  root.file('BRAND-KIT.md', brandKitMd(t));
  root.file('deck.pptx', await buildPptx(t));
  if (refFile) root.file(`reference.${refFile.ext}`, await fs.readFile(refFile.path));
  return { slug, buf: await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }) };
}

function sendZip(res, { slug, buf }) {
  res.set({ 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="${slug}.zip"` });
  res.send(buf);
}

app.get(
  '/api/themes/:id/zip',
  wrap(async (req, res) => {
    const t = await viewable(req, res);
    if (t) sendZip(res, await buildZip(t, await getRef(t.id)));
  }),
);

// Deck PPTX baru bergaya tema (format, warna, font, bentuk), bukan salinan file referensi.
// canva = true: versi untuk diupload ke Canva (grafik jadi bentuk biasa).
async function sendPptx(res, theme, canva = false) {
  const t = normalizeTheme(theme);
  const slug = (t.id || slugify(t.name)) + (canva ? '-canva' : '-deck');
  res.set({
    'Content-Type': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'Content-Disposition': `attachment; filename="${slug}.pptx"`,
  });
  res.send(await buildPptx(t, { canva }));
}

app.get(
  '/api/themes/:id/pptx',
  wrap(async (req, res) => {
    const t = await viewable(req, res);
    if (t) await sendPptx(res, t, req.query.canva === '1');
  }),
);

app.post(
  '/api/export/pptx',
  wrap(async (req, res) => {
    if (!req.body?.theme) return res.status(400).json({ error: 'Data tema kosong.' });
    await sendPptx(res, req.body.theme, req.query.canva === '1');
  }),
);

app.post(
  '/api/export',
  wrap(async (req, res) => {
    if (!req.body?.theme) return res.status(400).json({ error: 'Data tema kosong.' });
    sendZip(res, await buildZip(req.body.theme));
  }),
);

app.get(
  '/api/usage',
  auth.requireAdmin,
  wrap(async (req, res) => {
    // Kuota khusus OpenCode Go (key dari admin atau .env).
    const p = await aiConfig.getProvider('opencode-go');
    const cred = await aiConfig.credentialOf(p);
    if (!cred) return res.status(503).json({ error: 'API key OpenCode Go belum diisi.' });
    const base = p.baseURL.replace(/\/anthropic\/?$/, '');
    const r = await fetch(`${base}/v1/usage`, {
      headers: { Authorization: `Bearer ${cred.token}`, 'User-Agent': 'canvslide/0.1' },
      signal: AbortSignal.timeout(15_000),
    }).catch(() => null);
    if (!r) return res.status(502).json({ error: 'Server kuota OpenCode Go tidak bisa dihubungi.' });
    res.status(r.status).type('application/json').send(await r.text());
  }),
);

// ---------- API: admin ----------
app.use('/api/admin', auth.requireAuth, auth.requireAdmin);

app.get(
  '/api/admin/users',
  wrap(async (req, res) => {
    const list = await auth.listUsers();
    const count = {};
    for (const t of await listAllThemes()) if (t.ownerId) count[t.ownerId] = (count[t.ownerId] || 0) + 1;
    res.json(list.map((u) => ({ ...u, themes: count[u.id] || 0, me: u.id === req.user.id })));
  }),
);

// Tambah user baru dari panel admin. Balasan = baris user seperti di daftar.
app.post(
  '/api/admin/users',
  wrap(async (req, res) => {
    const b = req.body || {};
    const user = await auth.adminCreateUser({ name: b.name, email: b.email, password: String(b.password || ''), role: b.role });
    const row = (await auth.listUsers()).find((u) => u.id === user.id);
    res.status(201).json({ ...row, themes: 0, me: false });
  }),
);

// Edit user: nama, email, peran, jatah harian, status, password baru, reset pemakaian hari ini.
// Balasan = baris user lengkap seperti di daftar.
app.patch(
  '/api/admin/users/:id',
  wrap(async (req, res) => {
    await auth.adminUpdateUser(req.user.id, req.params.id, req.body || {});
    const row = (await auth.listUsers()).find((u) => u.id === req.params.id);
    const themes = (await listAllThemes()).filter((t) => t.ownerId === row.id).length;
    res.json({ ...row, themes, me: row.id === req.user.id });
  }),
);

app.delete(
  '/api/admin/users/:id',
  wrap(async (req, res) => {
    const user = await auth.deleteUser(req.user.id, req.params.id);
    res.json({ user, themesDeleted: await deleteThemesOf(user.id) });
  }),
);

app.get(
  '/api/admin/themes',
  wrap(async (req, res) => {
    const names = Object.fromEntries((await auth.listUsers()).map((u) => [u.id, { name: u.name, email: u.email }]));
    res.json((await listAllThemes()).map((t) => ({ ...toPublic(t, req.user), owner: t.ownerId ? names[t.ownerId] || null : null })));
  }),
);

app.patch(
  '/api/admin/themes/:id',
  wrap(async (req, res) => {
    if (typeof req.body?.sample !== 'boolean') return res.status(400).json({ error: 'Nilai contoh tidak valid.' });
    const t = await setSample(req.params.id, req.body.sample);
    if (!t) return res.status(404).json({ error: 'Tema tidak ditemukan.' });
    res.json(toPublic(t, req.user));
  }),
);

app.delete(
  '/api/admin/themes/:id',
  wrap(async (req, res) => {
    if (!(await getTheme(req.params.id))) return res.status(404).json({ error: 'Tema tidak ditemukan.' });
    res.json({ ok: await deleteTheme(req.params.id) });
  }),
);

app.get(
  '/api/admin/stats',
  wrap(async (req, res) => {
    const list = await auth.listUsers();
    const themes = await listAllThemes();
    res.json({
      users: list.length,
      admins: list.filter((u) => u.role === 'admin').length,
      themes: themes.length,
      samples: themes.filter((t) => t.sample).length,
      today: list.reduce((a, u) => a + u.today, 0),
      history: await auth.usageHistory(14),
    });
  }),
);

// Hanya status (siap/belum) untuk rahasia — nilainya tidak pernah dikirim.
app.get(
  '/api/admin/settings',
  wrap(async (req, res) => {
    const ai = await aiMeta();
    res.json({
      ...(await getSettings()),
      aiReady: ai.aiReady,
      aiProvider: ai.providerLabel,
      emailReady: passwordEmailReady(),
      defaultModel: ai.defaultModel,
    });
  }),
);

app.post(
  '/api/admin/settings',
  wrap(async (req, res) => {
    const { dailyLimit, allowRegister, globalLimit } = req.body || {};
    res.json(await updateSettings({ dailyLimit, allowRegister, globalLimit }));
  }),
);

// ---------- Penyedia AI (API key) ----------
// Rahasia tidak pernah dikirim balik: hanya status tersambung + 4 karakter terakhir.
const aiView = async () => aiConfig.adminView();
app.get('/api/admin/ai', wrap(async (req, res) => res.json(await aiView(req))));
app.post(
  '/api/admin/ai/providers',
  wrap(async (req, res) => {
    await aiConfig.saveProvider(req.body || {});
    res.json(await aiView(req));
  }),
);
app.post(
  '/api/admin/ai/active',
  wrap(async (req, res) => {
    await aiConfig.setActive(String(req.body?.id || ''));
    res.json(await aiView(req));
  }),
);
app.put(
  '/api/admin/ai/providers/:id/key',
  wrap(async (req, res) => {
    await aiConfig.setApiKey(req.params.id, req.body?.apiKey);
    res.json(await aiView(req));
  }),
);
app.delete(
  '/api/admin/ai/providers/:id/key',
  wrap(async (req, res) => {
    await aiConfig.clearCredential(req.params.id);
    res.json(await aiView(req));
  }),
);
app.post(
  '/api/admin/ai/providers/:id/test',
  wrap(async (req, res) => res.json(await testProvider(req.params.id, req.body?.model))),
);
app.get(
  '/api/admin/ai/providers/:id/key',
  wrap(async (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json(await aiConfig.revealKey(req.params.id));
  }),
);
app.get(
  '/api/admin/ai/providers/:id/models',
  wrap(async (req, res) => res.json(await listProviderModels(req.params.id))),
);
// Ganti password master enkripsi; password acak hanya dikembalikan sekali di respons ini.
app.post(
  '/api/admin/ai/master-key',
  wrap(async (req, res) => {
    const r = await aiConfig.rotateMasterKey(req.body?.password);
    res.set('Cache-Control', 'no-store');
    res.json({ ...(await aiView(req)), ...r });
  }),
);

// ---------- Canva (Connect API) ----------
app.get(
  '/api/canva/status',
  auth.requireAuth,
  wrap(async (req, res) => res.json({ ready: canva.canvaReady(), connected: canva.canvaReady() && (await canva.isConnected(req.user.id)) })),
);

app.delete(
  '/api/canva/connection',
  auth.requireAuth,
  wrap(async (req, res) => {
    await canva.disconnect(req.user.id);
    res.json({ ok: true });
  }),
);

// Bikin PPTX versi Canva dari data tema, impor ke akun Canva user, kembalikan link edit.
app.post(
  '/api/canva/import',
  auth.requireAuth,
  wrap(async (req, res) => {
    if (!canva.canvaReady()) return res.status(503).json({ error: 'Integrasi Canva belum diatur di server.' });
    if (!req.body?.theme) return res.status(400).json({ error: 'Data tema kosong.' });
    const t = normalizeTheme(req.body.theme);
    res.json(await canva.importPptx(req.user.id, await buildPptx(t, { canva: true }), t.name));
  }),
);

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// Login Canva: mulai di sini, Canva balik ke /canva/callback (Redirect URL di Developer Portal).
const safeNext = (n) => (typeof n === 'string' && n.startsWith('/') && !n.startsWith('//') ? n : '/app');
app.get('/canva/connect', (req, res) => {
  if (!req.user) return res.redirect(toLogin(req, req.originalUrl));
  if (!canva.canvaReady()) return res.status(503).send('Integrasi Canva belum diatur di server.');
  const back = `${req.protocol}://${req.get('host')}${safeNext(req.query.next)}`;
  res.redirect(canva.authorizeUrl(req.user.id, back));
});

// Masuk dengan Google. state + tujuan disimpan di cookie singkat untuk cegah CSRF login.
const GSTATE = 'cs_gstate';
const gCookie = (req, val, age) =>
  [`${GSTATE}=${val}`, 'Path=/auth/google', 'HttpOnly', 'SameSite=Lax', `Max-Age=${age}`, ...(req.secure || process.env.COOKIE_SECURE === 'true' ? ['Secure'] : [])].join('; ');
app.get('/auth/google', (req, res) => {
  if (!google.googleLoginReady()) return res.redirect('/login?gerr=off');
  const state = google.newState();
  res.append('Set-Cookie', gCookie(req, encodeURIComponent(JSON.stringify({ state, next: safeNext(req.query.next) })), 600));
  res.redirect(google.authorizeUrl(req, state));
});
app.get('/auth/google/callback', async (req, res) => {
  let saved = null;
  try {
    saved = JSON.parse(auth.readCookie(req, GSTATE) || 'null');
  } catch {}
  res.append('Set-Cookie', gCookie(req, '', 0));
  const fail = (code) => res.redirect(`/login?gerr=${code}${saved?.next ? `&next=${encodeURIComponent(saved.next)}` : ''}`);
  const { code, state, error } = req.query;
  if (error) return fail('cancel');
  if (!code || !state || !saved?.state || saved.state !== state) return fail('state');
  try {
    const g = await google.finishLogin(req, String(code));
    if (!g.emailVerified) return fail('unverified');
    const allowCreate = (await canRegister()) && auth.registerAllowed(req.ip);
    const { user, created, first } = await auth.googleUser(g, { allowCreate });
    if (auth.isSuspended(user)) return res.redirect('/login?suspended=1');
    if (created) auth.registerDone(req.ip);
    if (first) await claimUnowned(user.id);
    auth.setSessionCookie(req, res, await auth.createSession(user.id));
    res.redirect(saved.next || '/app');
  } catch (err) {
    if (err.status === 403) return fail('closed');
    console.error('[canvslide] google login', err.message);
    fail('fail');
  }
});

const canvaDone = (ok, msg) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Canva — CanvSlide</title><body style="font:16px system-ui;display:grid;place-items:center;min-height:90vh;text-align:center;padding:16px">
<div><h1 style="font-size:22px">${ok ? 'Canva terhubung' : 'Gagal menghubungkan Canva'}</h1><p>${msg}</p></div>
<script>${ok ? 'setTimeout(() => window.close(), 1200);' : ''}</script>`;

// state yang menentukan user-nya (cookie sesi bisa beda host: localhost vs 127.0.0.1).
app.get('/canva/callback', async (req, res) => {
  const { code, state, error } = req.query;
  if (error || !code || !state) return res.status(400).send(canvaDone(false, 'Izin ditolak atau dibatalkan. Tutup tab ini lalu coba lagi.'));
  try {
    await canva.finishAuth(String(code), String(state));
    res.send(canvaDone(true, 'Tab ini menutup sendiri. Kalau tidak, tutup lalu klik lagi “Buka di Canva”.'));
  } catch (err) {
    console.error('[canvslide] canva', err.message);
    res.status(err.status || 500).send(canvaDone(false, 'Tutup tab ini lalu coba lagi.'));
  }
});

// ---------- Halaman ----------
// no-cache: browser selalu cek versi terbaru (pakai ETag), jadi refresh langsung dapat perubahan.
const send = (file) => (req, res) => res.set('Cache-Control', 'no-cache').sendFile(path.join(PUB, file));

// Halaman yang butuh login → arahkan ke /login?next=... (+ suspended=1 kalau sesi diputus karena suspend)
const toLogin = (req, next) =>
  `/login?next=${encodeURIComponent(next)}${req.sessionEnded === 'suspended' ? '&suspended=1' : ''}`;
const PROTECTED = { '/app': 'app.html', '/gallery': 'gallery.html', '/account': 'account.html', '/my': 'my.html' };
for (const [route, file] of Object.entries(PROTECTED)) {
  app.get([route, `/${file}`], (req, res) => {
    if (!req.user) return res.redirect(toLogin(req, req.originalUrl));
    // Admin hanya untuk pengelolaan: tema saya diarahkan ke /admin. Builder hanya lewat /app?galeri=1
    // (atau ?id= / ?dup=) untuk membuat/mengedit template galeri; galeri boleh dilihat.
    if (req.user.role === 'admin') {
      const q = req.query || {};
      const builderOk = route === '/app' && (q.galeri != null || q.id || q.dup);
      if (route === '/my' || (route === '/app' && !builderOk)) return res.redirect('/admin');
    }
    send(file)(req, res);
  });
}

// Halaman admin: tamu → masuk, user biasa → builder.
app.get(['/admin', '/admin.html'], (req, res) => {
  if (!req.user) return res.redirect(toLogin(req, '/admin'));
  if (req.user.role !== 'admin') return res.redirect('/app');
  res.set('Cache-Control', 'no-store');
  send('admin.html')(req, res);
});

// Landing khusus tamu: kalau sesi masih aktif langsung ke builder.
// no-store supaya tombol Back tidak memunculkan landing versi cache setelah login.
app.get(['/', '/index.html'], (req, res) => {
  if (req.user) return res.redirect('/app');
  res.set('Cache-Control', 'no-store');
  send('index.html')(req, res);
});

// Halaman masuk/daftar → kalau sudah login langsung ke builder.
for (const route of ['/login', '/register', '/auth', '/auth.html']) {
  app.get(route, (req, res) => (req.user ? res.redirect('/app') : send('auth.html')(req, res)));
}

app.get(['/forgot-password', '/forgot-password.html'], send('forgot-password.html'));
app.get(['/reset-password', '/reset-password.html'], (req, res) => {
  res.set('Cache-Control', 'no-store');
  send('reset-password.html')(req, res);
});

// lib/theme.js modul murni — dibagi ke browser untuk preview SKILL.md & normalisasi.
app.get('/js/theme.js', (req, res) => res.set('Cache-Control', 'no-cache').type('text/javascript').sendFile(path.join(DIR, 'lib', 'theme.js')));
// Pustaka pembaca file referensi (PDF & PPTX/DOCX), dipakai di browser.
const VENDOR = {
  'pdf.min.mjs': ['pdfjs-dist/build/pdf.min.mjs', 'text/javascript'],
  'pdf.worker.min.mjs': ['pdfjs-dist/build/pdf.worker.min.mjs', 'text/javascript'],
  'jszip.min.js': ['jszip/dist/jszip.min.js', 'text/javascript'],
};
app.get('/vendor/:file', (req, res, next) => {
  const v = VENDOR[req.params.file];
  if (!v) return next();
  res.set('Cache-Control', 'public, max-age=86400');
  res.type(v[1]).sendFile(path.join(DIR, 'node_modules', v[0]));
});
app.use(express.static(PUB, { extensions: ['html'], setHeaders: (res) => res.set('Cache-Control', 'no-cache') }));

// Halaman tidak ditemukan.
app.use((req, res) => res.status(404).set('Cache-Control', 'no-cache').sendFile(path.join(PUB, '404.html')));

app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Gambar terlalu besar.' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Data tidak valid.' });
  console.error('[canvslide]', err.message);
  res.status(500).json({ error: 'Server error' });
});

const PORT = Number(process.env.PORT) || 5178;
app.listen(PORT, () => console.log(`CanvSlide jalan di http://localhost:${PORT}`));
