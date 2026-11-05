import type { APIRoute } from 'astro';
import { timingSafeEqual } from 'node:crypto';
import { invalidateCache } from '@/lib/cache';
import { env } from '@/lib/env';

/** Dipanggil mu-plugin WordPress setiap kali artikel, kategori, atau profil penulis berubah. */
export const POST: APIRoute = async ({ request }) => {
  const secret = env('REVALIDATE_SECRET');
  const given = request.headers.get('x-revalidate-secret') ?? '';
  if (!secret || given.length !== secret.length || !timingSafeEqual(Buffer.from(given), Buffer.from(secret))) {
    return new Response('Forbidden', { status: 403 });
  }
  invalidateCache();
  return Response.json({ ok: true });
};
