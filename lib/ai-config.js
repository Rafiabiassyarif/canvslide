// Penyedia AI (satu saja: OpenCode Go) yang diatur admin dari /admin: API key, Base URL, model untuk user.
// Konfigurasi (tanpa rahasia) di data/ai-providers.json. Rahasia (API key)
// dienkripsi AES-256-GCM di data/ai-secrets.json dan tidak pernah dikirim balik ke browser.
// Kunci enkripsi: satu password master di data/.ai-master.key (dibuat otomatis), bisa diganti dari admin;
// semua rahasia dienkripsi ulang saat diganti. Admin hanya melihat sidik jari (hash) password, bukan isinya.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { jsonFile, DATA_DIR } from './db.js';

const bad = (msg, status = 400) => Object.assign(new Error(msg), { status });

// ---------- Enkripsi ----------
const KEY_FILE = path.join(DATA_DIR, '.ai-master.key');
let masterKey;
const deriveKey = (raw) => crypto.createHash('sha256').update(raw).digest();
// Sidik jari untuk ditampilkan: hash terpisah dari kunci AES, tidak bisa dibalik ke password.
const fingerprintOf = (raw) => crypto.createHash('sha256').update('canvslide-fp:' + raw).digest('hex').slice(0, 16);
function readPassword() {
  try {
    return fs.readFileSync(KEY_FILE, 'utf8').trim();
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
    const raw = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(KEY_FILE, raw, { mode: 0o600 });
    return raw;
  }
}
function getMasterKey() {
  if (!masterKey) masterKey = deriveKey(readPassword());
  return masterKey;
}
export function masterKeyInfo() {
  const raw = readPassword();
  return { fingerprint: fingerprintOf(raw), updatedAt: fs.statSync(KEY_FILE).mtime.toISOString() };
}
function seal(text) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', getMasterKey(), iv);
  const data = Buffer.concat([c.update(String(text), 'utf8'), c.final()]);
  return { iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64') };
}
function open(box) {
  if (!box?.data) return null;
  try {
    const d = crypto.createDecipheriv('aes-256-gcm', getMasterKey(), Buffer.from(box.iv, 'base64'));
    d.setAuthTag(Buffer.from(box.tag, 'base64'));
    return Buffer.concat([d.update(Buffer.from(box.data, 'base64')), d.final()]).toString('utf8');
  } catch {
    return null; // kunci enkripsi berubah: anggap belum diisi
  }
}
const hintOf = (s) => (s && s.length > 8 ? '…' + s.slice(-4) : '…');

// Ganti password master: dekripsi semua rahasia dengan kunci lama, enkripsi ulang dengan kunci baru.
// Password kosong = dibuatkan acak (dikembalikan sekali ke admin). Kembalikan { generated? }.
const SEALED = ['apiKey', 'accessToken', 'refreshToken', 'clientSecret'];
export async function rotateMasterKey(password) {
  let raw = String(password || '').trim();
  const generated = !raw;
  if (generated) raw = crypto.randomBytes(24).toString('base64url');
  if (raw.length < 12 || raw.length > 200 || /\s/.test(raw)) throw bad('Password minimal 12 karakter, tanpa spasi.');
  if (raw === readPassword()) throw bad('Password baru sama dengan yang lama.');
  const oldKey = getMasterKey();
  const newKey = deriveKey(raw);
  const tmp = KEY_FILE + '.tmp';
  try {
    await secFile.update((d) => {
      // Loop sinkron: tidak ada request lain yang jalan di tengah pergantian masterKey.
      for (const id of Object.keys(d)) {
        for (const f of SEALED) {
          if (!d[id][f]) continue;
          masterKey = oldKey;
          const plain = open(d[id][f]);
          masterKey = newKey;
          d[id][f] = plain == null ? undefined : seal(plain);
        }
      }
      masterKey = oldKey;
      // Simpan password baru sebelum file rahasia ditulis; rename setelahnya.
      fs.writeFileSync(tmp, raw, { mode: 0o600 });
    });
    fs.renameSync(tmp, KEY_FILE);
  } catch (err) {
    masterKey = oldKey;
    fs.rmSync(tmp, { force: true });
    throw err;
  }
  masterKey = newKey;
  bump();
  return generated ? { generated: raw } : {};
}

