import { env } from '@/lib/env';
import { loadedAffiliateBanners, type AffiliateBanner } from '@/lib/banners';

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
  instagram: 'https://www.instagram.com/melekinfodotcom/',
  x: '',
  facebook: 'https://www.facebook.com/p/Seputar-Melekinfo-61596333270215/',
  youtube: '',
  tiktok: 'https://www.tiktok.com/@melekinfo.com',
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
 * Banner iklan dari wp-admin → Banner Iklan (afiliasi AccessTrade dll.). Mengisi slot yang tidak
 * terisi AdSense: slot tanpa ID AdSense, iklan "unfilled", atau AdSense diblokir.
 * Banner dengan `until` (promo musiman) otomatis berhenti tampil setelah tanggal itu.
 */
export function affiliateBanners(placement?: AdPlacement): AffiliateBanner[] {
  const today = new Date().toISOString().slice(0, 10);
  return loadedAffiliateBanners().filter(
    (b) => (!b.until || b.until >= today) && (!placement || b.placements.includes(placement)),
  );
}

export function isAdEnabled(placement: AdPlacement) {
  return hasAdSense(placement) || affiliateBanners(placement).length > 0;
}

export function hasAdSense(placement: AdPlacement) {
  const ads = getAds();
  return Boolean(ads.client && ads.slots[placement]);
}

// Banner afiliasi dipilih di server (bukan oleh JS setelah halaman tampil), supaya ukurannya sudah
// diketahui saat render pertama dan isi halaman tidak bergeser. Per halaman: tiap banner paling
// banyak sekali, dan jumlah per penempatan dibatasi agar artikel tidak penuh promo.
const AFFILIATE_MAX: Partial<Record<AdPlacement, number>> = { inArticle: 1, inFeed: 2 };
const affiliateUsage = new WeakMap<Request, { used: Set<string>; count: Partial<Record<AdPlacement, number>> }>();

export function pickAffiliateBanner(placement: AdPlacement, request: Request): AffiliateBanner | null {
  let usage = affiliateUsage.get(request);
  if (!usage) affiliateUsage.set(request, (usage = { used: new Set(), count: {} }));
  if ((usage.count[placement] ?? 0) >= (AFFILIATE_MAX[placement] ?? 1)) return null;
  const options = affiliateBanners(placement).filter((b) => !usage.used.has(b.src));
  if (!options.length) return null;
  const banner = options[Math.floor(Math.random() * options.length)];
  usage.used.add(banner.src);
  usage.count[placement] = (usage.count[placement] ?? 0) + 1;
  return banner;
}
