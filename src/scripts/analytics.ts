/**
 * Event pembaca untuk Google Tag Manager (dataLayer). GTM meneruskannya ke GA4 dengan satu tag
 * generik (lihat deploy/gtm/melekinfo-container.json), jadi nama event dan parameter di sini
 * adalah kontraknya: menambah parameter baru berarti menambahkannya juga di container GTM.
 */

declare global {
  interface Window {
    dataLayer?: Record<string, unknown>[];
  }
}

// Parameter khusus event. GTM menyimpan nilai dataLayer terakhir, jadi setiap push mengosongkan
// semua parameter ini dulu agar nilai dari event sebelumnya tidak ikut terkirim ke event berikutnya.
const EVENT_PARAMS = [
  'percent_read',
  'engaged_seconds',
  'method',
  'content_type',
  'item_id',
  'action',
  'font_scale',
  'vote',
  'result',
  'search_term',
  'list_name',
  'list_position',
  'link_url',
  'language',
  'platform',
] as const;

type Param = (typeof EVENT_PARAMS)[number];

export function track(event: string, params: Partial<Record<Param, string | number>> = {}) {
  const reset = Object.fromEntries(EVENT_PARAMS.map((k) => [k, undefined]));
  (window.dataLayer ||= []).push({ ...reset, ...params, event });
}

/** Sekali per sesi browser (mis. ad blocker terdeteksi). */
export function trackOnce(event: string, params?: Partial<Record<Param, string | number>>) {
  try {
    if (sessionStorage.getItem(`melek:ev:${event}`)) return;
    sessionStorage.setItem(`melek:ev:${event}`, '1');
  } catch {}
  track(event, params);
}

// ---------------------------------------------------------------------------
// Klik artikel dari daftar (Terbaru, Pilihan redaksi, Baca juga, dll.): daftar mana yang paling
// banyak mengantar pembaca ke artikel lain.
// ---------------------------------------------------------------------------
const ARTICLE_PATH = /^\/(?!tag\/|penulis\/|api\/)[^/]+\/[^/]+\/?$/;

function listName(a: HTMLAnchorElement) {
  const own = a.closest<HTMLElement>('[data-track-list]')?.dataset.trackList;
  if (own) return own;
  if (a.closest('.read-also')) return 'baca_juga_inline';
  const label = a.closest('section[aria-labelledby]')?.getAttribute('aria-labelledby');
  if (label) return label.replace(/^sec-/, 'kategori_');
  if (a.closest('header, nav')) return 'menu';
  if (a.closest('footer')) return 'footer';
  if (a.closest('.prose-article')) return 'link_dalam_artikel';
  return 'lainnya';
}

document.addEventListener(
  'click',
  (e) => {
    const a = (e.target as HTMLElement)?.closest?.<HTMLAnchorElement>('a[href]');
    if (!a) return;
    const url = new URL(a.href, location.href);
    // Ikuti saluran WhatsApp / Google News (tombol "Ikuti" dan footer).
    const platform = /(^|\.)whatsapp\.com$/.test(url.hostname) && url.pathname.startsWith('/channel')
      ? 'whatsapp_channel'
      : url.hostname === 'news.google.com'
        ? 'google_news'
        : '';
    if (platform) return track('follow_click', { platform });
    if (url.origin !== location.origin || !ARTICLE_PATH.test(url.pathname)) return;
    const name = listName(a);
    const container = a.closest('[data-track-list], section, ol, ul, .read-also');
    const links = container ? [...container.querySelectorAll<HTMLAnchorElement>('a[href]')].filter((l) => ARTICLE_PATH.test(new URL(l.href, location.href).pathname)) : [];
    // Satu kartu bisa punya dua link (gambar dan judul) ke artikel yang sama: hitung per URL unik.
    const unique = [...new Set(links.map((l) => new URL(l.href, location.href).pathname))];
    track('select_content', {
      content_type: 'article',
      list_name: name,
      list_position: unique.indexOf(url.pathname) + 1 || 0,
      link_url: url.pathname,
    });
  },
  { capture: true },
);

// Daftar newsletter (form dikirim ke penyedia email, jadi dicatat saat dikirim).
document.addEventListener('submit', (e) => {
  if ((e.target as HTMLElement).closest('[aria-labelledby="newsletter-title"]')) track('sign_up', { method: 'newsletter' });
});

export {};
