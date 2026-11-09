/**
 * Parameter resmi kalkulator. PERBARUI SETIAP TAHUN dan cantumkan dasar hukumnya.
 * Diperiksa terakhir: 9 November 2026.
 */

/** Zakat (BAZNAS). */
export const ZAKAT = {
  year: 2026,
  /** Nisab zakat penghasilan/jasa, Keputusan Ketua BAZNAS No. 15 Tahun 2026 (21 Feb 2026). */
  incomeNisabYear: 91_681_728,
  incomeNisabMonth: 7_640_144,
  incomeSource: 'Keputusan Ketua BAZNAS No. 15 Tahun 2026',
  /** Zakat mal/emas: nisab 85 gram emas, haul 1 tahun. */
  goldNisabGram: 85,
  rate: 0.025,
};

/** PPh 21 karyawan tetap (UU HPP, PMK 101/2016, PMK 168/2023). */
export const PPH21 = {
  year: 2026,
  /** Tarif Pasal 17 ayat (1) huruf a: [batas atas lapisan PKP, tarif]. */
  brackets: [
    [60_000_000, 0.05],
    [250_000_000, 0.15],
    [500_000_000, 0.25],
    [5_000_000_000, 0.3],
    [Infinity, 0.35],
  ] as [number, number][],
  ptkpSelf: 54_000_000,
  ptkpMarried: 4_500_000,
  ptkpPerDependent: 4_500_000,
  maxDependents: 3,
  jobCostRate: 0.05,
  jobCostMaxYear: 6_000_000,
  /** PPh 21 DTP 2026 (PMK 105/2025): sektor tertentu, gaji bruto tetap ≤ Rp10 juta/bulan. */
  dtpMaxMonthly: 10_000_000,
  dtpSectors: 'alas kaki, tekstil dan pakaian jadi, furnitur, kulit dan barang dari kulit, serta pariwisata',
};

/** Iuran BPJS (persentase dari upah). */
export const BPJS = {
  year: 2026,
  /** BPJS Kesehatan pekerja penerima upah, Perpres 59/2024: batas upah Rp12 juta. */
  health: { employee: 0.01, employer: 0.04, wageCap: 12_000_000 },
  /** Jaminan Hari Tua: tanpa batas upah. */
  jht: { employee: 0.02, employer: 0.037 },
  /** Jaminan Pensiun: batas upah Rp11.086.300 sejak Maret 2026. */
  jp: { employee: 0.01, employer: 0.02, wageCap: 11_086_300 },
  /** JKK (0,24%–1,74% sesuai risiko kerja) dan JKM: ditanggung pemberi kerja. */
  jkkDefault: 0.0024,
  jkm: 0.003,
};
