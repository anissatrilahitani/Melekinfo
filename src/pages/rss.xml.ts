import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { SITE } from '@/site.config';
import { articlePath, listArticles } from '@/lib/content';

export async function GET(context: APIContext) {
  const { items: articles } = await listArticles({ limit: 50 });
  return rss({
    title: SITE.name,
    description: SITE.description,
    site: context.site!,
    items: articles.map((a) => ({
      title: a.title,
      description: a.description,
      pubDate: a.publishedAt,
      link: articlePath(a),
      categories: [a.categoryName],
    })),
    customData: `<language>${SITE.lang}</language>`,
  });
}
