import type { APIRoute } from 'astro';
import { isPushEnabled, saveSubscription } from '@/lib/push';

/** Browser pembaca mendaftarkan langganan notifikasi; diteruskan ke WordPress. */
export const POST: APIRoute = async ({ request }) => {
  if (!isPushEnabled()) return new Response('Notifikasi belum diaktifkan', { status: 404 });
  let sub: any;
  try {
    sub = await request.json();
  } catch {
    return new Response('Data tidak valid', { status: 400 });
  }
  if (typeof sub?.endpoint !== 'string' || !sub.endpoint.startsWith('https://') || !sub?.keys?.p256dh || !sub?.keys?.auth) {
    return new Response('Data tidak valid', { status: 400 });
  }
  const ok = await saveSubscription({ endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } }).catch(() => false);
  return new Response(null, { status: ok ? 204 : 502 });
};
