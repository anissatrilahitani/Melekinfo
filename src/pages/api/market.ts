import type { APIRoute } from 'astro';
import { MARKET_TTL_SECONDS, marketData } from '@/lib/market';

/** Data ticker pasar untuk pembaruan otomatis di browser (lihat MarketTicker.astro). */
export const GET: APIRoute = async () => {
  const data = await marketData();
  if (!data) return new Response(null, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  return Response.json(data, { headers: { 'Cache-Control': `public, max-age=${MARKET_TTL_SECONDS}` } });
};
