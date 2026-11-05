import type { APIRoute } from 'astro';
import { wpPostSecret } from '@/lib/wp';

// Crawler dan bot tidak dihitung sebagai pembaca.
const BOT = /bot|crawl|spider|slurp|facebookexternalhit|preview|headless|lighthouse|curl|wget|python|httpclient/i;

// Satu view per IP per artikel per 30 menit, supaya angka Terpopuler tidak mudah dicurangi
// dengan memanggil endpoint ini berulang-ulang (pembatasan di browser saja bisa dilewati).
const WINDOW_MS = 30 * 60 * 1000;
const MAX_KEYS = 50_000;
const seen = new Map<string, number>();

function firstInWindow(key: string) {
  const now = Date.now();
  const last = seen.get(key);
  if (last && now - last < WINDOW_MS) return false;
  if (seen.size >= MAX_KEYS) {
    // Buang entri yang sudah kedaluwarsa; bila masih penuh, buang yang paling lama.
    for (const [k, t] of seen) if (now - t >= WINDOW_MS) seen.delete(k);
    if (seen.size >= MAX_KEYS) seen.delete(seen.keys().next().value!);
  }
  seen.set(key, now);
  return true;
}

/**
 * Dipanggil sekali per artikel per sesi browser (lihat ArticleView). Diteruskan ke
 * WordPress di jaringan internal, sehingga WordPress tidak perlu dibuka untuk publik.
 */
export const POST: APIRoute = async ({ request, clientAddress }) => {
  const id = Number(await request.text());
  if (!Number.isInteger(id) || id <= 0 || BOT.test(request.headers.get('user-agent') ?? '')) {
    return new Response(null, { status: 204 });
  }
  if (firstInWindow(`${clientAddress}:${id}`)) {
    await wpPostSecret(`/melekinfo/v1/view/${id}`).catch(() => false);
  }
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
};
