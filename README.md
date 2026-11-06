# MelekInfo

Portal berita/blog untuk **melekinfo.com** dengan arsitektur **headless WordPress**:

```
cms.melekinfo.com  →  WordPress (redaksi menulis di sini, tidak dilihat pengunjung)
melekinfo.com      →  Astro (situs publik: desain, iklan, SEO, performa)
```

Semuanya open-source dan gratis; biaya hanya domain dan server.

| Bagian | Teknologi |
|---|---|
| CMS | WordPress 6 + MariaDB 11, mu-plugin `wordpress/mu-plugins/melekinfo-headless.php` |
| Frontend | Astro 7 (SSR, `@astrojs/node`), Tailwind CSS 4 |
| Server | Docker Compose: WordPress, MariaDB, Astro, Caddy (HTTPS otomatis), backup harian |

## Cara kerja

- Astro mengambil artikel dari WordPress REST API **di sisi server** (`http://wordpress/wp-json` di jaringan internal Docker), lalu menyimpan hasilnya di cache memori.
- Setiap kali artikel, kategori, atau profil disimpan, mu-plugin memanggil `/api/revalidate`, sehingga perubahan langsung tampil.
- Tombol **Pratinjau** di WordPress membuka draf di frontend lewat link bertanda tangan (berlaku 1 jam).
- Isi artikel disanitasi: script dibuang, iframe hanya dari YouTube/Vimeo/Instagram/X/TikTok/Spotify. Slot iklan disisipkan otomatis di antara paragraf.
- Halaman publik WordPress dialihkan ke frontend; XML-RPC, komentar, dan sitemap bawaan WordPress dimatikan.

## Deploy ke VPS

Panduan lengkap langkah demi langkah (termasuk server RAM 1 GiB, deploy key GitHub, dan Cloudflare) ada di [DEPLOY.md](DEPLOY.md). Ringkasnya:

Kebutuhan: VPS Linux minimal 2 GB RAM, Docker, dan DNS record `A` untuk `melekinfo.com`, `www.melekinfo.com`, dan `cms.melekinfo.com` yang mengarah ke IP VPS.

```bash
git clone <repo> melekinfo && cd melekinfo
cp .env.example .env
nano .env        # isi WP_DB_PASSWORD, REVALIDATE_SECRET, PREVIEW_SECRET (openssl rand -hex 32)
docker compose up -d --build
```

Lalu:

1. Buka `https://cms.melekinfo.com/wp-admin/install.php`, buat akun admin WordPress.
2. **Pengguna → Profil → Kata Sandi Aplikasi**: buat satu bernama `frontend-preview`. Salin username dan sandinya ke `WP_APP_USER` dan `WP_APP_PASSWORD` di `.env`, lalu jalankan `docker compose up -d`.
3. **Pengaturan → Umum**: atur zona waktu ke Jakarta. **Pengaturan → Permalink** sudah diatur otomatis ke `/%category%/%postname%/`.
4. Buat kategori (Tekno, Bisnis, ...) dan mulai menulis.

Update kode: `git pull && docker compose up -d --build`.

## Plugin WordPress yang disarankan (semuanya gratis)

- **Limit Login Attempts Reloaded**: membatasi tebakan kata sandi
- **Yoast SEO**: deskripsi meta dari Yoast otomatis dipakai frontend
- **Two-Factor**: 2FA untuk akun redaksi

Hindari page builder dan tema berat: tema WordPress tidak dipakai sama sekali.

## Panduan redaksi

