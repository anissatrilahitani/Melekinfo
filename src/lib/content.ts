import { cached } from './cache';
import { wpGet, wpGetAuth, WpError, type WpMedia, type WpPost, type WpTerm, type WpUser } from './wp';
import { decodeEntities, readingMinutes, stripTags, truncate } from './text';
import type { Lang } from './i18n';

export type Cover = { src: string; srcset: string; alt: string; width: number; height: number; caption: string; og: string };

export type ArticleSummary = {
  id: number;
  slug: string;
  title: string;
  description: string;
  cover: Cover | null;
  featured: boolean;
  publishedAt: Date;
  updatedAt: Date;
  readingMinutes: number;
  categoryId: number;
  categorySlug: string;
  categoryName: string;
  /** Konten berbayar: wajib diberi label "Advertorial" (Pedoman Media Siber). */
  sponsored: boolean;
  /** Badge "Breaking" hanya selama 24 jam sejak terbit. */
  breaking: boolean;
  author: Author;
  /** Edisi bahasa artikel, mengikuti kategorinya (kategori English → /en/). */
  lang: Lang;
  /** "Jangan tampilkan di Google" (berita cepat basi): noindex dan tidak masuk sitemap. */
  noindex: boolean;
};

export type Author = { id: number; slug: string; name: string; bio: string; bioEn: string; url: string; avatar: string };

/** Bio penulis untuk edisi `lang`. English edition tidak memakai bio bahasa Indonesia. */
export const authorBio = (a: Author, lang: Lang) => (lang === 'en' ? a.bioEn : a.bio);
export type Tag = { id: number; slug: string; name: string; description?: string };
export type Article = ArticleSummary & { html: string; tags: Tag[]; status: string };
export type Category = { id: number; slug: string; name: string; description: string; count: number; order: number; inMenu: boolean; lang: Lang };

const EMBED = 'author,wp:featuredmedia,wp:term';
// Kategori bawaan WordPress tidak ditampilkan di navigasi.
const HIDDEN_CATEGORIES = new Set(['uncategorized', 'tak-berkategori', 'tanpa-kategori']);

export const articlePath = (a: { categorySlug: string; slug: string; lang?: Lang }) => `${a.lang === 'en' ? '/en' : ''}/${a.categorySlug}/${a.slug}/`;
export const categoryPath = (c: { slug: string; lang?: Lang }) => `${c.lang === 'en' ? '/en' : ''}/${c.slug}/`;
const postLang = (p: { meta?: { melekinfo_lang?: string } }): Lang => (p.meta?.melekinfo_lang === 'en' ? 'en' : 'id');

function toCover(m: WpMedia | undefined): Cover | null {
  if (!m?.source_url) return null;
  const sizes = Object.values(m.media_details?.sizes ?? {}).filter((s) => s.width >= 300);
  const pick = (min: number) => sizes.filter((s) => s.width >= min).sort((a, b) => a.width - b.width)[0]?.source_url ?? m.source_url;
  return {
    src: pick(960),
    srcset: sizes.map((s) => `${s.source_url} ${s.width}w`).join(', '),
    alt: m.alt_text ?? '',
    width: m.media_details?.width ?? 1600,
    height: m.media_details?.height ?? 900,
    caption: stripTags(m.caption?.rendered ?? ''),
    og: pick(1200),
  };
}

// Temporary: every article is credited to one author until author profiles
// are set up in this WordPress. Bio and avatar from WordPress are dropped so
// they do not contradict the name.
const AUTHOR_NAME = 'Anissa Tri Lahitani';

const toAuthor = (u: WpUser | undefined): Author => ({
  id: u?.id ?? 0,
  slug: u?.slug ?? 'redaksi',
  name: AUTHOR_NAME,
  bio: '',
  bioEn: '',
  url: u?.url ?? '',
  avatar: '',
});

const BREAKING_HOURS = 24;

