/** Bagian sistem Banner Iklan yang dipakai server dan browser (tanpa impor modul server). */
export type BannerLike = { id?: number; campaign: string; src: string; code?: string | null };

/** Identitas banner untuk aturan "maksimal sekali per halaman". */
export const bannerKey = (b: BannerLike) => (b.code ? `code:${b.id ?? b.campaign}` : b.src);

/**
 * Isi iframe untuk banner kode. Tiap kode diberi dokumen sendiri: variabel global seperti
 * `atOptions` Adsterra tidak saling menimpa bila ada beberapa banner di satu halaman, dan
 * ukurannya tetap sejak awal (tidak menggeser isi halaman).
 */
export const bannerCodeDocument = (code: string) =>
  `<!doctype html><html><head><meta charset="utf-8"><base target="_blank"><style>html,body{margin:0;padding:0;overflow:hidden;background:transparent}body{display:flex;justify-content:center}</style></head><body>${code}</body></html>`;
