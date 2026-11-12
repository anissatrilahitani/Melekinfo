import { t, type Lang } from '@/lib/i18n';

/**
 * Bahasa edisi halaman untuk teks yang dibuat JavaScript. Dibaca dari data-edition di <html>
 * (bukan atribut lang, yang diubah Google Translate saat halaman diterjemahkan).
 */
export const edition: Lang = document.documentElement.dataset.edition === 'en' ? 'en' : 'id';
export const tc = t(edition);
