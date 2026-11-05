import { unified } from 'unified';
import rehypeParse from 'rehype-parse';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import rehypeStringify from 'rehype-stringify';
import { rehypeInArticleAds } from './rehype-in-article-ads.mjs';
import { cached } from './cache';
import { env } from './env';
import { isAdEnabled } from '@/site.config';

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
  return (tree: any) => {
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
          n.properties.rel = ['noopener', 'noreferrer'];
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

// Sanitasi sebelum slot iklan disisipkan, supaya slot kita tidak ikut dibersihkan.
const base = () =>
  unified().use(rehypeParse, { fragment: true }).use(rehypeSanitize, schema).use(rehypeEnhance).use(rehypeToc);
const withAds = base().use(rehypeInArticleAds, { firstAfter: 2, every: 5 }).use(rehypeStringify);
const withoutAds = base().use(rehypeStringify);

// Slot in-article hanya disisipkan bila iklannya sudah diatur di .env.
const render = async (html: string) => {
  const file = await (isAdEnabled('inArticle') ? withAds : withoutAds).process(html);
  return { html: String(file), toc: (file.data.toc ?? []) as TocItem[] };
};

export const renderContent = (id: number, updatedAt: Date, html: string) =>
  cached(`html:${id}:${updatedAt.valueOf()}:${isAdEnabled('inArticle')}`, 3600, () => render(html));

/** Untuk pratinjau: tanpa cache, karena isi draf berubah terus. */
export const renderContentUncached = render;
