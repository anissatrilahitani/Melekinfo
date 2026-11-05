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

## Terjemahan otomatis

Tombol globe di header menerjemahkan halaman memakai Google Translate di browser pengunjung (16 bahasa, daftar di `src/components/LanguageSwitcher.astro`). Script Google hanya dimuat setelah pengunjung memilih bahasa, dan pilihan itu diingat lewat cookie `googtrans`.

Sengaja **tidak** dibuat halaman `/en/` hasil terjemahan mesin: Google menganggap terjemahan otomatis tanpa tinjauan manusia sebagai spam, sehingga bisa menurunkan peringkat situs. Kalau nanti ingin traffic dari luar negeri lewat pencarian, buat terjemahan yang ditinjau manusia (misalnya dengan Polylang).

Nama brand dan nama penulis ditandai `translate="no"` supaya tidak ikut diterjemahkan. Tambahkan atribut yang sama pada teks lain yang tidak boleh berubah.

## Iklan

Setelah AdSense disetujui, isi `ADSENSE_CLIENT` dan `AD_SLOT_*` di `.env`, lalu jalankan `docker compose up -d`. `ads.txt` dibuat otomatis.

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
