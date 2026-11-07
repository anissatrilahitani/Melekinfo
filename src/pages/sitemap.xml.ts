import type { APIRoute } from 'astro';
import { getCategories, sitemapEntries } from '@/lib/content';

const STATIC_PATHS = ['/', '/tentang/', '/redaksi/', '/kontak/', '/pasang-iklan/', '/kebijakan-privasi/', '/disclaimer/', '/syarat-ketentuan/', '/pedoman-media-siber/', '/indeks/'];
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

export const GET: APIRoute = async ({ site }) => {
  const [articles, categories] = await Promise.all([sitemapEntries(), getCategories()]);
  const url = (path: string, lastmod?: Date) =>
    `<url><loc>${esc(new URL(path, site).href)}</loc>${lastmod ? `<lastmod>${lastmod.toISOString()}</lastmod>` : ''}</url>`;

  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...STATIC_PATHS.map((p) => url(p)),
    ...categories.filter((c) => c.count > 0).map((c) => url(`/${c.slug}/`)),
    ...articles.map((a) => url(a.path, a.updatedAt)),
    '</urlset>',
  ].join('\n');

  return new Response(body, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=600' },
  });
};
