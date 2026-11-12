import type { APIRoute } from 'astro';
import { articlePath, listArticles } from '@/lib/content';
import { formatDate } from '@/lib/text';
import type { Lang } from '@/lib/i18n';

/** Saran pencarian saat mengetik (maks. 6). Hasil di-cache lewat lapisan data. */
export const GET: APIRoute = async ({ url }) => {
  const q = (url.searchParams.get('q') ?? '').trim().slice(0, 100);
  if (q.length < 2) return Response.json([]);
  const lang: Lang = url.searchParams.get('lang') === 'en' ? 'en' : 'id';
  const { items } = await listArticles({ search: q, limit: 6, lang }).catch(() => ({ items: [] }));
  return Response.json(
    items.map((a) => ({
      title: a.title,
      href: articlePath(a),
      category: a.categoryName,
      date: formatDate(a.publishedAt, lang),
      image: a.cover?.src ?? '',
    })),
    { headers: { 'Cache-Control': 'public, max-age=60' } },
  );
};
