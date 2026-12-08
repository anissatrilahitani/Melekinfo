# Panduan grafis artikel melekinfo

Disetujui pemilik situs pada 8 Desember 2026. Berlaku untuk semua grafis di artikel
(ditulis manual atau oleh Hermes). Contoh hasil akhir dan template HTML ada di
`docs/grafis-contoh/`.

## Arah gaya

Gaya infografis Indonesia yang hidup, seperti yang ramai di Google saat mencari
"contoh infografis": satu warna kuat per kategori, judul besar kapital, ilustrasi 3D
sebagai objek utama, isi dipecah ke kartu bernomor, dan ada kotak "Tahukah kamu?".

Yang sudah dicoba dan **ditolak**, jangan diulang:

- Semua grafis memakai tata letak yang sama, satu aksen oranye, judul serif (terasa template/AI).
- Gaya editorial minimalis atau gaya koran (garis tebal di atas judul, garis putus-putus,
  label kapital berjarak lebar). melekinfo adalah blog, bukan portal berita.
- Glow, gradien neon, kartu seragam tanpa alasan, garis warna di tepi kiri.
- Font Inter dan Caveat (terasa AI/template Canva).
- Logo berbentuk mata.

## Warna per kategori

| Kategori | Latar | Bayangan judul / kartu gelap | Catatan |
|---|---|---|---|
| Bisnis, Money | `#0E5A5F` teal | `#083E42` | |
| Pendidikan | `#1D4FA3` biru | `#12357A` | |
| Panduan / tutorial, Tech | `#C2410C` oranye karat | `#8A2E0A` | warna aksen situs |
| Kripto | `#14161C` gelap | `#000000` | warna brand koin boleh dipakai (Bitcoin `#F7931A`, Ethereum `#627EEA`) |
| Gaya Hidup, Travel | `#2F6B3B` hijau pandan | `#1D4325` | |
| Religi, Gaming, Games | pilih salah satu di atas yang belum dipakai di artikel itu | | |

Warna pendamping yang dipakai di semua kategori:

- Kuning sorotan `#FFC83D`: baris kedua judul, badge total, kotak "Tahukah kamu?".
- Krem kartu `#FFF7E6`: permukaan kartu dan kapsul kategori.
- Tinta `#1C1B18`, teks abu `#5F5E5A`.

Kontras teks minimal WCAG AA. Teks krem di atas semua warna latar di atas sudah lolos.

## Tipografi

- Judul: **Anton**, kapital semua. Baris pertama krem, baris kunci kuning `#FFC83D`
  dengan bayangan tegas `4px 4px 0` warna gelap kategori.
- Teks lain: **Plus Jakarta Sans** (karya foundry Indonesia Tokotype), 500/700/800.
- Muat dari Google Fonts:
  `https://fonts.googleapis.com/css2?family=Anton&family=Plus+Jakarta+Sans:wght@500;700;800&display=swap`
- Nada tulisan santai ala blog ("kamu", "nggak"), kalimat pendek, tanpa em dash.

## Aset: semuanya asli, tidak ada yang digambar AI

- **Ilustrasi 3D / ikon**: Microsoft Fluent Emoji (lisensi MIT) lewat Iconify:
  `https://api.iconify.design/fluent-emoji/<nama>.svg`. Contoh yang sudah dipakai:
  `hot-beverage`, `coin`, `gear`, `house`, `chair`, `package`, `page-facing-up`,
  `graduation-cap`, `books`, `identification-card`, `scroll`, `camera-with-flash`,
  `light-bulb`, `mobile-phone`, `stopwatch`, `shopping-cart`, `carrot`.
  Cek dulu namanya di https://icon-sets.iconify.design/fluent-emoji/ sebelum dipakai.
- **Logo merek**: logo resmi, misalnya `https://api.iconify.design/logos/bitcoin.svg`.
  Jangan membuat logo tiruan.
- **Tutorial**: wajib screenshot asli dari situs resmi, ambil sendiri dengan browser,
  tulis sumbernya di bawah gambar ("Tangkapan layar asli: <domain>").