- **Ringkasan (excerpt)** 120–160 karakter → meta description Google
- **Gambar unggulan** minimal 1200px, rasio 16:9
- **Kategori pertama** (urut abjad, selain "Uncategorized") menentukan URL artikel
- **Menu kategori** diatur di **Pos → Kategori**: tambah, ubah, atau hapus kategori, isi **Urutan menu** (angka kecil tampil lebih dulu), dan centang **Tampilkan di menu**. Kategori yang disembunyikan tetap bisa dibuka lewat URL-nya. Kategori baru yang belum punya artikel tetap tampil di menu, tapi halamannya diberi `noindex` sampai ada isinya.
- **Sematkan (sticky)** → jadi headline beranda dan "Pilihan redaksi"
- Kotak **Penanda artikel MelekInfo** di sidebar editor:
  - **Advertorial**: wajib dicentang untuk artikel berbayar atau backlink (misalnya dari Seedbacklink). Artikel diberi label "Advertorial", link keluarnya otomatis `rel="sponsored"`, dan tidak masuk Google News maupun Terpopuler.
  - **Breaking news**: badge merah "Breaking" tampil selama 24 jam sejak terbit.
- Bar **Trending** di bawah header berisi tag dengan artikel terbanyak, jadi pakai tag yang konsisten.
- **Terpopuler** di sidebar dihitung dari views 7 hari terakhir (bot diabaikan) dan muncul otomatis setelah datanya cukup.
- **"Baca juga"** disisipkan otomatis di tengah artikel (setelah paragraf ke-4 dan ke-10) dari artikel terkait.

## Fitur ala portal berita

| Halaman | Fungsi |
|---|---|
| `/indeks/` | Semua berita urut waktu, filter tanggal dan kategori |
| `/cari/?q=` | Pencarian (tidak diindeks Google) |
| `/pedoman-media-siber/` | Komitmen terhadap Pedoman Pemberitaan Media Siber Dewan Pers |
| `/news-sitemap.xml` | Google News sitemap (artikel 48 jam terakhir, tanpa advertorial) |

