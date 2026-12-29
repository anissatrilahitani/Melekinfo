# Deploy MelekInfo ke server

Panduan ini untuk server **Alibaba Cloud Simple Application Server** (Ubuntu 24.04, 2 vCPU, RAM 1 GiB, disk 30 GB, Jakarta), tapi berlaku juga untuk VPS Ubuntu lain.

> **Syarat:** domain `melekinfo.com` sudah dibeli. Tanpa domain, HTTPS tidak bisa aktif dan WordPress tidak bisa dipasang dengan benar.

Ganti `147.139.211.181` dengan IP publik server kamu bila berbeda.

---

## 1. Arahkan domain ke server

Di pengelola DNS domain (registrar atau Cloudflare), buat tiga record **A**:

| Nama | Tipe | Nilai |
|---|---|---|
| `@` (melekinfo.com) | A | `147.139.211.181` |
| `www` | A | `147.139.211.181` |
| `cms` | A | `147.139.211.181` |

Kalau memakai Cloudflare, set ketiganya ke **DNS only (awan abu-abu)** dulu. Proxy Cloudflare baru dinyalakan di langkah 8, setelah sertifikat HTTPS terbit.

Cek dari laptop (bisa butuh beberapa menit sampai beberapa jam):

```bash
nslookup cms.melekinfo.com
```

## 2. Buka port di firewall Alibaba

Di konsol: **Simple Application Server → server → Firewall → Add Rule**, buka:

- TCP **80** (HTTP)
- TCP **443** (HTTPS)
- UDP **443** (HTTP/3, opsional)

Port 22 (SSH) biasanya sudah terbuka.

## 3. Masuk ke server lewat SSH

Atur kata sandi atau key pair dulu lewat tombol **Set Password** di konsol, lalu dari laptop:

```bash
ssh root@147.139.211.181
```

## 4. Ambil kode dari GitHub (repo private)

Repo `anissatrilahitani/melek-info` bersifat private, jadi server butuh **deploy key** (kunci SSH khusus yang hanya bisa membaca repo ini).

Di server:

```bash
ssh-keygen -t ed25519 -C "melekinfo-server" -f ~/.ssh/melekinfo_deploy -N ""
cat ~/.ssh/melekinfo_deploy.pub
```

Salin teks yang muncul, lalu di GitHub buka **repo → Settings → Deploy keys → Add deploy key**, tempel, beri nama `server-alibaba`, dan **jangan** centang *Allow write access*.

Kembali di server:

```bash
cat >> ~/.ssh/config <<'EOF'
Host github.com
  IdentityFile ~/.ssh/melekinfo_deploy
  IdentitiesOnly yes
EOF
git clone git@github.com:anissatrilahitani/melek-info.git /opt/melekinfo
cd /opt/melekinfo
```

## 5. Setup server (sekali saja)

```bash
sudo bash deploy/setup-server.sh
```

Skrip ini memasang swap 2 GiB, Docker, firewall UFW, pembaruan keamanan otomatis, dan zona waktu Jakarta.

## 6. Isi konfigurasi

```bash
cp .env.example .env
openssl rand -hex 32   # jalankan 3x, untuk WP_DB_PASSWORD, REVALIDATE_SECRET, PREVIEW_SECRET
nano .env
```

Isi minimal:

```ini
DOMAIN=melekinfo.com
SITE_URL=https://melekinfo.com
CMS_URL=https://cms.melekinfo.com
WP_DB_PASSWORD=<hasil openssl 1>
REVALIDATE_SECRET=<hasil openssl 2>
PREVIEW_SECRET=<hasil openssl 3>

# Wajib untuk server RAM 1 GiB: batas memori per container + MariaDB/Apache hemat memori.
COMPOSE_FILE=docker-compose.yml:deploy/docker-compose.1gb.yml
```

`WP_APP_USER`/`WP_APP_PASSWORD` dikosongkan dulu (diisi di langkah 7). Iklan dan notifikasi push juga bisa diisi belakangan.

## 7. Jalankan

Cek konfigurasi Caddy, build frontend, lalu nyalakan semua container:

```bash
docker compose run --rm --no-deps caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
docker compose build app
docker compose up -d
docker compose ps
```

Perintah pertama harus diakhiri `Valid configuration`.

Build pertama butuh beberapa menit di server 1 GiB. Setelah semua container berstatus `running`/`healthy`:

1. Buka **https://cms.melekinfo.com/wp-admin/install.php**, buat akun admin dengan kata sandi kuat.
2. **Pengaturan → Umum:** zona waktu **Jakarta**, bahasa **Bahasa Indonesia**.
3. **Pos → Kategori:** buat kategori (Tekno, Bisnis, ...) dan atur urutan menunya.
4. **Pengguna → Profil → Kata Sandi Aplikasi:** buat satu bernama `frontend-preview`, salin username dan sandinya ke `.env` (`WP_APP_USER`, `WP_APP_PASSWORD`), lalu:

   ```bash
   docker compose up -d
   ```

5. Pasang plugin gratis: **Limit Login Attempts Reloaded**, **Two-Factor**, dan **Yoast SEO** (opsional).
6. Buka **https://melekinfo.com** dan tulis artikel pertama.

## 8. Cloudflare (gratis, sangat disarankan untuk server kecil)

Setelah `https://melekinfo.com` dan `https://cms.melekinfo.com` sudah bisa dibuka:

1. Di Cloudflare, ubah record `@` dan `www` menjadi **Proxied (awan oranye)**. Record `cms` boleh tetap abu-abu.
2. **SSL/TLS → Overview:** pilih **Full (strict)**.
3. **Caching → Cache Rules → Create rule** untuk hostname `melekinfo.com`:
   - Jika path **tidak** diawali `/api/`, `/preview`, `/cari`, `/tersimpan`
   - Maka **Eligible for cache**, Edge TTL: *Use cache-control header*

   Halaman publik sudah mengirim `s-maxage=300`, jadi sebagian besar pengunjung dilayani Cloudflare tanpa membebani server.

Caddy sudah diatur untuk membaca IP asli pengunjung dari Cloudflare, jadi penghitung views dan pembatas login tetap akurat.

## Update kode

Setiap ada perubahan yang sudah di-push ke GitHub:

```bash
cd /opt/melekinfo
git pull
docker compose build app && docker compose up -d
```

## Backup

Backup database + gambar dibuat otomatis setiap hari di `/opt/melekinfo/backups` (14 hari terakhir). Simpan salinannya di luar server secara berkala, misalnya dari laptop:

```bash
scp -r root@147.139.211.181:/opt/melekinfo/backups ./backup-melekinfo
```

## Kalau ada masalah

| Gejala | Cek |
|---|---|
| Situs error 502 | `docker compose ps` lalu `docker compose logs --tail=50 app wordpress` |
| Server lambat | `free -h` dan `docker stats --no-stream`. Kalau swap terus penuh, saatnya upgrade ke RAM 2 GiB |
| HTTPS tidak aktif | `docker compose logs caddy`. Biasanya DNS belum mengarah ke server atau port 80/443 belum dibuka di firewall Alibaba |
| Artikel baru tidak muncul | `docker compose logs wordpress \| grep melekinfo` untuk melihat error webhook |
| Disk penuh | `df -h` dan `docker system prune` (hapus image lama) |
