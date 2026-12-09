# Deploy CanvSlide ke VPS

Target: VPS Ubuntu 22.04/24.04 (1 vCPU, 1 GB RAM cukup), domain `canvslide.aisemut.org`.
CanvSlide menyimpan data sebagai file JSON di `data/`, jadi **butuh disk permanen dan satu instance saja**.
Hosting serverless (Vercel, Netlify Functions, dsb.) tidak cocok.

## 1. Siapkan server

```bash
# Node 22
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs nginx
sudo npm install -g pm2
# Certbot untuk HTTPS
sudo apt install -y certbot python3-certbot-nginx
```

DNS: buat record **A** `canvslide` → IP VPS.

## 2. Upload kode

Dari komputer lokal (Git Bash), jangan ikutkan rahasia, data user, dan file lokal:

```bash
cd "/d/AI Semut/apps/canvslide"
rsync -av --exclude node_modules --exclude .env --exclude 'AKUN-UJI*' \
  --exclude _backup --exclude _tools \
  --exclude data/users.json --exclude data/sessions.json --exclude data/usage.json \
  --exclude data/password-resets.json --exclude data/avatars --exclude data/settings.json \
  --exclude data/ai-secrets.json --exclude data/ai-providers.json --exclude data/.ai-master.key \
  --exclude data/canva-tokens.json \
  ./ user@IP_VPS:/srv/canvslide/
```

Yang ikut: kode, `public/`, dan `data/themes/` (13 template galeri).
Akun uji lokal (`*@canvslide.test`) **tidak** ikut, jadi server mulai bersih.

Di server:

```bash
cd /srv/canvslide
npm ci --omit=dev
cp .env.production.example .env
nano .env          # isi nilainya
chmod 600 .env
```

## 3. Jalankan dengan pm2

```bash
cd /srv/canvslide
pm2 start npm --name canvslide -- start
pm2 save
pm2 startup        # jalankan perintah yang dicetaknya, supaya hidup lagi setelah reboot
```

Cek: `curl -I http://127.0.0.1:5178` → harus `200`.

## 4. Nginx + HTTPS

`/etc/nginx/sites-available/canvslide`:

```nginx
server {
    server_name canvslide.aisemut.org;

    # Upload gambar referensi dikirim sebagai JSON sampai 12 MB.
    client_max_body_size 15m;

    location / {
        proxy_pass http://127.0.0.1:5178;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 120s;   # generate AI bisa lama
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/canvslide /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d canvslide.aisemut.org
```

Firewall: buka hanya 22, 80, 443 (`sudo ufw allow OpenSSH && sudo ufw allow 'Nginx Full' && sudo ufw enable`).
Port 5178 jangan dibuka ke publik.

## 5. Setelah live

1. Buka `https://canvslide.aisemut.org/register` → akun pertama otomatis jadi **admin**. Pakai password kuat.
2. `/admin` → Pengaturan: isi API key AI (kalau tidak di `.env`), lalu **tutup pendaftaran** kalau belum mau publik.
3. Canva (opsional): di Canva Developer Portal tambahkan Redirect URL
   `https://canvslide.aisemut.org/canva/callback`.
4. Email reset (opsional): isi `GOOGLE_*` dan `EMAIL_FROM` di `.env`, lalu `pm2 restart canvslide`.

## 6. Backup

Backup folder `data/` tiap hari. **`data/.ai-master.key` wajib ikut**: tanpa file itu API key tersimpan tidak bisa dibuka.

```bash
# crontab -e
0 3 * * * tar czf /root/backup/canvslide-$(date +\%F).tgz -C /srv/canvslide data && find /root/backup -name 'canvslide-*.tgz' -mtime +14 -delete
```

(Buat dulu foldernya: `mkdir -p /root/backup`.)

## Update versi

```bash
# upload ulang dengan rsync yang sama (data/ di server aman karena di-exclude), lalu:
cd /srv/canvslide && npm ci --omit=dev && pm2 restart canvslide
```

Catatan: rsync tanpa `--delete` tidak menghapus file lama; `data/themes/` lokal akan menimpa template galeri
dengan nama sama di server. Kalau admin sudah mengedit template di server, tambahkan `--exclude data/themes`.
