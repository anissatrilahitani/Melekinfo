import { wpGet } from './wp';

/** Akun media sosial dari wp-admin → Media Sosial (endpoint mu-plugin /melekinfo/v1/social). */
export type SocialLinks = {
  facebook: string;
  instagram: string;
  tiktok: string;
  x: string;
  youtube: string;
  whatsappChannel: string;
  googleNews: string;
};

let current: SocialLinks = { facebook: '', instagram: '', tiktok: '', x: '', youtube: '', whatsappChannel: '', googleNews: '' };

/**
 * Dipanggil middleware di awal setiap request (seperti banner iklan), supaya komponen bisa membaca
 * datanya secara sinkron. Cache 5 menit, dibersihkan webhook revalidate saat pengaturan disimpan.
 * Bila WordPress tidak bisa dihubungi, data terakhir tetap dipakai.
 */
export async function loadSocialLinks() {
  try {
    current = { ...current, ...(await wpGet<Partial<SocialLinks>>('/melekinfo/v1/social')).data };
  } catch (err) {
    console.warn('[social] gagal memuat media sosial:', (err as Error).message);
  }
}

export const socialLinks = () => current;
