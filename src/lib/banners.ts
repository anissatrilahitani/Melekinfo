import { wpGet } from './wp';

/** Banner iklan dari wp-admin → Banner Iklan (endpoint mu-plugin /melekinfo/v1/banners). */
export type AffiliateBanner = {
  id?: number;
  campaign: string;
  /** Kode iklan jaringan iklan (mis. Adsterra); bila ada, src/href kosong. */
  code?: string | null;
  href: string;
  src: string;
  width: number;
  height: number;
  placements: string[];
  until?: string | null;
};

let current: AffiliateBanner[] = [];

/**
 * Dipanggil middleware di awal setiap request, supaya `affiliateBanners()` di site.config tetap
 * sinkron dipakai komponen. Cache 5 menit, dibersihkan webhook revalidate saat banner disimpan.
 * Bila WordPress tidak bisa dihubungi, daftar terakhir tetap dipakai.
 */
export async function loadAffiliateBanners() {
  try {
    current = (await wpGet<AffiliateBanner[]>('/melekinfo/v1/banners')).data;
  } catch (err) {
    console.warn('[banners] gagal memuat banner iklan:', (err as Error).message);
  }
}

export const loadedAffiliateBanners = () => current;
export { bannerKey, bannerCodeDocument } from './banner-shared';

