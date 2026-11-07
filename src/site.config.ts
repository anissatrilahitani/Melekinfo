import { env } from '@/lib/env';
import affiliateBannersData from '@/data/affiliate-banners.json';

export const SITE = {
  name: 'MelekInfo',
  tagline: 'Berita dan panduan yang bikin kamu melek informasi',
  description:
    'MelekInfo menyajikan berita teknologi, bisnis, dan gaya hidup yang ringkas, akurat, dan mudah dipahami.',
  locale: 'id_ID',
  lang: 'id',
  email: 'redaksi@melekinfo.com',
  twitter: '@melekinfo',
  pageSize: 12,
};

/**
 * Akun media sosial resmi. Isi URL lengkap setelah akunnya dibuat; yang kosong tidak ditampilkan.
 * Juga dipakai sebagai `sameAs` di data terstruktur Organization (sinyal kepercayaan untuk Google).
 */
export const SOCIAL = {
  instagram: '',
  x: '',
  facebook: '',
  youtube: '',
  tiktok: '',
} satisfies Record<string, string>;

/**
 * Ajakan "Ikuti kami" di akhir artikel: pembaca kembali tanpa lewat pencarian.
 * - whatsappChannel: link channel, mis. https://whatsapp.com/channel/XXXX
 * - googleNews: link publikasi di Google News (setelah terdaftar di Publisher Center)
 * Yang kosong tidak ditampilkan.
 */
export const FOLLOW = {
  whatsappChannel: '',
  googleNews: '',
};

/**
 * Iklan, dibaca saat runtime dari env server (lihat .env.example). Isi ADSENSE_CLIENT
 * (contoh: ca-pub-1234567890123456) dan slot ID dari dashboard AdSense. Slot yang
 * belum diisi tidak di-render sama sekali (tidak ada kotak kosong).
 */
export const getAds = () => ({
  client: env('ADSENSE_CLIENT'),
  slots: {
    leaderboard: env('AD_SLOT_LEADERBOARD'),
    sidebar: env('AD_SLOT_SIDEBAR'),
    inArticle: env('AD_SLOT_IN_ARTICLE'),
    inFeed: env('AD_SLOT_IN_FEED'),
  },
});

export type AdPlacement = keyof ReturnType<typeof getAds>['slots'];

/**
 * Banner afiliasi AccessTrade (src/data/affiliate-banners.json). Mengisi slot yang tidak
 * terisi AdSense: slot tanpa ID AdSense, iklan "unfilled", atau AdSense diblokir.
 * Banner dengan `until` (promo musiman) otomatis berhenti tampil setelah tanggal itu.
 */
export type AffiliateBanner = (typeof affiliateBannersData)[number] & { until?: string };

export function affiliateBanners(placement?: AdPlacement): AffiliateBanner[] {
  const today = new Date().toISOString().slice(0, 10);
  return (affiliateBannersData as AffiliateBanner[]).filter(
    (b) => (!b.until || b.until >= today) && (!placement || b.placements.includes(placement)),
  );
}

export function isAdEnabled(placement: AdPlacement) {
  const ads = getAds();
  return Boolean(ads.client && ads.slots[placement]) || affiliateBanners(placement).length > 0;
}
