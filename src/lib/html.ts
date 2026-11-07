import { unified } from 'unified';
import rehypeParse from 'rehype-parse';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import rehypeStringify from 'rehype-stringify';
import { rehypeInArticleAds } from './rehype-in-article-ads.mjs';
import { cached } from './cache';
import { env } from './env';
import { hasAdSense, isAdEnabled, pickAffiliateBanner, type AdPlacement } from '@/site.config';
import type { AffiliateBanner } from './banners';

const EMBED_HOSTS = ['www.youtube.com', 'www.youtube-nocookie.com', 'player.vimeo.com', 'www.instagram.com', 'platform.twitter.com', 'www.tiktok.com', 'open.spotify.com'];

// Skema sanitasi: izinkan markup blok Gutenberg (class, figure, srcset, embed video) tanpa script/style.
const schema = {
  ...defaultSchema,
  clobberPrefix: '',
  tagNames: [...(defaultSchema.tagNames ?? []), 'figure', 'figcaption', 'iframe', 'mark', 'cite'],
  attributes: {
    ...defaultSchema.attributes,
    '*': [...(defaultSchema.attributes?.['*'] ?? []), 'className'],
    img: [...(defaultSchema.attributes?.img ?? []), 'srcSet', 'sizes', 'width', 'height', 'loading', 'decoding'],
    iframe: ['src', 'width', 'height', 'title', 'allow', 'allowFullScreen', 'loading', 'referrerPolicy'],
    a: [...(defaultSchema.attributes?.a ?? []), 'target', 'rel'],
  },
};

function walk(node: any, fn: (n: any, parent: any, i: number) => void) {
  node.children?.forEach((child: any, i: number) => {
    fn(child, node, i);
    walk(child, fn);
  });
}

/** Gambar lazy (kecuali yang pertama), link keluar di tab baru, iframe hanya dari layanan embed tepercaya. */
function rehypeEnhance() {
  const siteHost = new URL(env('SITE_URL') || 'https://melekinfo.com').hostname;
  return (tree: any, file: any) => {
    // Link keluar di artikel Advertorial wajib rel="sponsored" (pedoman Google untuk link berbayar).
    const sponsored = Boolean(file.data.sponsored);
    let firstImage = true;
    walk(tree, (n, parent, i) => {
      if (n.type !== 'element') return;
      if (n.tagName === 'img') {
        n.properties.loading = firstImage ? 'eager' : 'lazy';
        n.properties.decoding = 'async';
        firstImage = false;
      }
      if (n.tagName === 'a' && /^https?:\/\//.test(n.properties.href ?? '')) {
        if (new URL(n.properties.href).hostname !== siteHost) {
          n.properties.target = '_blank';
          n.properties.rel = sponsored ? ['sponsored', 'noopener', 'noreferrer'] : ['noopener', 'noreferrer'];
        }
      }
      if (n.tagName === 'iframe') {
        let host = '';
        try {
          host = new URL(n.properties.src ?? '').hostname;
        } catch {}
        if (!EMBED_HOSTS.includes(host)) parent.children.splice(i, 1);
        else n.properties.loading = 'lazy';
      }
    });
  };
}

export type TocItem = { id: string; text: string; level: 2 | 3 };

const textOf = (n: any): string => (n.type === 'text' ? n.value : (n.children ?? []).map(textOf).join(''));
const anchorSlug = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/[\s-]+/g, '-');

/** Beri id pada setiap H2/H3 (anchor untuk daftar isi) dan kumpulkan daftarnya ke file.data.toc. */
function rehypeToc() {
  return (tree: any, file: any) => {
    const toc: TocItem[] = [];
    const used = new Set<string>();
    walk(tree, (n) => {
      if (n.type !== 'element' || (n.tagName !== 'h2' && n.tagName !== 'h3')) return;
      const text = textOf(n).replace(/\s+/g, ' ').trim();
      if (!text) return;
      // Pertahankan anchor yang diisi penulis di Gutenberg ("Anchor HTML"), kalau ada.
      let id = String(n.properties.id || anchorSlug(text) || 'bagian');
      for (let i = 2; used.has(id); i++) id = `${anchorSlug(text)}-${i}`;
      used.add(id);
      n.properties.id = id;
      toc.push({ id, text, level: n.tagName === 'h2' ? 2 : 3 });
    });
    file.data.toc = toc;
  };
}

export type ReadAlso = { title: string; href: string };

