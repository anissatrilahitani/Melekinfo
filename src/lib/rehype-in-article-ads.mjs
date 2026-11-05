/**
 * Menyisipkan slot iklan in-article di antara paragraf tingkat atas artikel:
 * setelah paragraf ke-`firstAfter`, lalu setiap `every` paragraf berikutnya.
 * Slot hanya berupa placeholder; src/scripts/ads.ts yang mengisinya di browser.
 */
export function rehypeInArticleAds({ firstAfter = 2, every = 5, max = 4 } = {}) {
  return (tree) => {
    const out = [];
    let paragraphs = 0;
    let inserted = 0;
    let next = firstAfter;

    for (const node of tree.children) {
      out.push(node);
      if (node.type !== 'element' || node.tagName !== 'p') continue;
      paragraphs++;
      if (paragraphs === next && inserted < max) {
        out.push({
          type: 'element',
          tagName: 'div',
          properties: { className: ['ad-slot', 'not-prose', 'notranslate'], translate: 'no', dataAdPlacement: 'inArticle' },
          children: [],
        });
        inserted++;
        next += every;
      }
    }

    tree.children = out;
  };
}
