import webpush, { type PushSubscription } from 'web-push';
import { env } from './env';

/**
 * Web Push (standar VAPID): gratis, tanpa layanan pihak ketiga. Langganan disimpan di
 * WordPress (mu-plugin); frontend yang mengirim notifikasinya.
 * Buat kunci sekali: `npx web-push generate-vapid-keys`, isi ke .env.
 */
export const pushPublicKey = () => env('PUSH_VAPID_PUBLIC_KEY');
export const isPushEnabled = () => Boolean(env('PUSH_VAPID_PUBLIC_KEY') && env('PUSH_VAPID_PRIVATE_KEY'));

const api = () => (env('WP_API_URL') || 'http://localhost:8080/wp-json').replace(/\/$/, '');
const headers = () => ({ 'Content-Type': 'application/json', 'X-Melekinfo-Secret': env('REVALIDATE_SECRET') });

export async function saveSubscription(sub: PushSubscription) {
  const res = await fetch(`${api()}/melekinfo/v1/push/subscriptions`, { method: 'POST', headers: headers(), body: JSON.stringify(sub) });
  return res.ok;
}

export type PushPayload = { title: string; body: string; url: string; image?: string; tag?: string };

/** Kirim ke semua pelanggan; langganan yang sudah tidak berlaku (404/410) dihapus. */
export async function sendToAll(payload: PushPayload) {
  webpush.setVapidDetails(`mailto:${env('PUSH_CONTACT_EMAIL') || 'redaksi@melekinfo.com'}`, env('PUSH_VAPID_PUBLIC_KEY'), env('PUSH_VAPID_PRIVATE_KEY'));
  const res = await fetch(`${api()}/melekinfo/v1/push/subscriptions`, { headers: headers() });
  if (!res.ok) throw new Error(`Gagal mengambil daftar langganan (${res.status})`);
  const subs = (await res.json()) as PushSubscription[];

  const expired: string[] = [];
  let sent = 0;
  const body = JSON.stringify(payload);
  // Kirim bertahap agar tidak membanjiri jaringan saat pelanggan banyak.
  for (let i = 0; i < subs.length; i += 50) {
    await Promise.all(
      subs.slice(i, i + 50).map((sub) =>
        webpush
          .sendNotification(sub, body, { TTL: 60 * 60 * 6, urgency: 'high' })
          .then(() => sent++)
          .catch((err: { statusCode?: number }) => {
            if (err.statusCode === 404 || err.statusCode === 410) expired.push(sub.endpoint);
          }),
      ),
    );
  }
  if (expired.length) {
    await fetch(`${api()}/melekinfo/v1/push/subscriptions`, { method: 'DELETE', headers: headers(), body: JSON.stringify({ endpoints: expired }) });
  }
  return { total: subs.length, sent, removed: expired.length };
}