function toSummary(p: WpPost): ArticleSummary {
  const terms = p._embedded?.['wp:term']?.flat() ?? [];
  const cats = terms.filter((t) => t.taxonomy === 'category');
  const cat = cats.find((c) => !HIDDEN_CATEGORIES.has(c.slug)) ?? cats[0];
  const publishedAt = p.date_gmt ? new Date(`${p.date_gmt}Z`) : new Date();
  return {
    id: p.id,
    slug: p.slug,
    title: decodeEntities(p.title.rendered),
    description: truncate(p.yoast_head_json?.description || stripTags(p.excerpt.rendered), 180),
    cover: toCover(p._embedded?.['wp:featuredmedia']?.[0]),
    featured: p.sticky,
    // Draf belum punya date_gmt yang valid; pakai waktu sekarang agar tetap bisa dipratinjau.
    publishedAt,
    updatedAt: new Date(`${p.modified_gmt}Z`),
    readingMinutes: readingMinutes(p.content?.rendered),
    categoryId: cat?.id ?? 0,
    categorySlug: cat?.slug ?? 'berita',
    categoryName: cat ? decodeEntities(cat.name) : 'Berita',
    sponsored: Boolean(p.meta?.melekinfo_sponsored),
    breaking: Boolean(p.meta?.melekinfo_breaking) && Date.now() - publishedAt.valueOf() < BREAKING_HOURS * 3_600_000,
    author: toAuthor(p._embedded?.author?.[0]),
    lang: postLang(p),
    noindex: Boolean(p.meta?.melekinfo_noindex),
  };
}

function toArticle(p: WpPost): Article {
  const terms = p._embedded?.['wp:term']?.flat() ?? [];
  return {
    ...toSummary(p),
    html: p.content.rendered,
    status: p.status,
    tags: terms.filter((t) => t.taxonomy === 'post_tag').map((t) => ({ id: t.id, slug: t.slug, name: decodeEntities(t.name) })),
  };
}

type ListOptions = {
  categoryId?: number;
  tagId?: number;
  authorId?: number;
  featured?: boolean;
  excludeId?: number;
  limit?: number;
  page?: number;
  search?: string;
  /** Rentang waktu terbit (ISO 8601), dipakai halaman Indeks dan Google News sitemap. */
  after?: string;
  before?: string;
  includeIds?: number[];
  /** Edisi bahasa; default Indonesia. Artikel English tidak pernah muncul di edisi Indonesia. */
  lang?: Lang;
};

/** Daftar artikel terbit, terbaru dulu, beserta total untuk paginasi. */
export async function listArticles(o: ListOptions = {}) {
  const { data, total, totalPages } = await wpGet<WpPost[]>('/wp/v2/posts', {
    _embed: EMBED,
    per_page: o.limit ?? 12,
    page: o.page ?? 1,
    categories: o.categoryId,
    tags: o.tagId,
    author: o.authorId,
    sticky: o.featured,
    exclude: o.excludeId,
    search: o.search,
    after: o.after,
    before: o.before,
    include: o.includeIds?.join(','),
    melekinfo_lang: o.lang ?? 'id',
  }).catch((e) => {
    // WordPress membalas 400 untuk halaman di luar jangkauan; anggap kosong.
    if (e instanceof WpError && e.status === 400) return { data: [] as WpPost[], total: 0, totalPages: 0 };
    throw e;
  });
  // WordPress mengabaikan `exclude` bila `sticky=true` (post__in menimpa post__not_in), jadi saring ulang di sini.
  const items = data.filter((p) => p.id !== o.excludeId).map(toSummary);
  return { items, total, totalPages };
}

/** Pilihan redaksi: post "sticky" (Sematkan di WordPress) dulu, lalu dilengkapi artikel terbaru. */
export async function editorPicks(limit = 5, excludeId?: number, lang: Lang = 'id') {
  const { items: pinned } = await listArticles({ featured: true, excludeId, limit, lang });
  if (pinned.length >= limit) return pinned;
  const { items: rest } = await listArticles({ excludeId, limit: limit + pinned.length, lang });
  const ids = new Set(pinned.map((a) => a.id));
  return [...pinned, ...rest.filter((a) => !ids.has(a.id))].slice(0, limit);
}

/**
 * Terpopuler: artikel dengan views terbanyak dalam N hari terakhir (dihitung mu-plugin).
 * Advertorial tidak diikutkan. Kosong bila belum ada data views.
 */
export const popularArticles = (limit = 5, days = 7, lang: Lang = 'id') =>
  cached(`popular:${limit}:${days}:${lang}`, 600, async () => {
    // Daftar views mencakup kedua edisi; ambil lebih banyak lalu saring sesuai bahasa.
    const { data: ids } = await wpGet<number[]>('/melekinfo/v1/popular', { limit: limit * 3, days }, 600).catch(() => ({ data: [] as number[] }));
    if (!ids.length) return [];
    const { items } = await listArticles({ includeIds: ids, limit: ids.length, lang });
    return ids.map((id) => items.find((a) => a.id === id)).filter((a): a is ArticleSummary => Boolean(a)).slice(0, limit);
  });

