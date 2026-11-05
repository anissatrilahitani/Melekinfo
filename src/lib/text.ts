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

const dateFmt = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' });
export const formatDate = (d: Date) => dateFmt.format(d);

const timeFmt = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Jakarta' });
/** "5 November 2026, 20:00 WIB", seperti format portal berita. */
export const formatDateTime = (d: Date) => `${dateFmt.format(d)}, ${timeFmt.format(d).replace('.', ':')} WIB`;
