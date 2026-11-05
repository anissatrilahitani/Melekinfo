import type { APIRoute } from 'astro';
import { wpPostSecret } from '@/lib/wp';

const BOT = /bot|crawl|spider|slurp|headless|lighthouse|curl|wget|python|httpclient/i;

/** Vote "Apakah artikel ini membantu?", diteruskan ke WordPress di jaringan internal. */
export const POST: APIRoute = async ({ request }) => {
  let body: { id?: unknown; vote?: unknown } = {};
  try {
    body = await request.json();
  } catch {}
  const id = Number(body.id);
  const vote = body.vote === 'up' || body.vote === 'down' ? body.vote : null;
  if (!Number.isInteger(id) || id <= 0 || !vote || BOT.test(request.headers.get('user-agent') ?? '')) {
    return new Response(null, { status: 204 });
  }
  await wpPostSecret(`/melekinfo/v1/feedback/${id}?vote=${vote}`).catch(() => false);
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
};