/**
 * "Baca juga:" di tengah artikel (seperti portal besar): setelah paragraf ke-4 dan ke-10.
 * Menambah halaman per kunjungan, sehingga impresi iklan ikut naik. Berupa <aside>,
 * bukan <p>, supaya tidak menggeser hitungan paragraf untuk slot iklan.
 */
function rehypeReadAlso() {
  return (tree: any, file: any) => {
    const items: ReadAlso[] = file.data.readAlso ?? [];
    if (!items.length) return;
    const positions = [4, 10];
    const out: any[] = [];
    let paragraphs = 0;
    let used = 0;
    for (const node of tree.children) {
      out.push(node);
      if (node.type !== 'element' || node.tagName !== 'p') continue;
      paragraphs++;
      if (paragraphs === positions[used] && items[used]) {
        out.push({
          type: 'element',
          tagName: 'aside',
          properties: { className: ['read-also', 'not-prose'] },
          children: [
            { type: 'element', tagName: 'span', properties: { className: ['read-also-label'] }, children: [{ type: 'text', value: 'Baca juga:' }] },
            { type: 'text', value: ' ' },
            { type: 'element', tagName: 'a', properties: { href: items[used].href }, children: [{ type: 'text', value: items[used].title }] },
          ],
        });
        used++;
      }
    }
    tree.children = out;
  };
}

// Sanitasi sebelum slot iklan dan "Baca juga" disisipkan, supaya keduanya tidak ikut dibersihkan.
const base = () =>
  unified()
    .use(rehypeParse, { fragment: true })
    .use(rehypeSanitize, schema)
    .use(rehypeEnhance)
    .use(rehypeToc)
    .use(rehypeReadAlso);
const withAds = base().use(rehypeInArticleAds, { firstAfter: 2, every: 5 }).use(rehypeStringify);
const withoutAds = base().use(rehypeStringify);

type RenderOptions = { sponsored?: boolean; readAlso?: ReadAlso[] };

// Slot in-article hanya disisipkan bila iklannya sudah diatur di .env.
const render = async (html: string, opts: RenderOptions = {}) => {
  const file = await (isAdEnabled('inArticle') ? withAds : withoutAds).process({ value: html, data: { ...opts } });
  return { html: String(file), toc: (file.data.toc ?? []) as TocItem[] };
};

export const renderContent = (id: number, updatedAt: Date, html: string, opts: RenderOptions = {}) =>
  cached(
    `html:${id}:${updatedAt.valueOf()}:${isAdEnabled('inArticle')}:${opts.sponsored}:${opts.readAlso?.map((r) => r.href).join(',')}`,
    3600,
    () => render(html, opts),
  );

/** Untuk pratinjau: tanpa cache, karena isi draf berubah terus. */
export const renderContentUncached = render;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Banner afiliasi siap tampil: di-render server dengan ukuran gambar, jadi isi halaman tidak bergeser. */
export function affiliateBannerHtml(b: AffiliateBanner, placement: AdPlacement, className = '') {
  const size = b.width && b.height ? ` width="${b.width}" height="${b.height}"` : '';
  // Banner atas halaman sering jadi elemen terbesar di layar (LCP): dimuat segera, bukan lazy.
  const loading = placement === 'leaderboard' ? 'fetchpriority="high"' : 'loading="lazy"';
  return (
    `<div class="ad-slot notranslate${className ? ' ' + esc(className) : ''}" translate="no" data-ad-placement="${placement}" data-ad-affiliate aria-label="Iklan" role="complementary">` +
    `<a class="affiliate-banner" href="${esc(b.href)}" target="_blank" rel="sponsored noopener">` +
    // Gambar diblokir ad blocker atau gagal dimuat: jangan sisakan kotak kosong.
    `<img src="${esc(b.src)}"${size} alt="${esc(`Promo ${b.campaign}`)}" ${loading} decoding="async" onerror="this.closest('.ad-slot').remove()"></a></div>`
  );
}

const IN_ARTICLE_SLOT = /<div class="ad-slot[^"]*" translate="no" data-ad-placement="inArticle"><\/div>/g;

/**
 * Tanpa AdSense in-article, placeholder slot di isi artikel diganti banner afiliasi (maksimal 1,
 * lihat pickAffiliateBanner) dan sisanya dibuang, sebelum halaman dikirim ke browser.
 */
export function withInArticleAffiliate(html: string, request: Request) {
  if (hasAdSense('inArticle')) return html;
  return html.replace(IN_ARTICLE_SLOT, () => {
    const b = pickAffiliateBanner('inArticle', request);
    return b ? affiliateBannerHtml(b, 'inArticle', 'not-prose') : '';
  });
}
