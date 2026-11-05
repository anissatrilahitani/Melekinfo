import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from './env';

/** Harus sama persis dengan melekinfo_preview_sig() di wordpress/mu-plugins/melekinfo-headless.php. */
export function verifyPreviewToken(id: number, exp: number, sig: string) {
  const secret = env('PREVIEW_SECRET');
  if (!secret || !Number.isInteger(id) || id <= 0 || !Number.isInteger(exp) || exp * 1000 < Date.now()) return false;
  const expected = createHmac('sha256', secret).update(`${id}.${exp}`).digest('hex');
  return expected.length === sig.length && timingSafeEqual(Buffer.from(expected), Buffer.from(sig));
}