/** Tag dengan artikel terbanyak, untuk bar "Trending" di bawah header. */
export const trendingTags = (limit = 8) =>
  cached(`trending:${limit}`, 600, async () => {
    const { data } = await wpGet<WpTerm[]>('/wp/v2/tags', { per_page: limit, orderby: 'count', order: 'desc', hide_empty: true }).catch(
      () => ({ data: [] as WpTerm[] }),
    );
    return data.map((t): Tag => ({ id: t.id, slug: t.slug, name: decodeEntities(t.name) }));
  });

/** Topik pilihan: tag yang dicentang "Topik pilihan" di WordPress → Pos → Tag, untuk bar topik di bawah header. */
export const featuredTopics = () =>
  cached('topics', 300, async () => {
    const { data } = await wpGet<WpTerm[]>('/wp/v2/tags', { per_page: 100, hide_empty: true }).catch(() => ({ data: [] as WpTerm[] }));
    return data
      .filter((t) => t.meta?.melekinfo_topic)
      .sort((a, b) => b.count - a.count)
      .map((t): Tag & { count: number } => ({ id: t.id, slug: t.slug, name: decodeEntities(t.name), description: stripTags(t.description), count: t.count }));
  });

export type DataChart = { id: number; src: string; srcset: string; alt: string; width: number; height: number; article: ArticleSummary };

/**
 * Grafik data dari artikel (gambar yang nama filenya mengandung "grafik"), untuk blok "Data & Grafik" di beranda.
 * Hanya grafik yang artikelnya sudah terbit.
 */
export const dataCharts = (limit = 4, lang: Lang = 'id') =>
  cached(`charts:${limit}:${lang}`, 600, async () => {
    const { data } = await wpGet<WpMedia[]>('/wp/v2/media', { search: 'grafik', media_type: 'image', per_page: limit * 3 }).catch(
      () => ({ data: [] as WpMedia[] }),
    );
    const parents = [...new Set(data.map((m) => m.post).filter((id): id is number => Boolean(id)))];
    if (!parents.length) return [];
    const { items } = await listArticles({ includeIds: parents, limit: parents.length, lang });
    const charts: DataChart[] = [];
    for (const m of data) {
      const article = items.find((a) => a.id === m.post);
      const cover = toCover(m);
      if (!article || !cover || charts.some((c) => c.article.id === article.id)) continue;
      charts.push({ id: m.id, src: cover.src, srcset: cover.srcset, alt: cover.alt, width: cover.width, height: cover.height, article });
    }
    return charts.slice(0, limit);
  });

/** Semua kategori, diurutkan sesuai "Urutan menu" yang diatur di WordPress → Pos → Kategori. */
export const getCategories = () =>
  cached('categories', 300, async () => {
    const { data } = await wpGet<WpTerm[]>('/wp/v2/categories', { per_page: 100, hide_empty: false });
    return data
      .filter((c) => !HIDDEN_CATEGORIES.has(c.slug))
      .map(
        (c): Category => ({
          id: c.id,
          slug: c.slug,
          name: decodeEntities(c.name),
          description: stripTags(c.description),
          count: c.count,
          order: c.meta?.melekinfo_order ?? 0,
          inMenu: c.meta?.melekinfo_in_menu ?? true,
          lang: c.meta?.melekinfo_lang === 'en' ? 'en' : 'id',
        }),
      )
      .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'id'));
  });

/**
 * Rubrik yang isinya baru 1–2 artikel: halamannya noindex dan tidak masuk sitemap,
 * supaya arsip yang nyaris kosong tidak dinilai sebagai konten tipis.
 */
export const MIN_INDEXED_CATEGORY_POSTS = 3;
export const isThinCategory = (c: Pick<Category, 'count'>) => c.count < MIN_INDEXED_CATEGORY_POSTS;

/** Kategori untuk menu navigasi edisi `lang`: yang dicentang "Tampilkan di menu". */
export const getMenuCategories = async (lang: Lang = 'id') => (await getCategories()).filter((c) => c.inMenu && c.lang === lang);

export async function getCategory(slug: string) {
  return (await getCategories()).find((c) => c.slug === slug);
}

