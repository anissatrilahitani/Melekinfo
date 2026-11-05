import { defineMiddleware } from 'astro:middleware';

export const onRequest = defineMiddleware(async (ctx, next) => {
  const res = await next();

  if (ctx.request.method === 'GET' && res.status === 200 && !res.headers.has('Cache-Control')) {
    // Siap untuk CDN gratis (mis. Cloudflare) di depan server: cache 5 menit, sajikan versi lama sambil revalidasi.
    res.headers.set('Cache-Control', 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400');
  }
  res.headers.set('X-Content-Type-Options', 'nosniff');
  res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  return res;
});
