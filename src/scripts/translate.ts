/**
 * Penghubung ke widget Google Translate (translate_a/element.js).
 * Bahasa pilihan disimpan Google di cookie `googtrans=/id/<kode>`, sehingga ikut
 * terbawa saat pengunjung berpindah halaman.
 */
declare global {
  interface Window {
    google?: any;
    __gtInit?: () => void;
  }
}

const SOURCE = 'id';
let loading: Promise<void> | null = null;

function readCookie() {
  return document.cookie.match(/(?:^|;\s*)googtrans=([^;]+)/)?.[1] ?? '';
}

export function activeLanguage() {
  const target = decodeURIComponent(readCookie()).split('/')[2];
  return target && target !== SOURCE ? target : SOURCE;
}

/** Google membaca cookie di host saat ini dan di domain induk (.melekinfo.com); keduanya diatur. */
function writeCookie(value: string, maxAge: number) {
  const host = location.hostname;
  const base = `googtrans=${value}; path=/; max-age=${maxAge}; SameSite=Lax`;
  document.cookie = base;
  if (host.includes('.') && !/^[\d.]+$/.test(host)) {
    document.cookie = `${base}; domain=.${host.split('.').slice(-2).join('.')}`;
  }
}

/**
 * <title> tidak bisa diberi `translate="no"`, jadi Google ikut menerjemahkan nama brand
 * (mis. "MelekInfo" → "LiteracyInfo"). Kembalikan bagian setelah " | " ke aslinya.
 */
function keepBrandInTitle() {
  const original = document.title;
  const sep = original.lastIndexOf(' | ');
  if (sep < 0) return;
  const brand = original.slice(sep + 3);
  const fix = () => {
    const i = document.title.lastIndexOf(' | ');
    if (i >= 0 && document.title.slice(i + 3) !== brand) document.title = `${document.title.slice(0, i)} | ${brand}`;
  };
  const titleEl = document.querySelector('title');
  if (titleEl) new MutationObserver(fix).observe(titleEl, { childList: true, characterData: true, subtree: true });
}

export function initTranslate() {
  loading ??= new Promise((resolve, reject) => {
    keepBrandInTitle();
    window.__gtInit = () => {
      new window.google.translate.TranslateElement({ pageLanguage: SOURCE, autoDisplay: false }, 'gt-element');
      resolve();
    };
    const s = document.createElement('script');
    s.src = 'https://translate.google.com/translate_a/element.js?cb=__gtInit';
    s.async = true;
    s.onerror = () => reject(new Error('Google Translate gagal dimuat'));
    document.head.appendChild(s);
  });
  return loading;
}

/** Hapus pilihan bahasa tanpa reload (dipakai sebelum widget dimuat). */
export const clearLanguage = () => writeCookie('', 0);

/** Ganti bahasa tanpa reload bila widget sudah siap; kembali ke bahasa asli dengan reload. */
export async function setLanguage(code: string) {
  if (code === SOURCE) {
    if (activeLanguage() === SOURCE) return;
    writeCookie('', 0);
    location.reload();
    return;
  }

  writeCookie(`/${SOURCE}/${code}`, 60 * 60 * 24 * 365);
  try {
    await initTranslate();
  } catch {
    return;
  }

  // Widget membuat <select class="goog-te-combo"> secara asinkron; tunggu lalu pilih bahasanya.
  for (let i = 0; i < 50; i++) {
    const combo = document.querySelector<HTMLSelectElement>('.goog-te-combo');
    if (combo) {
      combo.value = code;
      combo.dispatchEvent(new Event('change'));
      return;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
}

export {};
