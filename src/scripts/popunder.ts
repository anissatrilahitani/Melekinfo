/**
 * Pop-under PopCash, dibatasi agar pembaca tetap nyaman:
 * - tidak pernah di halaman pertama yang dibuka dalam satu sesi (pembaca baru tidak langsung "disambut" iklan),
 * - paling banyak sekali per 24 jam per browser,
 * - tanpa fallback pop-up (hanya pop-under di belakang tab aktif).
 * Aktif hanya bila POPCASH_UID dan POPCASH_WID diisi di env server (lihat BaseLayout).
 */
const el = document.getElementById('popcash-config');
const config: { uid: string; wid: string } | null = el ? JSON.parse(el.textContent ?? 'null') : null;

const DAY = 24 * 60 * 60 * 1000;

function eligible() {
  if (!config || navigator.webdriver) return false;
  try {
    const views = Number(sessionStorage.getItem('melek:pv') ?? 0) + 1;
    sessionStorage.setItem('melek:pv', String(views));
    if (views < 2) return false;
    const last = Number(localStorage.getItem('melek:pop') ?? 0);
    if (Date.now() - last < DAY) return false;
    localStorage.setItem('melek:pop', String(Date.now()));
    return true;
  } catch {
    // Penyimpanan diblokir: batas frekuensi tidak bisa dijamin, jadi jangan tampilkan.
    return false;
  }
}

if (eligible()) {
  Object.assign(window, { uid: config!.uid, wid: config!.wid });
  const load = (src: string, onerror?: () => void) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    if (onerror) s.onerror = onerror;
    document.body.appendChild(s);
  };
  load('https://cdn.popcash.net/show.js', () => load('https://cdn2.popcash.net/show.js'));
}

export {};