Untuk masuk Google News, daftarkan situs di [Google Publisher Center](https://publishercenter.google.com/) setelah ada cukup artikel. Isi juga `FOLLOW` di `src/site.config.ts` (link WhatsApp Channel dan Google News) supaya ajakan "Ikuti kami" muncul di akhir artikel.
- Peran bawaan WordPress berlaku: Kontributor (draf), Penulis (terbitkan miliknya), Editor (semua), Administrator

## Development lokal

```bash
cp .env.example .env
docker compose up -d wordpress    # CMS di http://localhost:8080/wp-admin
npm install
npm run dev                       # frontend di http://localhost:4321
```

Untuk lokal, isi di `.env`: `SITE_URL=http://localhost:4321` dan `CMS_URL=http://localhost:8080`.

## Kenyamanan pembaca

- **Alat baca di artikel:** ukuran huruf A− / A+ (diingat), **Dengarkan** (text-to-speech bawaan browser), dan **Simpan**
- **Artikel tersimpan** (`/tersimpan/`) dan **Lanjutkan membaca** di beranda, disimpan di localStorage pembaca tanpa akun
- **"Apakah artikel ini membantu?"**: hasilnya tampil di kolom **Membantu** daftar Pos WordPress, di samping kolom **Views**
- Klik gambar untuk memperbesar, tombol kembali ke atas, breadcrumb ringkas di HP, dan kotak cari di halaman 404
- **Pencarian langsung** di `/cari/`: saran artikel muncul saat mengetik
- **PWA:** bisa diinstal di HP, 30 halaman terakhir bisa dibaca offline, dan ada halaman `/offline/`. Service worker hanya aktif di build produksi. Ikon dibuat oleh `node scripts/generate-icons.mjs`.

### Notifikasi push breaking news (opsional)

1. Buat kunci sekali dengan `npx web-push generate-vapid-keys`, lalu isi `PUSH_VAPID_PUBLIC_KEY` dan `PUSH_VAPID_PRIVATE_KEY` di `.env`.
2. Jalankan `docker compose up -d`. Tombol **"Aktifkan notifikasi breaking news"** muncul di akhir artikel. Browser hanya meminta izin setelah tombol itu ditekan.
3. Saat artikel bertanda **Breaking** terbit (maksimal 24 jam sejak waktu terbit), WordPress memicu pengiriman sekali ke semua pelanggan. Langganan yang kedaluwarsa dihapus otomatis.

Jangan pernah mengganti kunci VAPID setelah ada pelanggan, karena semua langganan lama akan berhenti berfungsi.

### Persetujuan cookie (wajib sebelum iklan aktif)

Untuk pengunjung dari Eropa dan Inggris, Google mewajibkan banner persetujuan (CMP). Aktifkan gratis di **AdSense → Privasi & pesan → Eropa**. Banner-nya dimuat otomatis oleh script AdSense, jadi tidak perlu kode tambahan.

## Terjemahan otomatis

Tombol globe di header menerjemahkan halaman memakai Google Translate di browser pengunjung (16 bahasa, daftar di `src/components/LanguageSwitcher.astro`). Script Google hanya dimuat setelah pengunjung memilih bahasa, dan pilihan itu diingat lewat cookie `googtrans`.

Sengaja **tidak** dibuat halaman `/en/` hasil terjemahan mesin: Google menganggap terjemahan otomatis tanpa tinjauan manusia sebagai spam, sehingga bisa menurunkan peringkat situs. Kalau nanti ingin traffic dari luar negeri lewat pencarian, buat terjemahan yang ditinjau manusia (misalnya dengan Polylang).

Nama brand dan nama penulis ditandai `translate="no"` supaya tidak ikut diterjemahkan. Tambahkan atribut yang sama pada teks lain yang tidak boleh berubah.

## Iklan

1. **Daftar** di [AdSense](https://adsense.google.com/) dengan situs `melekinfo.com`.
2. **Isi `ADSENSE_CLIENT`** (format `ca-pub-…`) di `.env`, lalu jalankan `docker compose up -d`. Dua hal langsung aktif: meta verifikasi `google-adsense-account` di `<head>` dan `/ads.txt`. Di AdSense, pilih verifikasi lewat **tag meta**.
3. **Tunggu peninjauan** (biasanya beberapa hari sampai sekitar 4 minggu). Selama menunggu, belum ada iklan yang tampil.
4. **Setelah disetujui**, buat unit iklan di **Iklan → Menurut unit iklan**, lalu salin angka `data-ad-slot` masing-masing ke `.env`:

   | Variabel | Jenis unit di AdSense | Posisi |
   |---|---|---|
   | `AD_SLOT_LEADERBOARD` | Iklan display, responsif | Di bawah header |
   | `AD_SLOT_SIDEBAR` | Iklan display, responsif | Sidebar (sticky di desktop) |
   | `AD_SLOT_IN_FEED` | Iklan display, responsif | Di antara daftar artikel |
   | `AD_SLOT_IN_ARTICLE` | Iklan dalam artikel | Di tengah isi artikel |

5. Jalankan `docker compose up -d` lagi. Env dibaca saat runtime, jadi tidak perlu build ulang.
6. Aktifkan **Privasi & pesan → Eropa** (CMP) di AdSense.
7. **Iklan otomatis (Auto ads)** biarkan mati, karena posisinya sudah diatur kode. Kalau mau menambah pendapatan di HP, aktifkan hanya **Iklan anchor**; tombol kembali ke atas sudah diberi jarak untuk itu.

Iklan tidak pernah tampil sebagai kotak kosong:

- Slot yang ID-nya belum diisi tidak di-render sama sekali (bisa diaktifkan satu per satu).
- Bila AdSense tidak punya iklan untuk slot itu (*unfilled*), slot disembunyikan otomatis.
- Bila script AdSense diblokir (ad blocker), semua slot dihapus.

## Backup

Service `backup` menyimpan dump database dan arsip folder upload setiap hari ke `./backups` (14 hari terakhir). Salin folder ini secara berkala ke tempat lain.

Pulihkan database:

```bash
gunzip -c backups/db-YYYYMMDD-HHMM.sql.gz | docker compose exec -T db mariadb -u wordpress -p wordpress
```

## Tips performa (opsional, gratis)

Pasang Cloudflare (paket Free) di depan domain. Halaman publik sudah mengirim `s-maxage=300, stale-while-revalidate`, jadi CDN bisa menyajikannya tanpa membebani server.
