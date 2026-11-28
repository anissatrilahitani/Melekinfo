import type { APIRoute } from 'astro';
import { categoryPath, getCategories, isThinCategory, sitemapEntries } from '@/lib/content';
import { CALCULATORS } from '@/lib/calculators';
import { ASSETS } from '@/lib/prices';
import { listCities, POPULAR_SLUGS } from '@/lib/prayer';

const STATIC_PATHS = ['/', '/tentang/', '/redaksi/', '/kontak/', '/pasang-iklan/', '/kebijakan-privasi/', '/disclaimer/', '/syarat-ketentuan/', '/pedoman-media-siber/', '/indeks/'];
// English edition: hanya didaftarkan setelah ada artikel berbahasa Inggris (beranda kosong = konten tipis).
const EN_STATIC_PATHS = ['/en/', '/en/about/', '/en/contact/', '/en/privacy-policy/', '/en/disclaimer/', '/en/terms/'];
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

export const GET: APIRoute = async ({ site }) => {
  const [articles, categories, cities] = await Promise.all([sitemapEntries(), getCategories(), listCities().catch(() => [])]);
  const url = (path: string, lastmod?: Date) =>
    `<url><loc>${esc(new URL(path, site).href)}</loc>${lastmod ? `<lastmod>${lastmod.toISOString()}</lastmod>` : ''}</url>`;

  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...STATIC_PATHS.map((p) => url(p)),
    ...(articles.some((a) => a.lang === 'en') ? EN_STATIC_PATHS.map((p) => url(p)) : []),
    // Halaman data yang diperbarui setiap hari: harga dan jadwal sholat per kota.
    ...Object.values(ASSETS).map((a) => url(a.path)),
    url('/jadwal-sholat/'),
    url('/kalkulator/'),
    ...CALCULATORS.map((c) => url(c.href)),
    // Hanya kota populer: ratusan halaman kabupaten yang isinya nyaris sama membuat Google
    // menunda crawl seluruh situs. Kota lain tetap bisa dibuka, tetapi noindex.
    ...cities.filter((c) => POPULAR_SLUGS.includes(c.slug)).map((c) => url(`/jadwal-sholat/${c.slug}/`)),
    ...categories.filter((c) => !isThinCategory(c)).map((c) => url(categoryPath(c))),
    ...articles.map((a) => url(a.path, a.updatedAt)),
    '</urlset>',
  ].join('\n');

  return new Response(body, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=600' },
  });
};
