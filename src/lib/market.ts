import { cached } from './cache';

/**
 * Data pasar untuk strip di bawah header: harga kripto (CoinGecko) dan kurs rupiah
 * (ExchangeRate-API). Keduanya gratis tanpa API key. Item yang gagal dimuat dilewati,
 * dan bila semuanya gagal strip tidak ditampilkan (lebih baik hilang daripada tampil "0").
 */
export type Quote = { label: string; value: string; change: number | null; href: string };
export type MarketData = { quotes: Quote[]; updatedAt: Date; sources: string[] };

const TIMEOUT_MS = 2500;

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json() as Promise<T>;
}

const number = (n: number, digits = 0) => n.toLocaleString('id-ID', { minimumFractionDigits: digits, maximumFractionDigits: digits });

type CoinGecko = Record<'bitcoin' | 'ethereum', { usd: number; usd_24h_change?: number } | undefined>;
type ErApi = { result: string; rates?: Record<string, number> };

export const marketData = () =>
  cached('market', 300, async (): Promise<MarketData | null> => {
    const [coins, fx] = await Promise.allSettled([
      getJson<CoinGecko>('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum&vs_currencies=usd&include_24hr_change=true'),
      getJson<ErApi>('https://open.er-api.com/v6/latest/USD'),
    ]);

    const quotes: Quote[] = [];
    const sources: string[] = [];
    if (fx.status === 'fulfilled' && fx.value.rates?.IDR) {
      quotes.push({ label: 'USD/IDR', value: `Rp${number(fx.value.rates.IDR)}`, change: null, href: '/investasi/' });
      sources.push('ExchangeRate-API');
    }
    if (coins.status === 'fulfilled') {
      const before = quotes.length;
      for (const [id, label] of [['bitcoin', 'Bitcoin'], ['ethereum', 'Ethereum']] as const) {
        const c = coins.value[id];
        if (c?.usd) quotes.push({ label, value: `US$${number(c.usd)}`, change: c.usd_24h_change ?? null, href: '/kripto/' });
      }
      if (quotes.length > before) sources.push('CoinGecko');
    }
    return quotes.length ? { quotes, updatedAt: new Date(), sources } : null;
  }).catch(() => null);

export const formatChange = (n: number) => `${n >= 0 ? '+' : '−'}${number(Math.abs(n), 2)}%`;
