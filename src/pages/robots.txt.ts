import type { APIRoute } from 'astro';

export const GET: APIRoute = ({ site }) =>
  new Response(
    ['User-agent: *', 'Allow: /', 'Disallow: /cari/', 'Disallow: /preview', 'Disallow: /api/', '', `Sitemap: ${new URL('sitemap.xml', site).href}`, `Sitemap: ${new URL('news-sitemap.xml', site).href}`, ''].join('\n'),
    { headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
  );
