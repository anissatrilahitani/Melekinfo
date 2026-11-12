import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { SITE } from '@/site.config';
import { articlePath, listArticles } from '@/lib/content';
import { LANG_META, langOf, t } from '@/lib/i18n';

export async function GET(context: APIContext) {
  // /rss.xml untuk edisi Indonesia, /en/rss.xml (rewrite middleware) untuk English edition.
  const lang = langOf(context.locals);
  const { items: articles } = await listArticles({ limit: 50, lang });
  return rss({
    title: lang === 'en' ? `${SITE.name} (English)` : SITE.name,
    description: t(lang).siteDescription,
    site: context.site!,
    items: articles.map((a) => ({
      title: a.title,
      description: a.description,
      pubDate: a.publishedAt,
      link: articlePath(a),
      categories: [a.categoryName],
    })),
    customData: `<language>${LANG_META[lang].html}</language>`,
  });
}
