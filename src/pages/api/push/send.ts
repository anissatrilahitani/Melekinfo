import type { APIRoute } from 'astro';
import { timingSafeEqual } from 'node:crypto';
import { env } from '@/lib/env';
import { articlePath, listArticles } from '@/lib/content';
import { isPushEnabled, sendToAll } from '@/lib/push';

/**
 * Dipanggil mu-plugin WordPress (jaringan internal) saat artikel Breaking terbit.
 * Dari internet, path ini diblokir di Caddyfile.
 */
export const POST: APIRoute = async ({ request }) => {
  const secret = env('REVALIDATE_SECRET');
  const given = request.headers.get('x-melekinfo-secret') ?? '';
  if (!secret || given.length !== secret.length || !timingSafeEqual(Buffer.from(given), Buffer.from(secret))) {
    return new Response('Forbidden', { status: 403 });
  }
  if (!isPushEnabled()) return Response.json({ ok: false, reason: 'PUSH_VAPID_* belum diisi' });

  const { id } = (await request.json().catch(() => ({}))) as { id?: number };
  const { items } = await listArticles({ includeIds: [Number(id)], limit: 1 });
  const article = items[0];
  if (!article) return new Response('Artikel tidak ditemukan', { status: 404 });

  const result = await sendToAll({
    title: `Breaking: ${article.title}`,
    body: article.description,
    url: articlePath(article),
    image: article.cover?.og,
    tag: `post-${article.id}`,
  });
  return Response.json({ ok: true, ...result });
};
