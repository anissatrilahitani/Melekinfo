// @ts-check
import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  // Ganti dengan domain produksi — dipakai untuk canonical, sitemap, RSS, dan OG.
  site: process.env.SITE_URL ?? 'https://melekinfo.com',
  trailingSlash: 'ignore',
  output: 'server',
  adapter: node({ mode: 'standalone', bodySizeLimit: 12 * 1024 * 1024 }),
  security: {
    checkOrigin: true,
    // Header X-Forwarded-* dari Caddy hanya dipercaya untuk domain ini (cek CSRF dan IP rate limit login).
    allowedDomains: [{ hostname: new URL(process.env.SITE_URL ?? 'https://melekinfo.com').hostname, protocol: 'https' }],
  },
  vite: {
    plugins: [tailwindcss()],
  },
});
