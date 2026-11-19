import type { Lang } from './i18n';

const WORDS_PER_MINUTE = 200;

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”' };

/** WordPress mengirim judul/ringkasan sebagai HTML ber-entity (mis. &#8217;). */
export function decodeEntities(s: string) {
  return s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (m, code: string) => {
    if (code[0] === '#') {
      const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return NAMED[code.toLowerCase()] ?? m;
  });
}

export const stripTags = (html: string) => decodeEntities(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

export function readingMinutes(html = '') {
  return Math.max(1, Math.round(stripTags(html).split(' ').filter(Boolean).length / WORDS_PER_MINUTE));
}

/** Potong di batas kata, untuk meta description. */
export function truncate(s: string, max = 160) {
  if (s.length <= max) return s;
  return s.slice(0, s.lastIndexOf(' ', max - 1)).replace(/[\s,.;:]+$/, '') + '…';
}

const DATE_FMT = {
  id: new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' }),
  en: new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' }),
};
export const formatDate = (d: Date, lang: Lang = 'id') => DATE_FMT[lang].format(d);

const timeFmt = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Jakarta' });
/**
 * "5 November 2026, 20:00 WIB", seperti format portal berita. English edition memakai GMT+7
 * (pembaca luar negeri belum tentu tahu WIB): "November 5, 2026, 20:00 GMT+7".
 */
export const formatDateTime = (d: Date, lang: Lang = 'id') =>
  `${DATE_FMT[lang].format(d)}, ${timeFmt.format(d).replace('.', ':')} ${lang === 'en' ? 'GMT+7' : 'WIB'}`;