export async function getTag(slug: string): Promise<Tag | undefined> {
  const { data } = await wpGet<WpTerm[]>('/wp/v2/tags', { slug });
  return data[0] && { id: data[0].id, slug: data[0].slug, name: decodeEntities(data[0].name) };
}

export async function getAuthor(slug: string) {
  const { data } = await wpGet<WpUser[]>('/wp/v2/users', { slug });
  return data[0] ? toAuthor(data[0]) : undefined;
}

/** WordPress hanya mengembalikan pengguna yang punya artikel terbit (tanpa autentikasi). */
export async function getAuthors() {
  const { data } = await wpGet<WpUser[]>('/wp/v2/users', { per_page: 100 });
  return data.map(toAuthor);
}

export async function getArticle(slug: string) {
  const { data } = await wpGet<WpPost[]>('/wp/v2/posts', { slug, _embed: EMBED });
  return data[0] ? toArticle(data[0]) : undefined;
}

/** Tujuan redirect 301 untuk slug artikel lama: slug barunya, atau path halaman pengganti; undefined bila tidak ada. */
export async function resolveOldSlug(slug: string): Promise<{ slug: string } | { path: string } | undefined> {
  const res = await wpGet<{ slug?: string; path?: string }>('/melekinfo/v1/old-slug', { slug }).catch(() => undefined);
  // path: artikel digabung ke halaman lain lalu dibuang ("Alihkan ke" di WordPress).
  if (res?.data.path?.startsWith('/')) return { path: res.data.path };
  const next = res?.data.slug;
  return next && next !== slug ? { slug: next } : undefined;
}

/**
 * Draf untuk pratinjau, memakai Application Password. Bila ada autosave yang lebih baru
 * (perubahan yang belum disimpan), isi autosave yang ditampilkan.
 */
export async function getPreview(id: number) {
  const { data: post } = await wpGetAuth<WpPost>(`/wp/v2/posts/${id}`, { _embed: EMBED, context: 'edit' });
  const { data: autosaves } = await wpGetAuth<WpPost[]>(`/wp/v2/posts/${id}/autosaves`, { context: 'edit' }).catch(() => ({ data: [] }));
  const latest = autosaves.sort((a, b) => b.modified_gmt.localeCompare(a.modified_gmt))[0];
  if (latest && latest.modified_gmt > post.modified_gmt) {
    post.title = latest.title;
    post.content = latest.content;
    post.excerpt = latest.excerpt;
  }
  return toArticle(post);
}

/** Artikel terkait: tag yang sama dulu, lalu kategori yang sama. */
export async function relatedArticles(a: Article, limit = 3) {
  return cached(`related:${a.id}:${limit}`, 300, async () => {
    const byTag = a.tags.length
      ? (await wpGet<WpPost[]>('/wp/v2/posts', { _embed: EMBED, per_page: limit, tags: a.tags.map((t) => t.id).join(','), exclude: a.id, melekinfo_lang: a.lang })).data
      : [];
    const seen = new Set([a.id, ...byTag.map((p) => p.id)]);
    const byCat =
      byTag.length < limit && a.categoryId
        ? (await wpGet<WpPost[]>('/wp/v2/posts', { _embed: EMBED, per_page: limit + 1, categories: a.categoryId, exclude: a.id, melekinfo_lang: a.lang })).data
        : [];
    return [...byTag, ...byCat.filter((p) => !seen.has(p.id))].slice(0, limit).map(toSummary);
  });
}

/** Semua artikel untuk sitemap (maksimal 100 per request, sesuai batas WordPress). */
export const sitemapEntries = () =>
  cached('sitemap', 600, async () => {
    const entries: { path: string; updatedAt: Date; lang: Lang }[] = [];
    for (let page = 1; page <= 500; page++) {
      const { data, totalPages } = await wpGet<WpPost[]>('/wp/v2/posts', { per_page: 100, page, _embed: 'wp:term', _fields: 'slug,modified_gmt,meta,_links,_embedded' });
      for (const p of data) {
        if (p.meta?.melekinfo_noindex) continue;
        const cat = (p._embedded?.['wp:term']?.flat() ?? []).find((t) => t.taxonomy === 'category' && !HIDDEN_CATEGORIES.has(t.slug));
        const lang = postLang(p);
        entries.push({ path: articlePath({ categorySlug: cat?.slug ?? 'berita', slug: p.slug, lang }), updatedAt: new Date(`${p.modified_gmt}Z`), lang });
      }
      if (page >= totalPages) break;
    }
    return entries;
  });