// ---------- Penyedia ----------
// format "anthropic" = Messages API (/v1/messages); "openai" = Chat Completions (/chat/completions).
// authHeader "bearer" = Authorization: Bearer; "x-api-key" = header x-api-key (Anthropic langsung).
export const PRESETS = {
  'opencode-go': {
    label: 'OpenCode Go',
    format: 'anthropic',
    baseURL: 'https://opencode.ai/inference/go/anthropic',
    authHeader: 'bearer',
    // Hanya model murah atas permintaan user (lihat lib/ai.js).
    models: ['qwen3.8-flash', 'deepseek-v4.1-flash'],
    envKey: 'OPENCODE_API_KEY',
    envBase: 'OPENCODE_BASE_URL',
  },
  anthropic: {
    label: 'Anthropic (Claude)',
    format: 'anthropic',
    baseURL: 'https://api.anthropic.com',
    authHeader: 'x-api-key',
    models: ['claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-opus-5-5'],
    envKey: 'ANTHROPIC_API_KEY',
  },
  openai: {
    label: 'OpenAI',
    format: 'openai',
    baseURL: 'https://api.openai.com/v1',
    authHeader: 'bearer',
    models: [],
    envKey: 'OPENAI_API_KEY',
  },
  openrouter: {
    label: 'OpenRouter',
    format: 'openai',
    baseURL: 'https://openrouter.ai/api/v1',
    authHeader: 'bearer',
    models: [],
    envKey: 'OPENROUTER_API_KEY',
  },
  gemini: {
    label: 'Google Gemini',
    format: 'openai',
    baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai',
    authHeader: 'bearer',
    models: [],
    envKey: 'GEMINI_API_KEY',
  },
};

const cfgFile = jsonFile('ai-providers.json', { active: null, providers: {} });
const secFile = jsonFile('ai-secrets.json', {});

const ID_RE = /^[a-z0-9][a-z0-9-]{1,31}$/;
const cleanUrl = (u, what) => {
  let x;
  try {
    x = new URL(String(u || '').trim());
  } catch {
    throw bad(`${what} tidak valid.`);
  }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(x.hostname);
  if (x.protocol !== 'https:' && !(local && x.protocol === 'http:')) throw bad(`${what} harus https.`);
  return x.toString().replace(/\/+$/, '');
};
const cleanModels = (m) => {
  const list = (Array.isArray(m) ? m : String(m || '').split(/[\n,]/)).map((s) => String(s).trim()).filter(Boolean);
  if (list.some((s) => s.length > 120 || /\s/.test(s))) throw bad('Nama model tidak valid.');
  return [...new Set(list)].slice(0, 100);
};

// Gabungan preset + override admin. Semua nilai di sini aman dikirim ke browser.
function merged(id, saved = {}) {
  const p = PRESETS[id];
  const base = p || {};
  return {
    id,
    preset: !!p,
    label: saved.label || base.label || id,
    format: saved.format || base.format || 'openai',
    baseURL: saved.baseURL || (p?.envBase && process.env[p.envBase]) || base.baseURL || '',
    authHeader: saved.authHeader || base.authHeader || 'bearer',
    models: saved.models?.length ? saved.models : base.models || [],
    defaultModel: saved.defaultModel || null,
    envKey: base.envKey || null,
    docs: base.docs || null,
  };
}

async function allProviders() {
  const c = await cfgFile.read();
  // Satu penyedia saja (permintaan admin): hanya preset, tidak bisa menambah penyedia baru.
  const ids = Object.keys(PRESETS);
  return ids.map((id) => merged(id, c.providers?.[id]));
}

export async function getProvider(id) {
  const c = await cfgFile.read();
  if (!PRESETS[id]) return null;
  return merged(id, c.providers?.[id]);
}

// Kredensial yang dipakai untuk memanggil API: { token, via } atau null.
export async function credentialOf(p) {
  const s = (await secFile.read())[p.id];
  if (s?.apiKey) {
    const t = open(s.apiKey);
    if (t) return { token: t, via: s.via || 'key' };
  }
  if (p.envKey && process.env[p.envKey]) return { token: process.env[p.envKey], via: 'env' };
  return null;
}

