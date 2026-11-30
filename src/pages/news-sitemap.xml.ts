import type { APIRoute } from 'astro';
import { SITE } from '@/site.config';
import { articlePath, listArticles } from '@/lib/content';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// Aturan Google News: hanya artikel 2 hari terakhir. Advertorial tidak boleh masuk Google News.
const MAX_AGE_MS = 48 * 3_600_000;

export const GET: APIRoute = async ({ site }) => {
  const [{ items: id }, { items: en }] = await Promise.all([listArticles({ limit: 100 }), listArticles({ limit: 100, lang: 'en' })]);
  const items = [...id, ...en];
  const fresh = items.filter((a) => !a.sponsored && !a.noindex && Date.now() - a.publishedAt.valueOf() < MAX_AGE_MS);

  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">',
    ...fresh.map(
      (a) =>
        `<url><loc>${esc(new URL(articlePath(a), site).href)}</loc><news:news><news:publication><news:name>${esc(SITE.name)}</news:name><news:language>${a.lang}</news:language></news:publication><news:publication_date>${a.publishedAt.toISOString()}</news:publication_date><news:title>${esc(a.title)}</news:title></news:news></url>`,
    ),
    '</urlset>',
  ].join('\n');

  return new Response(body, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=300' },
  });
};
