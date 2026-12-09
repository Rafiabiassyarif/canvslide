// Captcha Cloudflare Turnstile untuk masuk/daftar. Aktif kalau TURNSTILE_SITE_KEY + TURNSTILE_SECRET_KEY diisi.
export const captchaSiteKey = () => (process.env.TURNSTILE_SECRET_KEY && process.env.TURNSTILE_SITE_KEY) || null;

const bad = (msg) => Object.assign(new Error(msg), { status: 400 });

export async function checkCaptcha(req) {
  if (!captchaSiteKey()) return;
  const token = String(req.body?.captcha || '');
  if (!token || token.length > 2048) throw bad('Selesaikan captcha dulu.');
  let d;
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret: process.env.TURNSTILE_SECRET_KEY, response: token, remoteip: req.ip || '' }),
      signal: AbortSignal.timeout(10000),
    });
    d = await r.json();
  } catch (err) {
    console.error('[canvslide] captcha', err.message);
    throw Object.assign(new Error('Captcha tidak bisa dicek. Coba lagi sebentar.'), { status: 503 });
  }
  if (!d.success) throw bad('Captcha gagal atau kedaluwarsa. Coba lagi.');
}
