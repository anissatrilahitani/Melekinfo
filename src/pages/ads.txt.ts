import type { APIRoute } from 'astro';
import { getAds } from '@/site.config';

/** ads.txt wajib untuk AdSense: dibuat otomatis dari ADSENSE_CLIENT. */
export const GET: APIRoute = () => {
  const publisher = getAds().client.replace(/^ca-/, '');
  const body = publisher
    ? `google.com, ${publisher}, DIRECT, f08c47fec0942fa0\n`
    : '# Isi ADSENSE_CLIENT untuk mengaktifkan ads.txt\n';
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
