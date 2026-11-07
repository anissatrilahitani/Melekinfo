import { defineMiddleware } from 'astro:middleware';
import { loadAffiliateBanners } from '@/lib/banners';

export const onRequest = defineMiddleware(async (ctx, next) => {
  // Banner iklan dari WordPress (cache 5 menit) harus siap sebelum halaman dirender.
  if (ctx.request.method === 'GET' && !ctx.url.pathname.startsWith('/api/')) await loadAffiliateBanners();
  const res = await next();

  if (ctx.request.method === 'GET' && res.status === 200 && !res.headers.has('Cache-Control')) {
    // Siap untuk CDN gratis (mis. Cloudflare) di depan server: cache 5 menit, sajikan versi lama sambil revalidasi.
    res.headers.set('Cache-Control', 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400');
  }
  res.headers.set('X-Content-Type-Options', 'nosniff');
  res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  return res;
});
