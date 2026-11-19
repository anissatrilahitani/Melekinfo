import { defineMiddleware } from 'astro:middleware';
import { loadAffiliateBanners } from '@/lib/banners';
import { loadSocialLinks } from '@/lib/social';
import { EN_SEGMENTS } from '@/lib/i18n';

// Nama segmen pertama dari rute statis (bukan [param]), dibaca dari daftar file halaman saat build.
const PAGE_FILES = Object.keys(import.meta.glob('./pages/**/*.{astro,ts}'));
const firstSegment = (file: string) => file.replace(/^\.\/pages\//, '').split('/')[0].replace(/\.(astro|ts)$/, '');
/** Halaman khusus English edition (src/pages/en/*), dirender apa adanya. */
const EN_PAGES = new Set(PAGE_FILES.filter((f) => f.startsWith('./pages/en/')).map((f) => firstSegment(f.replace('./pages/en/', './pages/'))));
/** Rute statis edisi Indonesia (jadwal sholat, kalkulator, dll.): tidak punya versi /en/. */
const ID_ONLY = new Set(PAGE_FILES.filter((f) => !f.startsWith('./pages/en/')).map(firstSegment).filter((s) => !s.startsWith('[')));
// Rute bersama yang boleh dipakai English edition lewat /en/... (feed RSS mengikuti bahasa).
// Rute berbahasa Indonesia (penulis, cari, tersimpan) hanya lewat nama English-nya.
const SHARED = new Set(['index', 'rss.xml']);

/**
 * English edition: /en/... dirender rute yang sama dengan edisi Indonesia (rewrite internal),
 * dengan Astro.locals.lang = 'en'. Mengembalikan path internal, atau null bila tidak ada padanannya.
 */
function englishTarget(pathname: string): string | null | undefined {
  if (pathname !== '/en/' && !pathname.startsWith('/en/')) return undefined;
  const rest = pathname.slice(3);
  const [, first = ''] = rest.split('/');
  if (EN_PAGES.has(first || 'index')) return undefined; // halaman /en/about/ dll.
  if (!first) return '/';
  if (EN_SEGMENTS[first]) return rest.replace(`/${first}`, `/${EN_SEGMENTS[first]}`);
  if (ID_ONLY.has(first) && !SHARED.has(first)) return null;
  return rest; // /en/<kategori>/... → /<kategori>/...
}

export const onRequest = defineMiddleware(async (ctx, next) => {
  // Satu URL per halaman: /artikel → /artikel/ (301). Tanpa ini kedua versi tampil dengan canonical
  // berbeda, dan Google bisa menganggapnya dua halaman duplikat. File (.xml, .txt) dan API dikecualikan.
  const { pathname, search } = ctx.url;
  if ((ctx.request.method === 'GET' || ctx.request.method === 'HEAD') && pathname !== '/' && !pathname.endsWith('/')
    && !/\.[a-z0-9]+$/i.test(pathname) && !/^\/(api|_)/.test(pathname)) {
    return ctx.redirect(`${pathname}/${search}`, 301);
  }
  const target = englishTarget(pathname);
  ctx.locals.lang = target !== undefined || pathname.startsWith('/en/') ? 'en' : 'id';
  // Banner iklan dan media sosial dari WordPress (cache 5 menit) harus siap sebelum halaman dirender.
  if (ctx.request.method === 'GET' && !ctx.url.pathname.startsWith('/api/')) await Promise.all([loadAffiliateBanners(), loadSocialLinks()]);
  // Halaman edisi Indonesia yang tidak punya versi English: arahkan ke rute yang pasti 404.
  const res = await (target === undefined ? next() : next(`${target ?? '/en-not-found/'}${search}`));

  if (ctx.request.method === 'GET' && res.status === 200 && !res.headers.has('Cache-Control')) {
    // Browser selalu meminta versi terbaru (artikel baru langsung terlihat tanpa harus refresh).
    // Jangan pakai stale-while-revalidate di sini: Chrome/Edge ikut menerapkannya dan menampilkan
    // halaman lama dulu. Server tetap cepat karena data WordPress sudah di-cache di memori aplikasi.
    res.headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
    // Bila nanti memakai CDN (mis. Cloudflare), cache di CDN saja; header ini tidak dibaca browser.
    res.headers.set('CDN-Cache-Control', 'max-age=60');
  }
  res.headers.set('X-Content-Type-Options', 'nosniff');
  res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  return res;
});
