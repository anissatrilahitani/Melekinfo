/**
 * Loader iklan tunggal untuk semua .ad-slot.
 *
 * Slot hanya di-render server bila ada ID AdSense atau banner afiliasi untuknya (lihat
 * AdSlot.astro). Di browser:
 * - Script AdSense dimuat sekali saat browser idle; tiap slot baru diisi ketika mendekati
 *   viewport (lazy), supaya LCP dan INP tetap ringan.
 * - Slot tanpa ID AdSense, iklan "unfilled", atau AdSense yang diblokir diisi banner sponsor
 *   dari wp-admin → Banner Iklan; bila tidak ada banner, slot dihapus.
 * Hasilnya: pengunjung tidak pernah melihat kotak iklan kosong.
 */
import { trackOnce } from './analytics';
import { bannerCodeDocument, bannerKey } from '@/lib/banner-shared';
import type { AffiliateBanner as Banner } from '@/lib/banners';
type AdsConfig = { client: string; slots: Record<string, string>; affiliate?: Banner[] };

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

const configEl = document.getElementById('ads-config');
const config: AdsConfig | null = configEl ? JSON.parse(configEl.textContent ?? 'null') : null;

let scriptLoaded: Promise<void> | null = null;

function loadAdSense(client: string) {
  scriptLoaded ??= new Promise((resolve, reject) => {
    // Biasanya script sudah dipasang di <head> oleh BaseLayout; cukup tunggu hasil muatnya.
    const existing = document.getElementById('adsense-script') as HTMLScriptElement | null;
    if (existing) {
      if (existing.dataset.state === 'ok') return resolve();
      if (existing.dataset.state === 'error') return reject(new Error('AdSense diblokir atau gagal dimuat'));
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('AdSense diblokir atau gagal dimuat')), { once: true });
      return;
    }
    const s = document.createElement('script');
    s.async = true;
    s.crossOrigin = 'anonymous';
    s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${client}`;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('AdSense diblokir atau gagal dimuat'));
    document.head.appendChild(s);
  });
  return scriptLoaded;
}

const hide = (slot: HTMLElement) => slot.remove();

// Banner afiliasi: tiap banner paling banyak sekali per halaman, dan jumlah per penempatan dibatasi
// agar artikel tidak penuh promo.
const AFFILIATE_MAX: Record<string, number> = { inArticle: 1, inFeed: 2, sidebar: 2 };
const usedBanners = new Set<string>();
const affiliateCount: Record<string, number> = {};

function affiliate(slot: HTMLElement) {
  if (!slot.isConnected || slot.dataset.adAffiliate !== undefined) return;
  const placement = slot.dataset.adPlacement ?? '';
  const today = new Date().toISOString().slice(0, 10);
  const options = (config?.affiliate ?? []).filter(
    (b) => b.placements.includes(placement) && !usedBanners.has(bannerKey(b)) && (!b.until || b.until >= today),
  );
  if (!options.length || (affiliateCount[placement] ?? 0) >= (AFFILIATE_MAX[placement] ?? 1)) return hide(slot);
  const banner = options[Math.floor(Math.random() * options.length)];
  usedBanners.add(bannerKey(banner));
  affiliateCount[placement] = (affiliateCount[placement] ?? 0) + 1;

  if (banner.code) {
    // Banner kode (Adsterra dll.) dalam iframe berukuran tetap; banner lebar tidak dipasang di layar sempit.
    const w = banner.width || 300;
    const h = banner.height || 250;
    if (w > 400 && innerWidth < 768) return hide(slot);
    const frame = Object.assign(document.createElement('iframe'), { className: 'ad-code', title: 'Iklan', width: String(w), height: String(h), loading: 'lazy', scrolling: 'no' });
    // Ukuran inline: gaya iframe embed di isi artikel (lebar penuh, 16:9) tidak boleh merentangkan iklan.
    frame.style.cssText = `width:${w}px;height:${h}px;aspect-ratio:auto`;
    frame.srcdoc = bannerCodeDocument(banner.code);
    slot.replaceChildren(frame);
    slot.dataset.adAffiliate = '';
    return;
  }

  const a = document.createElement('a');
  a.href = banner.href;
  a.target = '_blank';
  a.rel = 'sponsored noopener';
  a.className = 'affiliate-banner';
  const img = document.createElement('img');
  Object.assign(img, { src: banner.src, loading: 'lazy', alt: `Promo ${banner.campaign}` });
  // Ukuran dibaca WordPress saat banner disimpan; 0 bila gagal dibaca.
  if (banner.width && banner.height) Object.assign(img, { width: banner.width, height: banner.height });
  // Gambar diblokir ad blocker atau gagal dimuat: jangan sisakan kotak kosong.
  img.onerror = () => hide(slot);
  a.appendChild(img);
  slot.replaceChildren(a);
  slot.dataset.adAffiliate = '';
}

/** AdSense menandai <ins> dengan data-ad-status="filled" | "unfilled" setelah lelang iklan selesai. */
function watchStatus(slot: HTMLElement, ins: HTMLElement) {
  const check = () => {
    if (ins.dataset.adStatus === 'unfilled') {
      affiliate(slot);
      return true;
    }
    if (ins.dataset.adStatus === 'filled') {
      slot.dataset.adFilled = '';
      return true;
    }
    return false;
  };
  if (check()) return;
  const mo = new MutationObserver(() => check() && mo.disconnect());
  mo.observe(ins, { attributes: true, attributeFilter: ['data-ad-status'] });
}

async function fill(slot: HTMLElement) {
  if (!slot.isConnected || slot.dataset.adAffiliate !== undefined) return;
  const placement = slot.dataset.adPlacement ?? '';
  const slotId = config?.slots?.[placement];
  if (!config?.client || !slotId) return affiliate(slot);

  const ins = document.createElement('ins');
  ins.className = 'adsbygoogle';
  ins.style.display = 'block';
  ins.dataset.adClient = config.client;
  ins.dataset.adSlot = slotId;
  ins.dataset.adFormat = placement === 'inArticle' ? 'fluid' : 'auto';
  if (placement === 'inArticle') ins.dataset.adLayout = 'in-article';
  ins.dataset.fullWidthResponsive = 'true';
  slot.appendChild(ins);
  watchStatus(slot, ins);

  try {
    await loadAdSense(config.client);
    (window.adsbygoogle = window.adsbygoogle || []).push({});
  } catch {
    trackOnce('adblock_detected');
    document.querySelectorAll<HTMLElement>('.ad-slot:not([data-ad-affiliate])').forEach(affiliate);
  }
}

function init() {
  const slots = [...document.querySelectorAll<HTMLElement>('.ad-slot:not([data-ad-ready])')];
  if (!slots.length) return;
  slots.forEach((slot) => (slot.dataset.adReady = ''));
  if (!config) return slots.forEach(hide);

  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        io.unobserve(entry.target);
        fill(entry.target as HTMLElement);
      }
    },
    { rootMargin: '300px 0px' },
  );
  slots.forEach((slot) => io.observe(slot));
}

if ('requestIdleCallback' in window) requestIdleCallback(init, { timeout: 2000 });
else setTimeout(init, 1);

export {};
