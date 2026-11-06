/**
 * Gerak halus di seluruh situs. Sengaja minimal supaya pembaca nyaman:
 * - Elemen [data-reveal] di bawah lipatan muncul pelan (fade + naik 12px) saat digulir, sekali saja.
 *   Yang sudah terlihat saat halaman dibuka tidak dianimasikan, agar headline tidak "berkedip".
 * - Gambar lazy memudar masuk setelah selesai dimuat, bukan muncul tiba-tiba.
 * - Header mendapat bayangan tipis setelah halaman digulir.
 * Semua dimatikan bila pengguna memilih "kurangi gerakan" di sistem operasinya.
 */
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const STAGGER_MS = 70;
const MAX_DELAY_MS = 280;

// Cek posisi langsung di event scroll (bukan IntersectionObserver): IO bisa tertunda di tab latar
// atau WebView tertentu, dan konten yang tersembunyi selamanya jauh lebih buruk daripada tanpa animasi.
function revealOnScroll() {
  let pending = [...document.querySelectorAll<HTMLElement>('[data-reveal]')].filter(
    (el) => el.getBoundingClientRect().top >= innerHeight,
  );
  if (!pending.length) return;
  pending.forEach((el) => el.classList.add('reveal'));

  const check = () => {
    const limit = innerHeight * 0.94;
    let shown = 0;
    pending = pending.filter((el) => {
      if (el.getBoundingClientRect().top > limit) return true;
      // Elemen yang masuk bersamaan (mis. dua kolom) diberi jeda bertingkat.
      el.style.setProperty('--reveal-delay', `${Math.min(shown++ * STAGGER_MS, MAX_DELAY_MS)}ms`);
      el.classList.add('is-in');
      return false;
    });
    if (!pending.length) {
      removeEventListener('scroll', check);
      removeEventListener('resize', check);
    }
  };
  addEventListener('scroll', check, { passive: true });
  addEventListener('resize', check, { passive: true });
  // Lompat via tautan #anchor atau pemulihan posisi scroll saat kembali ke halaman.
  addEventListener('load', check, { once: true });
}

function fadeInImages() {
  for (const img of document.querySelectorAll<HTMLImageElement>('main img[loading="lazy"]')) {
    if (img.complete) continue;
    img.classList.add('img-fade');
    const done = () => img.classList.add('is-loaded');
    img.addEventListener('load', done, { once: true });
    img.addEventListener('error', done, { once: true });
  }
}

function headerShadow() {
  const header = document.querySelector<HTMLElement>('body > header');
  if (!header) return;
  let scrolled = false;
  const update = () => {
    const now = scrollY > 8;
    if (now !== scrolled) header.toggleAttribute('data-scrolled', (scrolled = now));
  };
  addEventListener('scroll', update, { passive: true });
  update();
}

headerShadow();
if (!reduce) {
  revealOnScroll();
  fadeInImages();
}

export {};
