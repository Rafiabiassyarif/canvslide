// Masuk dengan Google (OAuth 2.0 authorization code). Aktif kalau client ID + secret diisi di .env.
// Redirect URI yang didaftarkan di Google Cloud Console: <CANVSLIDE_PUBLIC_URL>/auth/google/callback
import crypto from 'node:crypto';

const clientId = () => process.env.GOOGLE_LOGIN_CLIENT_ID || process.env.GOOGLE_CLIENT_ID || '';
const clientSecret = () => process.env.GOOGLE_LOGIN_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET || '';

export const googleLoginReady = () => !!(clientId() && clientSecret());

export function redirectUri(req) {
  const base = (process.env.CANVSLIDE_PUBLIC_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
  return `${base}/auth/google/callback`;
}

export const newState = () => crypto.randomBytes(24).toString('base64url');

export function authorizeUrl(req, state) {
  const q = new URLSearchParams({
    client_id: clientId(),
    redirect_uri: redirectUri(req),
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

// Tukar code dengan token. id_token didapat langsung dari endpoint token Google lewat HTTPS,
// jadi isinya bisa dipercaya tanpa cek tanda tangan; aud/iss/exp tetap dicek.
export async function finishLogin(req, code) {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId(),
      client_secret: clientSecret(),
      redirect_uri: redirectUri(req),
      grant_type: 'authorization_code',
    }),
    signal: AbortSignal.timeout(15000),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.id_token) throw new Error(`token Google gagal (HTTP ${r.status}): ${d.error || 'tanpa id_token'}`);
  const part = String(d.id_token).split('.')[1] || '';
  const c = JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
  if (c.aud !== clientId()) throw new Error('aud id_token tidak cocok');
  if (!['accounts.google.com', 'https://accounts.google.com'].includes(c.iss)) throw new Error('iss id_token tidak dikenal');
  if (!c.exp || c.exp * 1000 < Date.now()) throw new Error('id_token kedaluwarsa');
  if (!c.sub || !c.email) throw new Error('id_token tanpa sub/email');
  return { sub: String(c.sub), email: String(c.email), emailVerified: c.email_verified === true || c.email_verified === 'true', name: String(c.name || '') };
}
