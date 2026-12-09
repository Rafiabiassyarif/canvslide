// Captcha di masuk/daftar: reCAPTCHA v2 (Google) atau Cloudflare Turnstile.
// Aktif kalau pasangan site + secret key salah satunya diisi; reCAPTCHA didahulukan.
const PROVIDERS = {
  recaptcha: {
    site: 'RECAPTCHA_SITE_KEY',
    secret: 'RECAPTCHA_SECRET_KEY',
    verify: 'https://www.google.com/recaptcha/api/siteverify',
  },
  turnstile: {
    site: 'TURNSTILE_SITE_KEY',
    secret: 'TURNSTILE_SECRET_KEY',
    verify: 'https://challenges.cloudflare.com/turnstile/v0/siteverify',
  },
};

function active() {
  for (const [id, p] of Object.entries(PROVIDERS))
    if (process.env[p.site] && process.env[p.secret]) return { id, ...p };
  return null;
}

export const captchaProvider = () => active()?.id || null;
export const captchaSiteKey = () => {
  const p = active();
  return p ? process.env[p.site] : null;
};

const bad = (msg) => Object.assign(new Error(msg), { status: 400 });

export async function checkCaptcha(req) {
  const p = active();
  if (!p) return;
  const token = String(req.body?.captcha || '');
  if (!token || token.length > 4096) throw bad('Selesaikan captcha dulu.');
  let d;
  try {
    const r = await fetch(p.verify, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret: process.env[p.secret], response: token, remoteip: req.ip || '' }),
      signal: AbortSignal.timeout(10000),
    });
    d = await r.json();
  } catch (err) {
    console.error('[canvslide] captcha', err.message);
    throw Object.assign(new Error('Captcha tidak bisa dicek. Coba lagi sebentar.'), { status: 503 });
  }
  if (!d.success) {
    const codes = d['error-codes'] || [];
    if (codes.some((c) => /secret/.test(c))) console.error('[canvslide] captcha secret key salah:', codes.join(','));
    throw bad('Captcha gagal atau kedaluwarsa. Coba lagi.');
  }
}
