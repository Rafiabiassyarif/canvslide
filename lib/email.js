const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GMAIL_SEND_URL = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';

const escapeHtml = (value) =>
  String(value || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');

const safeHeader = (value) => String(value || '').replace(/[\r\n]/g, '').trim();
const encodeSubject = (value) => `=?UTF-8?B?${Buffer.from(value).toString('base64')}?=`;

export const passwordEmailReady = () =>
  Boolean(
    process.env.GOOGLE_CLIENT_ID &&
      process.env.GOOGLE_CLIENT_SECRET &&
      process.env.GOOGLE_REFRESH_TOKEN &&
      process.env.EMAIL_FROM &&
      process.env.CANVSLIDE_PUBLIC_URL,
  );

async function accessToken() {
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      refresh_token: process.env.GOOGLE_REFRESH_TOKEN,
      grant_type: 'refresh_token',
    }),
  });
  const data = await response.json();
  if (!response.ok || !data.access_token) throw new Error(`Google OAuth gagal (${response.status}): ${data.error || 'token tidak tersedia'}`);
  return data.access_token;
}

export async function sendPasswordResetEmail({ to, name, token }) {
  if (!passwordEmailReady()) throw new Error('Konfigurasi Gmail reset belum lengkap.');
  const base = process.env.CANVSLIDE_PUBLIC_URL.replace(/\/+$/, '');
  const link = `${base}/reset-password?token=${encodeURIComponent(token)}`;
  const safeName = escapeHtml(name || 'Kamu');
  const safeLink = escapeHtml(link);
  const boundary = `canvslide_${Date.now().toString(36)}`;
  const from = safeHeader(process.env.EMAIL_FROM);
  const recipient = safeHeader(to);
  const text = `Halo ${name || 'Kamu'},\n\nAtur ulang password CanvSlide melalui tautan ini:\n${link}\n\nTautan berlaku 60 menit dan hanya bisa digunakan satu kali. Kalau kamu tidak meminta reset, abaikan email ini.`;
  const html = `<!doctype html><html><body style="margin:0;background:#f6f4ee;color:#111;font-family:Arial,sans-serif"><div style="max-width:560px;margin:auto;padding:40px 24px"><div style="background:#fff;border:2px solid #111;border-radius:24px;padding:30px"><h1 style="font-size:28px;line-height:1.1;margin:0 0 18px">Atur ulang password</h1><p>Halo ${safeName},</p><p>Kami menerima permintaan untuk mengatur ulang password akun CanvSlide kamu.</p><p style="margin:28px 0"><a href="${safeLink}" style="display:inline-block;padding:14px 22px;border-radius:999px;background:#111;color:#fff;text-decoration:none;font-weight:700">Buat password baru</a></p><p>Tautan ini berlaku selama <strong>60 menit</strong> dan hanya bisa digunakan satu kali.</p><p style="margin:24px 0 0;color:#666;font-size:13px">Kalau kamu tidak meminta reset password, abaikan email ini. Password kamu tetap aman.</p></div></div></body></html>`;
  const message = [
    `From: ${from}`,
    `To: ${recipient}`,
    `Subject: ${encodeSubject('Atur ulang password CanvSlide')}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
    '',
    text,
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
    '',
    html,
    `--${boundary}--`,
  ].join('\r\n');

  const response = await fetch(GMAIL_SEND_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${await accessToken()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ raw: Buffer.from(message).toString('base64url') }),
  });
  if (!response.ok) throw new Error(`Gmail API gagal (${response.status}): ${await response.text()}`);
}