export async function activeProvider() {
  const c = await cfgFile.read();
  const list = await allProviders();
  let p = list.find((x) => x.id === c.active);
  // Belum dipilih: pakai yang pertama punya kredensial (bawaan: OpenCode Go dari .env).
  if (!p) for (const x of list) if (await credentialOf(x)) { p = x; break; }
  return p || list[0];
}

export const modelsOf = (p) => p.models;
export const defaultModelOf = (p) => (p.models.includes(p.defaultModel) ? p.defaultModel : p.models.includes(process.env.CANVSLIDE_MODEL) ? process.env.CANVSLIDE_MODEL : p.models[0]);

// Versi config berubah tiap simpan, supaya klien AI yang di-cache dibuat ulang.
let version = 0;
export const configVersion = () => version;
const bump = () => version++;

// ---------- Untuk halaman admin ----------
export async function adminView() {
  const c = await cfgFile.read();
  const sec = await secFile.read();
  const active = await activeProvider();
  const out = [];
  for (const p of await allProviders()) {
    const s = sec[p.id];
    const cred = await credentialOf(p);
    out.push({
      ...p,
      defaultModel: defaultModelOf(p),
      auth: cred
        ? { connected: true, via: cred.via, hint: cred.via === 'env' ? '' : s?.hint || '…', updatedAt: s?.updatedAt || null, expiresAt: s?.expiresAt || null }
        : { connected: false },
    });
  }
  return { active: active?.id || null, chosen: c.active || null, masterKey: masterKeyInfo(), providers: out };
}

// Ubah penyedia bawaan: baseURL, model yang boleh dipakai user, model bawaan.
export async function saveProvider(body = {}) {
  const id = String(body.id || '').trim().toLowerCase();
  if (!ID_RE.test(id)) throw bad('ID penyedia: huruf kecil, angka, tanda minus (2–32 karakter).');
  const preset = PRESETS[id];
  if (!preset) throw bad('Hanya penyedia bawaan yang bisa diubah.');
  const clean = {};
  if (body.models !== undefined) clean.models = cleanModels(body.models);
  if (body.defaultModel !== undefined) clean.defaultModel = String(body.defaultModel || '').trim() || null;
  if (body.baseURL !== undefined) clean.baseURL = body.baseURL ? cleanUrl(body.baseURL, 'Base URL') : undefined;
  await cfgFile.update((d) => {
    d.providers ||= {};
    const prev = d.providers[id] || {};
    d.providers[id] = Object.fromEntries(Object.entries({ ...prev, ...clean }).filter(([, v]) => v !== undefined));
  });
  bump();
  return getProvider(id);
}

// Pilih penyedia yang dipakai untuk generate.
export async function setActive(id) {
  if (!PRESETS[id]) throw bad('Penyedia tidak ditemukan.', 404);
  await cfgFile.update((d) => {
    d.active = id;
  });
  bump();
}

async function storeSecret(id, patch) {
  await secFile.update((d) => {
    d[id] = { ...patch, updatedAt: new Date().toISOString() };
  });
  bump();
}

export async function setApiKey(id, key) {
  const p = await getProvider(id);
  if (!p) throw bad('Penyedia tidak ditemukan.', 404);
  const k = String(key || '').trim();
  if (k.length < 8 || k.length > 500 || /\s/.test(k)) throw bad('API key tidak valid.');
  await storeSecret(id, { via: 'key', apiKey: seal(k), hint: hintOf(k) });
}

// Key yang sedang dipakai, utuh — hanya untuk admin (tombol "Lihat" di halaman admin).
export async function revealKey(id) {
  const p = await getProvider(id);
  if (!p) throw bad('Penyedia tidak ditemukan.', 404);
  const cred = await credentialOf(p);
  return { apiKey: cred?.token || '', via: cred?.via || null };
}

// Hapus key tersimpan. Key dari .env tidak tersentuh.
export async function clearCredential(id) {
  await secFile.update((d) => {
    delete d[id];
  });
  bump();
}
