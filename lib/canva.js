// Integrasi Canva Connect API: OAuth (authorization code + PKCE) dan impor PPTX jadi desain Canva.
// Docs: https://www.canva.dev/docs/connect/authentication/ dan
//       https://www.canva.dev/docs/connect/api-reference/design-imports/create-design-import-job/
// Client ID/secret hanya dari .env (CANVA_CLIENT_ID, CANVA_CLIENT_SECRET). Token user disimpan di
// data/canva-tokens.json, tidak pernah dikirim ke browser.
import crypto from 'node:crypto';
import { jsonFile } from './db.js';

const API = 'https://api.canva.com/rest/v1';
const AUTHORIZE = 'https://www.canva.com/api/oauth/authorize';
const SCOPE = 'design:content:write';
const PPTX = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

const tokens = jsonFile('canva-tokens.json', {});
const pending = new Map(); // state -> { userId, verifier, back, exp }

export const canvaReady = () => !!(process.env.CANVA_CLIENT_ID && process.env.CANVA_CLIENT_SECRET);

// Harus sama persis dengan Redirect URL yang didaftarkan di Canva Developer Portal.
export function redirectUri() {
  if (process.env.CANVA_REDIRECT_URI) return process.env.CANVA_REDIRECT_URI;
  return `http://127.0.0.1:${Number(process.env.PORT) || 5178}/canva/callback`;
}

const b64url = (buf) => buf.toString('base64url');

function fail(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

// back = alamat halaman CanvSlide untuk kembali setelah login Canva (origin + path).
export function authorizeUrl(userId, back) {
  const now = Date.now();
  for (const [k, v] of pending) if (v.exp < now) pending.delete(k);
  const verifier = b64url(crypto.randomBytes(48)); // 64 karakter, sesuai syarat 43-128
  const state = b64url(crypto.randomBytes(24));
  pending.set(state, { userId, verifier, back, exp: now + 10 * 60 * 1000 });
  const q = new URLSearchParams({
    code_challenge: b64url(crypto.createHash('sha256').update(verifier).digest()),
    code_challenge_method: 'S256',
    scope: SCOPE,
    response_type: 'code',
    client_id: process.env.CANVA_CLIENT_ID,
    state,
    redirect_uri: redirectUri(),
  });
  return `${AUTHORIZE}?${q}`;
}

async function tokenRequest(params) {
  const basic = Buffer.from(`${process.env.CANVA_CLIENT_ID}:${process.env.CANVA_CLIENT_SECRET}`).toString('base64');
  const r = await fetch(`${API}/oauth/token`, {
    method: 'POST',
    headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw fail(r.status === 400 || r.status === 401 ? 409 : 502, 'Gagal login ke Canva. Coba hubungkan ulang.');
  return {
    access_token: j.access_token,
    refresh_token: j.refresh_token,
    expires_at: Date.now() + (Number(j.expires_in) || 3600) * 1000,
  };
}

// Dipanggil di /canva/callback. Mengembalikan { back } untuk redirect.
export async function finishAuth(code, state) {
  const p = pending.get(state);
  pending.delete(state);
  if (!p || p.exp < Date.now()) throw fail(400, 'Sesi login Canva kedaluwarsa. Ulangi dari CanvSlide.');
  const tok = await tokenRequest({ grant_type: 'authorization_code', code, code_verifier: p.verifier, redirect_uri: redirectUri() });
  await tokens.update((d) => {
    d[p.userId] = tok;
  });
  return { back: p.back };
}

export async function isConnected(userId) {
  return !!(await tokens.read())[userId];
}

export async function disconnect(userId) {
  await tokens.update((d) => {
    delete d[userId];
  });
}

// Access token yang masih berlaku; refresh token Canva hanya sekali pakai, jadi selalu simpan yang baru.
async function accessToken(userId) {
  const tok = (await tokens.read())[userId];
  if (!tok) throw fail(409, 'Akun Canva belum terhubung.');
  if (tok.expires_at - 60_000 > Date.now()) return tok.access_token;
  try {
    const fresh = await tokenRequest({ grant_type: 'refresh_token', refresh_token: tok.refresh_token });
    await tokens.update((d) => {
      d[userId] = { ...fresh, refresh_token: fresh.refresh_token || tok.refresh_token };
    });
    return fresh.access_token;
  } catch (err) {
    if (err.status === 409) await disconnect(userId);
    throw err;
  }
}

async function api(userId, url, init = {}) {
  const r = await fetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${await accessToken(userId)}` } });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) {
    await disconnect(userId);
    throw fail(409, 'Akses Canva berakhir. Hubungkan ulang akun Canva.');
  }
  if (!r.ok) throw fail(502, `Canva menolak: ${j.message || r.status}`);
  return j;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Upload PPTX, tunggu job impor selesai, kembalikan link edit desain (berlaku 30 hari, hanya untuk user ini).
export async function importPptx(userId, buf, title) {
  const meta = { title_base64: Buffer.from([...(title || 'CanvSlide')].slice(0, 50).join('')).toString('base64'), mime_type: PPTX };
  let { job } = await api(userId, `${API}/imports`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream', 'Import-Metadata': JSON.stringify(meta) },
    body: buf,
  });
  const until = Date.now() + 90_000;
  let wait = 800;
  while (job?.status === 'in_progress' && Date.now() < until) {
    await sleep(wait);
    wait = Math.min(wait * 1.5, 4000);
    ({ job } = await api(userId, `${API}/imports/${encodeURIComponent(job.id)}`));
  }
  if (job?.status === 'failed') throw fail(502, `Impor Canva gagal: ${job.error?.message || job.error?.code || 'tanpa keterangan'}`);
  const design = job?.result?.designs?.[0];
  if (job?.status !== 'success' || !design?.urls?.edit_url) throw fail(504, 'Canva masih memproses file. Cek folder Projects di Canva sebentar lagi.');
  return { url: design.urls.edit_url, designs: job.result.designs.length };
}
