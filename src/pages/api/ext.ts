import type { APIRoute } from 'astro';
import { cached } from '@/lib/cache';

/**
 * Proxy data pasar kripto untuk halaman Zona Bitcoin. Sebagian operator seluler memblokir
 * Binance/Bybit, jadi browser pengunjung mengambil lewat domain kita dan server yang menghubungi
 * sumbernya. Hanya host dan path pada daftar putih di bawah yang diteruskan (bukan open proxy).
 * Hasil di-cache di server; bila sumber gagal, data lama tetap disajikan (stale-on-error).
 */
const SOURCES: Record<string, { base: string; paths: RegExp }> = {
  binance: { base: 'https://data-api.binance.vision', paths: /^\/api\/v3\/(klines|ticker\/price)$/ },
  fapi: { base: 'https://fapi.binance.com', paths: /^\/fapi\/v1\/fundingRate$/ },
  bybit: { base: 'https://api.bybit.com', paths: /^\/v5\/market\/(open-interest|account-ratio)$/ },
  fng: { base: 'https://api.alternative.me', paths: /^\/fng\/$/ },
  cm: { base: 'https://community-api.coinmetrics.io', paths: /^\/v4\/timeseries\/asset-metrics$/ },
};

const ttlFor = (path: string) => (path.endsWith('/ticker/price') ? 10 : 1800);
const NO_STORE = { 'Cache-Control': 'no-store' };

export const GET: APIRoute = async ({ url }) => {
  const src = SOURCES[url.searchParams.get('h') ?? ''];
  const path = url.searchParams.get('p') ?? '';
  if (!src || !src.paths.test(path)) return new Response('Not found', { status: 404, headers: NO_STORE });

  const target = new URL(src.base + path);
  for (const [k, v] of url.searchParams) {
    if (k !== 'h' && k !== 'p' && v.length <= 200) target.searchParams.set(k, v);
  }
  const ttl = ttlFor(path);
  try {
    const body = await cached(`ext:${target}`, ttl, async () => {
      const res = await fetch(target, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
      if (!res.ok) throw new Error(`upstream ${res.status}`);
      return await res.text();
    });
    return new Response(body, {
      headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${Math.min(ttl, 300)}` },
    });
  } catch {
    return new Response('Bad gateway', { status: 502, headers: NO_STORE });
  }
};
