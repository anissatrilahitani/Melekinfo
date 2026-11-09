import { cached } from './cache';
import { env } from './env';

/**
 * Data pasar untuk ticker di bawah header, dari API publik Indodax (gratis, tanpa key, bursa
 * kripto lokal yang diawasi OJK). Satu permintaan /api/summaries memuat semua pasangan IDR.
 * - Kurs dolar memakai harga USDT/IDR: bergerak terus selama 24 jam dan selisihnya dengan kurs
 *   resmi biasanya hanya beberapa rupiah.
 * - Emas dunia per gram dihitung dari PAXG (token yang dijamin 1 troy ounce emas fisik).
 * Cache server 15 detik: seberapa pun banyak pengunjung, Indodax hanya dipanggil ~4x per menit.
 * Bila Indodax gagal, data terakhir tetap disajikan (stale-on-error); bila belum pernah ada data,
 * ticker disembunyikan (lebih baik hilang daripada tampil "0").
 */
export type Quote = { key: string; label: string; value: string; change: number | null; href: string };
export type MarketData = { quotes: Quote[]; updatedAt: string; source: string };

export const MARKET_TTL_SECONDS = 15;
export const TROY_OUNCE_GRAMS = 31.1034768;

export type IndodaxTicker = { last: string; high?: string; low?: string; buy?: string; sell?: string; [vol: string]: string | undefined };
export type IndodaxSummaries = { tickers: Record<string, IndodaxTicker | undefined>; prices_24h: Record<string, string | undefined> };

/** Ringkasan semua pasangan IDR Indodax; dipakai bersama ticker dan halaman "Harga … Hari Ini". */
export const indodaxSummaries = () =>
  cached('indodax:summaries', MARKET_TTL_SECONDS, async () => {
    const res = await fetch('https://indodax.com/api/summaries', {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) throw new Error(`Indodax ${res.status}`);
    return (await res.json()) as IndodaxSummaries;
  });

const ITEMS: { key: string; pair: string; label: string; href: string; divisor?: number }[] = [
  { key: 'usd', pair: 'usdt_idr', label: 'Dolar AS (USDT)', href: '/kurs-dolar-hari-ini/' },
  { key: 'gold', pair: 'paxg_idr', label: 'Emas dunia/gram', href: '/harga-emas-hari-ini/', divisor: TROY_OUNCE_GRAMS },
  { key: 'btc', pair: 'btc_idr', label: 'Bitcoin', href: '/harga-bitcoin-hari-ini/' },
  { key: 'eth', pair: 'eth_idr', label: 'Ethereum', href: '/harga-ethereum-hari-ini/' },
  { key: 'sol', pair: 'sol_idr', label: 'Solana', href: '/kripto/' },
  { key: 'bnb', pair: 'bnb_idr', label: 'BNB', href: '/kripto/' },
  { key: 'xrp', pair: 'xrp_idr', label: 'XRP', href: '/kripto/' },
  { key: 'doge', pair: 'doge_idr', label: 'Dogecoin', href: '/kripto/' },
];

export const formatRupiah = (n: number) => `Rp${Math.round(n).toLocaleString('id-ID')}`;
export const formatChange = (n: number) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;

/**
 * Opsional: saham/ETF AS dari Finnhub (gratis, perlu FINNHUB_API_KEY, real-time untuk pasar AS).
 * SPY dan QQQ mewakili S&P 500 dan Nasdaq-100. Di-cache 60 detik: 4 simbol = 4 panggilan per
 * menit, jauh di bawah batas paket gratis (60 per menit).
 */
const US_ITEMS = [
  { key: 'spy', symbol: 'SPY', label: 'S&P 500 (SPY)' },
  { key: 'qqq', symbol: 'QQQ', label: 'Nasdaq-100 (QQQ)' },
  { key: 'nvda', symbol: 'NVDA', label: 'Nvidia' },
  { key: 'aapl', symbol: 'AAPL', label: 'Apple' },
];

const usStocks = () =>
  cached('market:us', 60, async (): Promise<Quote[]> => {
    const token = env('FINNHUB_API_KEY');
    if (!token) return [];
    const results = await Promise.allSettled(
      US_ITEMS.map(async (it) => {
        const res = await fetch(`https://finnhub.io/api/v1/quote?symbol=${it.symbol}&token=${token}`, { signal: AbortSignal.timeout(4000) });
        if (!res.ok) throw new Error(`Finnhub ${res.status}`);
        const q = (await res.json()) as { c?: number; dp?: number | null };
        if (!q.c) throw new Error(`Finnhub ${it.symbol} kosong`);
        return {
          key: it.key,
          label: it.label,
          value: `US$${q.c.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
          change: q.dp ?? null,
          href: '/investasi/',
        } satisfies Quote;
      }),
    );
    return results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
  }).catch(() => [] as Quote[]);

async function load(): Promise<MarketData | null> {
  const data = await indodaxSummaries();

  const quotes: Quote[] = [];
  for (const it of ITEMS) {
    const last = Number(data.tickers[it.pair]?.last);
    if (!Number.isFinite(last) || last <= 0) continue;
    const prev = Number(data.prices_24h[it.pair.replace('_', '')]);
    const value = last / (it.divisor ?? 1);
    quotes.push({
      key: it.key,
      label: it.label,
      value: formatRupiah(value),
      change: Number.isFinite(prev) && prev > 0 ? ((last - prev) / prev) * 100 : null,
      href: it.href,
    });
  }
  const us = await usStocks();
  // Urutan: dolar & emas, lalu saham AS (bila ada), lalu kripto.
  quotes.splice(2, 0, ...us);
  if (!quotes.length) return null;
  return { quotes, updatedAt: new Date().toISOString(), source: us.length ? 'Indodax, Finnhub' : 'Indodax' };
}

export const marketData = () => cached('market', MARKET_TTL_SECONDS, load).catch(() => null);
