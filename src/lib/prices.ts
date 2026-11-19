import { cached } from './cache';
import { indodaxSummaries, TROY_OUNCE_GRAMS } from './market';

/**
 * Data halaman "Harga … Hari Ini". Sumber gratis tanpa API key:
 * - Harga terkini & riwayat harian kripto dan emas: Indodax (bursa kripto lokal diawasi OJK).
 *   Emas memakai PAXG (token yang dijamin 1 troy ounce emas fisik), dikonversi ke per gram.
 * - Kurs dolar: harga USDT/IDR Indodax (bergerak 24 jam) + kurs referensi harian Bank Sentral
 *   Eropa lewat Frankfurter (resmi, diperbarui sekali sehari pada hari kerja).
 */
export type AssetKey = 'bitcoin' | 'ethereum' | 'emas' | 'dolar';

export type Asset = {
  key: AssetKey;
  /** Nama untuk judul, mis. "Bitcoin". */
  name: string;
  path: string;
  /** Satuan harga, mis. "per BTC", "per gram". */
  unit: string;
  /** Kunci item di /api/market untuk pembaruan otomatis di browser. */
  liveKey: string;
  pair: string;
  historySymbol?: string;
  divisor?: number;
  category: { slug: string; name: string };
  /** Tabel konversi: jumlah satuan dan labelnya. */
  amounts: { qty: number; label: string }[];
};

export const ASSETS: Record<AssetKey, Asset> = {
  bitcoin: {
    key: 'bitcoin',
    name: 'Bitcoin',
    path: '/harga-bitcoin-hari-ini/',
    unit: 'per BTC',
    liveKey: 'btc',
    pair: 'btc_idr',
    historySymbol: 'BTCIDR',
    category: { slug: 'kripto', name: 'Kripto' },
    amounts: [0.0001, 0.001, 0.01, 0.1, 0.5, 1].map((qty) => ({ qty, label: `${qty.toLocaleString('id-ID', { maximumFractionDigits: 4 })} BTC` })),
  },
  ethereum: {
    key: 'ethereum',
    name: 'Ethereum',
    path: '/harga-ethereum-hari-ini/',
    unit: 'per ETH',
    liveKey: 'eth',
    pair: 'eth_idr',
    historySymbol: 'ETHIDR',
    category: { slug: 'kripto', name: 'Kripto' },
    amounts: [0.001, 0.01, 0.1, 0.5, 1, 5].map((qty) => ({ qty, label: `${qty.toLocaleString('id-ID', { maximumFractionDigits: 4 })} ETH` })),
  },
  emas: {
    key: 'emas',
    name: 'Emas',
    path: '/harga-emas-hari-ini/',
    unit: 'per gram',
    liveKey: 'gold',
    pair: 'paxg_idr',
    historySymbol: 'PAXGIDR',
    divisor: TROY_OUNCE_GRAMS,
    category: { slug: 'investasi', name: 'Investasi' },
    amounts: [0.5, 1, 2, 5, 10, 25, 50, 100].map((qty) => ({ qty, label: `${qty.toLocaleString('id-ID')} gram` })),
  },
  dolar: {
    key: 'dolar',
    name: 'Dolar AS',
    path: '/kurs-dolar-hari-ini/',
    unit: 'per US$1',
    liveKey: 'usd',
    pair: 'usdt_idr',
    category: { slug: 'investasi', name: 'Investasi' },
    amounts: [1, 10, 50, 100, 500, 1000, 10000].map((qty) => ({ qty, label: `US$${qty.toLocaleString('id-ID')}` })),
  },
};

export type Point = { date: string; close: number };
export type Detail = {
  price: number;
  change24h: number | null;
  high24h: number | null;
  low24h: number | null;
  updatedAt: Date;
  history: Point[];
  /** Hanya untuk dolar: kurs referensi resmi terakhir. */
  official?: { rate: number; date: string } | null;
};

const num = (v: string | undefined) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** Riwayat harian (30–45 hari), di-cache 1 jam. Tanggal dalam format YYYY-MM-DD. */
const history = (a: Asset) =>
  cached(`history:${a.key}`, 3600, async (): Promise<Point[]> => {
    if (a.key === 'dolar') {
      const from = new Date(Date.now() - 45 * 86_400_000).toISOString().slice(0, 10);
      const res = await fetch(`https://api.frankfurter.dev/v1/${from}..?from=USD&to=IDR`, { signal: AbortSignal.timeout(5000) });
      if (!res.ok) throw new Error(`Frankfurter ${res.status}`);
      const data = (await res.json()) as { rates: Record<string, { IDR: number }> };
      return Object.entries(data.rates).map(([date, r]) => ({ date, close: r.IDR }));
    }
    const to = Math.floor(Date.now() / 1000);
    const from = to - 32 * 86_400;
    const res = await fetch(`https://indodax.com/tradingview/history_v2?symbol=${a.historySymbol}&tf=1D&from=${from}&to=${to}`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`Indodax history ${res.status}`);
    const rows = (await res.json()) as { Time: number; Close: number }[];
    return rows
      .filter((r) => r.Close > 0)
      .map((r) => ({ date: new Date(r.Time * 1000).toISOString().slice(0, 10), close: r.Close / (a.divisor ?? 1) }));
  });

/** Kurs referensi resmi terakhir (ECB lewat Frankfurter), di-cache 1 jam. */
const officialUsd = () =>
  cached('official:usd', 3600, async () => {
    const res = await fetch('https://api.frankfurter.dev/v1/latest?from=USD&to=IDR', { signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error(`Frankfurter ${res.status}`);
    const data = (await res.json()) as { date: string; rates: { IDR: number } };
    return { rate: data.rates.IDR, date: data.date };
  });

export async function assetDetail(a: Asset): Promise<Detail | null> {
  const [summaries, hist, official] = await Promise.all([
    indodaxSummaries().catch(() => null),
    history(a).catch(() => [] as Point[]),
    a.key === 'dolar' ? officialUsd().catch(() => null) : Promise.resolve(undefined),
  ]);
  const t = summaries?.tickers[a.pair];
  const d = a.divisor ?? 1;
  const last = num(t?.last);
  if (!last) return null;
  const prev = num(summaries?.prices_24h[a.pair.replace('_', '')]);
  return {
    price: last / d,
    change24h: prev ? ((last - prev) / prev) * 100 : null,
    high24h: num(t?.high) ? num(t?.high)! / d : null,
    low24h: num(t?.low) ? num(t?.low)! / d : null,
    updatedAt: new Date(),
    history: hist,
    official,
  };
}

/** Perubahan persen dari titik `days` hari lalu di riwayat ke harga sekarang. */
export function changeOver(history: Point[], price: number, days: number) {
  if (history.length < 2) return null;
  const target = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
  const base = [...history].reverse().find((p) => p.date <= target) ?? history[0];
  return base.close > 0 ? ((price - base.close) / base.close) * 100 : null;
}

/** Rupiah lengkap: Rp1.379.297.000 (pecahan hanya untuk nilai kecil). */
export function rupiah(n: number) {
  const digits = n < 100 ? 2 : 0;
  return `Rp${n.toLocaleString('id-ID', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

/** Rupiah ringkas untuk kalimat: Rp1,38 miliar, Rp40,6 juta. */
export function rupiahShort(n: number) {
  if (n >= 1e9) return `Rp${(n / 1e9).toLocaleString('id-ID', { maximumFractionDigits: 2 })} miliar`;
  if (n >= 1e6) return `Rp${(n / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 })} juta`;
  return rupiah(n);
}

export const percent = (n: number) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