- **Foto**: foto asli berlisensi bebas (Wikimedia Commons, Pexels, Unsplash). Untuk
  lisensi CC BY / CC BY-SA, tulis kredit di gambar: "Foto: <nama>, <lisensi>".
- Tidak pakai emoji teks, gambar hasil generate AI, atau logo karangan.

## Data dan fakta

- Angka nyata wajib juga ada di teks artikel, dan grafis mencantumkan sumbernya
  ("Sumber: ...").
- Angka yang belum ada sumbernya ditandai jelas: `*Angka contoh, bukan harga pasar`.
- Jangan mengarang syarat, biaya, atau fakta. Kalau ragu, tulis "contoh" atau jangan tampilkan.

## Logo dan tanda tangan

Logo resmi: **Bulat M**, yaitu huruf M krem di lingkaran tinta dengan titik oranye di
kanan atas. File: `docs/grafis-contoh/logo-bulat-m.svg`.

Di setiap grafis, letakkan di pojok bawah dalam kapsul krem: simbol Bulat M 26px +
teks `melekinfo.com` (Plus Jakarta Sans 800, 13px). Logo teks lama
(serif "melek" + "info") tidak dipakai lagi di grafis.

## Bentuk sesuai isi

Pilih komposisi dari isi artikel, jangan satu template untuk semua.

| Isi | Template | Ukuran | Ciri |
|---|---|---|---|
| Rincian biaya / modal | `template-rincian-biaya.html` | 540x675 | badge total kuning miring, kartu per pos + persen + bar, urut dari terbesar |
| Syarat / berkas / ceklis | `template-ceklis.html` | 540x675 | grid 2 kolom kartu bernomor dengan ikon, kotak "Tahukah kamu?" |
| Tutorial langkah | `template-tutorial.html` | 800x500 | screenshot asli berbingkai tebal, lingkaran kuning bernomor di atasnya, kartu langkah di kanan |
| Perbandingan A vs B | `template-perbandingan.html` | 540x675 | dua logo + badge VS, baris berpasangan warna brand masing-masing, label di tengah |
| Featured image | `template-featured.html` | 600x338 | foto asli, panel warna kategori miring, judul Anton, stiker Fluent Emoji |

Daftar, jadwal, dan grafik data boleh bentuk lain, tapi tetap pakai warna, font, aset,
dan tanda tangan di atas.

## Cara render

Render HTML dengan browser headless di **skala 2x** (hasil 1080x1350, 1600x1000,
1200x676) dan **tunggu font selesai dimuat** sebelum screenshot, kalau tidak judul
Anton jatuh ke font cadangan:

```js
await page.setViewport({ width: 540, height: 675, deviceScaleFactor: 2 });
await page.goto(fileUrl, { waitUntil: 'networkidle0' });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: 'grafis.png' });
```

Di template, ganti `GANTI-DENGAN-URL-GAMBAR-ASLI.*` dengan URL foto atau screenshot asli.

Di server Hermes tidak perlu puppeteer: pakai `docs/grafis-contoh/render.sh` (terpasang di
`~/melekinfo-writer/grafis/render.sh`), yang memanggil Chromium milik Hermes dalam mode headless
di skala 2x, menolak jalan bila RAM tersedia di bawah 400 MB, dan bisa langsung menghasilkan JPG
untuk featured image (sekitar 200 KB). Alur kerjanya ada di `WRITER.md` langkah 4b di server.

Contoh yang dibuat hanya dari panduan ini (tanpa Doop): `tabungan-vs-deposito.html` dan
`featured-tabungan-deposito.html`, hasilnya `F-uji-...png` dan `G-uji-...png`.

## Cek sebelum terbit

- Tidak ada teks terpotong atau menabrak gambar, dan tidak ada ruang kosong besar.
- Font Anton dan Plus Jakarta Sans benar-benar termuat di hasil PNG.
- Semua angka punya sumber atau tanda "contoh".
- Kredit foto dan sumber screenshot tercantum.
- Tanda tangan Bulat M + melekinfo.com ada di pojok.
