# CanvSlide

Generator **theme skill** dari referensi desain (screenshot slide, post, poster) atau dari brief, plus galeri tema.
Target domain: canvslide.aisemut.org.

## Jalankan

```powershell
npm install
copy .env.example .env   # isi OPENCODE_API_KEY
npm start                # http://localhost:5178
```

## Halaman
- `/` — landing page
- `/login`, `/register` — masuk / daftar
- `/forgot-password` — kirim tautan pemulihan akun melalui Gmail API
- `/reset-password` — buat password baru dari tautan email
- `/account` — profil, ganti password, jatah generate, keluar
- `/app` — builder (Dari Referensi / Bikin Sendiri, editor token, preview 9:16 + 1:1, simpan, download zip)
  - `/app?id=<id>` buka tema, `/app?dup=<id>` duplikat, `/app?mode=prompt` langsung tab brief
- `/gallery` — galeri tema (milik sendiri + tema contoh)

`/app`, `/gallery`, `/account` wajib login (dialihkan ke `/login?next=...`).

## Akun
- User **pertama** yang daftar otomatis jadi **admin** dan mengambil alih tema lama yang belum punya pemilik.
- Password di-hash scrypt; sesi = token acak di cookie httpOnly `cs_session` (30 hari), server hanya menyimpan hash-nya.
- Tiap user hanya melihat temanya sendiri + tema contoh (`"sample": true`). Menyimpan tema orang lain/contoh = bikin salinan.
- Jatah generate per user per hari: `CANVSLIDE_DAILY_LIMIT` (default 30, reset 00.00 WIB). Admin tanpa batas.
- Login dibatasi 10 percobaan / 15 menit per IP+email.
- Reset password memakai token sekali pakai (60 menit), disimpan sebagai hash di `data/password-resets.json`.
- Data: `data/users.json`, `data/sessions.json`, `data/usage.json`.

## API
| Method | Path | Fungsi |
|---|---|---|
| POST | `/api/auth/register` | `{name, email, password}` |
| POST | `/api/auth/login` | `{email, password}` |
| POST | `/api/auth/logout` | keluar |
| POST | `/api/auth/forgot-password` | `{email}` → kirim tautan reset |
| POST | `/api/auth/reset-password` | `{token, password}` → ganti password |
| GET | `/api/me` | user + jatah (null kalau belum login) |
| POST | `/api/account` | `{name}` atau `{currentPassword, newPassword}` |
| GET | `/api/samples` | tema contoh (publik) |
| GET | `/api/meta` | model, font, pola, dekorasi |
| POST | `/api/generate` | `{mode:'reference'|'prompt', image?, fields, model?}` → tema |
| GET/POST | `/api/themes` | list / simpan `{theme, image?}` |
| GET/DELETE | `/api/themes/:id` | ambil / hapus |
| GET | `/api/themes/:id/zip` | zip skill (termasuk gambar referensi) |
| GET | `/api/themes/:id/ref` | gambar referensi |
| POST | `/api/export` | zip dari tema yang belum disimpan |
| GET | `/api/usage` | kuota OpenCode Go (admin) |

Semua route tema/generate/export wajib login.

Isi zip: `SKILL.md`, `theme.json`, `tokens.css`, `preview.html`, `BRAND-KIT.md`, `reference.*`.

## Struktur
- `lib/theme.js` — skema, normalisasi, generator SKILL.md / tokens.css (juga dipakai browser lewat `/js/theme.js`)
- `lib/ai.js` — panggilan AI via OpenCode Go (endpoint kompatibel Anthropic, SDK `@anthropic-ai/sdk`)
- `lib/auth.js` — akun, sesi, cookie, batas login, jatah harian
- `lib/db.js` — penyimpanan JSON (tulis berurutan + atomic)
- `lib/store.js` — simpan tema di `data/themes/*.json`, gambar di `data/refs/`
- `public/js/preview.js` — render preview (dipakai browser dan server)

## Sebelum hosting
Langkah lengkap (VPS + Nginx + HTTPS + pm2 + backup): lihat [DEPLOY.md](DEPLOY.md). Template env: `.env.production.example`.
- Daftar akun admin dulu, lalu set `ALLOW_REGISTER=false` kalau tidak mau orang lain daftar.
- Di balik HTTPS/reverse proxy: `COOKIE_SECURE=true` dan `TRUST_PROXY=true`.
- Paket OpenCode Go ditujukan untuk pemakaian ala coding agent; kalau dibuka untuk publik, pertimbangkan API berbayar.
- `data/` perlu disk persisten.

## Email reset password (Gmail API)

1. Aktifkan **Gmail API** di project Google Cloud.
2. Pada OAuth client tipe **Web application**:
   - Authorized JavaScript origins: boleh dikosongkan.
   - Authorized redirect URIs: tambahkan `https://developers.google.com/oauthplayground`.
3. Di OAuth Playground, buka pengaturan dan aktifkan **Use your own OAuth credentials**.
4. Isi client ID + client secret, pilih access type **Offline**, lalu otorisasi scope
   `https://www.googleapis.com/auth/gmail.send` menggunakan akun pengirim.
5. Tukarkan authorization code dan salin refresh token ke `.env` bersama konfigurasi di `.env.example`.
6. Restart server. Jangan commit atau membagikan client secret/refresh token.

Jika consent screen berstatus **Testing**, refresh token untuk scope Gmail akan kedaluwarsa setelah 7 hari.
Gunakan status **In production** untuk pemakaian jangka panjang; aplikasi publik dengan scope Gmail sensitif
mungkin memerlukan verifikasi Google.
