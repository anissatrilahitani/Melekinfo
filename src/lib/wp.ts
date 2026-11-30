import { env } from './env';
import { cached } from './cache';

/** Bentuk data mentah dari WordPress REST API (hanya field yang kita pakai). */
export type WpTerm = {
  id: number;
  slug: string;
  name: string;
  description: string;
  count: number;
  taxonomy: string;
  // Diisi mu-plugin melekinfo-headless (order/in_menu untuk kategori, topic untuk tag).
  meta?: { melekinfo_order?: number; melekinfo_in_menu?: boolean; melekinfo_topic?: boolean; melekinfo_lang?: string };
};
export type WpUser = {
  id: number;
  slug: string;
  name: string;
  description: string;
  url: string;
  avatar_urls?: Record<string, string>;
  /** Bio untuk English edition (mu-plugin, profil pengguna → Bio (English)). */
  melekinfo_bio_en?: string;
};
export type WpMedia = {
  id: number;
  /** ID artikel tempat media ini pertama kali diunggah. */
  post?: number | null;
  source_url: string;
  alt_text: string;
  caption?: { rendered: string };
  media_details?: { width?: number; height?: number; sizes?: Record<string, { source_url: string; width: number; height: number }> };
};
export type WpPost = {
  id: number;
  date_gmt: string;
  modified_gmt: string;
  slug: string;
  status: string;
  sticky: boolean;
  title: { rendered: string };
  excerpt: { rendered: string };
  content: { rendered: string };
  author: number;
  categories: number[];
  tags: number[];
  yoast_head_json?: { description?: string; og_image?: { url: string }[] };
  // Diisi mu-plugin melekinfo-headless.
  meta?: { melekinfo_sponsored?: boolean; melekinfo_breaking?: boolean; melekinfo_noindex?: boolean; melekinfo_lang?: string };
  _embedded?: {
    author?: WpUser[];
    'wp:featuredmedia'?: WpMedia[];
    'wp:term'?: WpTerm[][];
  };
};

export class WpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const apiBase = () => (env('WP_API_URL') || 'http://localhost:8080/wp-json').replace(/\/$/, '');

type Query = Record<string, string | number | boolean | undefined>;

async function request<T>(path: string, query: Query = {}, auth = false) {
  const url = new URL(`${apiBase()}${path}`);
  for (const [k, v] of Object.entries(query)) if (v !== undefined) url.searchParams.set(k, String(v));

  const headers: Record<string, string> = { Accept: 'application/json' };
  // Application Password WordPress, hanya untuk pratinjau draf (tidak pernah dikirim ke browser).
  if (auth) {
    headers.Authorization = `Basic ${Buffer.from(`${env('WP_APP_USER')}:${env('WP_APP_PASSWORD')}`).toString('base64')}`;
    // WordPress hanya menerima Application Password lewat HTTPS. Jaringan internal Docker memakai
    // HTTP, jadi tandai sebagai HTTPS (wp-config menyalakan $_SERVER['HTTPS'] dari header ini).
    headers['X-Forwarded-Proto'] = 'https';
  }

  const res = await fetch(url, { headers, signal: AbortSignal.timeout(Number(env('WP_TIMEOUT_MS')) || 10_000) });
  if (!res.ok) throw new WpError(res.status, `WordPress ${res.status} untuk ${url.pathname}`);
  return {
    data: (await res.json()) as T,
    total: Number(res.headers.get('X-WP-Total') ?? 0),
    totalPages: Number(res.headers.get('X-WP-TotalPages') ?? 1),
  };
}

/** GET publik yang di-cache. Cache dibersihkan oleh webhook /api/revalidate saat konten berubah. */
export const wpGet = <T>(path: string, query: Query = {}, ttlSeconds = 300) =>
  cached(`wp:${path}?${new URLSearchParams(query as Record<string, string>)}`, ttlSeconds, () => request<T>(path, query));

/** POST server-ke-server ke endpoint mu-plugin, diamankan dengan secret bersama. */
export async function wpPostSecret(path: string) {
  const res = await fetch(`${apiBase()}${path}`, {
    method: 'POST',
    headers: { 'X-Melekinfo-Secret': env('REVALIDATE_SECRET') },
    signal: AbortSignal.timeout(5_000),
  });
  return res.ok;
}

/** GET terautentikasi tanpa cache (pratinjau draf). */
export const wpGetAuth = <T>(path: string, query: Query = {}) => request<T>(path, query, true);
