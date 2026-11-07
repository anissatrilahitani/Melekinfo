import { defineMiddleware } from 'astro:middleware';
import { loadAffiliateBanners } from '@/lib/banners';
import { loadSocialLinks } from '@/lib/social';

export const onRequest = defineMiddleware(async (ctx, next) => {
  // Banner iklan dan media sosial dari WordPress (cache 5 menit) harus siap sebelum halaman dirender.
  if (ctx.request.method === 'GET' && !ctx.url.pathname.startsWith('/api/')) await Promise.all([loadAffiliateBanners(), loadSocialLinks()]);
  const res = await next();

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
