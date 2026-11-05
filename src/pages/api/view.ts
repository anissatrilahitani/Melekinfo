import type { APIRoute } from 'astro';
import { wpPostSecret } from '@/lib/wp';

// Crawler dan bot tidak dihitung sebagai pembaca.
const BOT = /bot|crawl|spider|slurp|facebookexternalhit|preview|headless|lighthouse|curl|wget|python|httpclient/i;

/**
 * Dipanggil sekali per artikel per sesi browser (lihat ArticleView). Diteruskan ke
 * WordPress di jaringan internal, sehingga WordPress tidak perlu dibuka untuk publik.
 */
export const POST: APIRoute = async ({ request }) => {
  const id = Number(await request.text());
  if (!Number.isInteger(id) || id <= 0 || BOT.test(request.headers.get('user-agent') ?? '')) {
    return new Response(null, { status: 204 });
  }
  await wpPostSecret(`/melekinfo/v1/view/${id}`).catch(() => false);
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
};
