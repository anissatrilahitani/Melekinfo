import { cached } from './cache';

/**
 * Jadwal salat 518 kabupaten/kota dari API publik MyQuran (gratis, tanpa key), yang bersumber
 * dari data Bimas Islam Kementerian Agama RI. Daftar kota di-cache 1 hari, jadwal bulanan 12 jam.
 */
const API = 'https://api.myquran.com/v2/sholat';

export type City = {
  id: string;
  slug: string;
  /** Nama lengkap, mis. "Kota Bandung", "Kabupaten Bandung Barat". */
  name: string;
  /** Nama untuk judul, mis. "Bandung" (kota) atau "Kabupaten Bandung". */
  short: string;
};

export type PrayerDay = {
  date: string;
  imsak: string;
  subuh: string;
  terbit: string;
  dhuha: string;
  dzuhur: string;
  ashar: string;
  maghrib: string;
  isya: string;
};

export type Schedule = { province: string; days: PrayerDay[] };

export const PRAYERS = [
  { key: 'imsak', label: 'Imsak' },
  { key: 'subuh', label: 'Subuh' },
  { key: 'terbit', label: 'Terbit' },
  { key: 'dhuha', label: 'Dhuha' },
  { key: 'dzuhur', label: 'Dzuhur' },
  { key: 'ashar', label: 'Ashar' },
  { key: 'maghrib', label: 'Maghrib' },
  { key: 'isya', label: 'Isya' },
] as const;

/** Waktu salat wajib (untuk hitung mundur "menuju …"); imsak, terbit, dhuha hanya penanda waktu. */
export const MANDATORY = new Set(['subuh', 'dzuhur', 'ashar', 'maghrib', 'isya']);

const title = (s: string) => s.toLowerCase().replace(/(^|[\s(-])\p{L}/gu, (m) => m.toUpperCase());
const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

function toCity(id: string, raw: string): City {
  const clean = raw.replace(/\s+/g, ' ').trim();
  if (clean.startsWith('KOTA ')) {
    const base = title(clean.slice(5));
    return { id, slug: slugify(base), name: `Kota ${base}`, short: base };
  }
  if (clean.startsWith('KAB. ')) {
    const base = title(clean.slice(5));
    return { id, slug: `kabupaten-${slugify(base)}`, name: `Kabupaten ${base}`, short: `Kabupaten ${base}` };
  }
  // Mis. "PULAU TAMBELAN KAB. BINTAN" → "Pulau Tambelan, Kabupaten Bintan".
  const name = title(clean.replace(/ KAB\. /, ', Kabupaten '));
  return { id, slug: slugify(name), name, short: name };
}

export const listCities = () =>
  cached('prayer:cities', 86_400, async (): Promise<City[]> => {
    const res = await fetch(`${API}/kota/semua`, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`MyQuran ${res.status}`);
    const data = (await res.json()) as { data: { id: string; lokasi: string }[] };
    // Sumber kadang memuat kota yang sama dua kali (mis. Kota Sofifi): satu halaman per slug.
    const bySlug = new Map<string, City>();
    for (const c of data.data.map((c) => toCity(c.id, c.lokasi))) if (!bySlug.has(c.slug)) bySlug.set(c.slug, c);
    return [...bySlug.values()].sort((a, b) => a.short.localeCompare(b.short, 'id'));
  });

export async function getCity(slug: string) {
  return (await listCities()).find((c) => c.slug === slug);
}

export const getSchedule = (cityId: string, year: number, month: number) =>
  cached(`prayer:${cityId}:${year}-${month}`, 43_200, async (): Promise<Schedule> => {
    const res = await fetch(`${API}/jadwal/${cityId}/${year}/${String(month).padStart(2, '0')}`, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`MyQuran ${res.status}`);
    const data = (await res.json()) as { status: boolean; data: { daerah: string; jadwal: (PrayerDay & { tanggal: string })[] } };
    if (!data.status || !data.data?.jadwal?.length) throw new Error('MyQuran: jadwal kosong');
    return {
      province: title(data.data.daerah),
      days: data.data.jadwal.map(({ tanggal: _t, ...d }) => d),
    };
  });

const WIT = /maluku|papua/i;
const WITA = /bali|nusa tenggara|sulawesi|gorontalo|kalimantan (selatan|timur|utara)/i;

/** Zona waktu dari provinsi: WIB (UTC+7), WITA (UTC+8), WIT (UTC+9). */
export function zoneOf(province: string) {
  if (WIT.test(province)) return { label: 'WIT', tz: 'Asia/Jayapura', offset: 9 };
  if (WITA.test(province)) return { label: 'WITA', tz: 'Asia/Makassar', offset: 8 };
  return { label: 'WIB', tz: 'Asia/Jakarta', offset: 7 };
}

/** Tanggal hari ini (YYYY-MM-DD) di zona waktu tertentu. */
export const todayIn = (tz: string) => new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date());

/** Kota yang paling banyak dicari, untuk tautan cepat. */
export const POPULAR_SLUGS = [
  'jakarta', 'surabaya', 'bandung', 'medan', 'semarang', 'makassar', 'palembang', 'yogyakarta',
  'tangerang', 'bekasi', 'depok', 'bogor', 'malang', 'denpasar', 'pekanbaru', 'padang',
  'banjarmasin', 'balikpapan', 'pontianak', 'manado', 'samarinda', 'batam', 'surakarta', 'banda-aceh',
];
