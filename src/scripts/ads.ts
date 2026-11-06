/**
 * Loader iklan tunggal untuk semua .ad-slot.
 *
 * Slot hanya di-render server bila ID AdSense-nya diisi (lihat AdSlot.astro). Di browser:
 * - Script AdSense dimuat sekali saat browser idle; tiap slot baru diisi ketika mendekati
 *   viewport (lazy), supaya LCP dan INP tetap ringan.
 * - Bila AdSense tidak punya iklan untuk slot itu ("unfilled"), slot disembunyikan.
 * - Bila script AdSense gagal dimuat (mis. ad blocker), semua slot dihapus.
 * Hasilnya: pengunjung tidak pernah melihat kotak iklan kosong.
 */
import { trackOnce } from './analytics';

type AdsConfig = { client: string; slots: Record<string, string> };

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

/** AdSense menandai <ins> dengan data-ad-status="filled" | "unfilled" setelah lelang iklan selesai. */
function watchStatus(slot: HTMLElement, ins: HTMLElement) {
  const check = () => {
    if (ins.dataset.adStatus === 'unfilled') {
      hide(slot);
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
  const placement = slot.dataset.adPlacement ?? '';
  const slotId = config?.slots?.[placement];
  if (!config?.client || !slotId) return hide(slot);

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
    document.querySelectorAll<HTMLElement>('.ad-slot').forEach(hide);
  }
}

function init() {
  const slots = [...document.querySelectorAll<HTMLElement>('.ad-slot:not([data-ad-ready])')];
  if (!slots.length) return;
  slots.forEach((slot) => (slot.dataset.adReady = ''));
  if (!config?.client) return slots.forEach(hide);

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
