/**
 * "Artikel tersimpan" dan "Lanjutkan membaca", disimpan di localStorage pembaca
 * (tanpa akun, tidak dikirim ke server).
 */
export type LibraryItem = { id: number; title: string; href: string; image: string; category: string; at: number; progress?: number };

const SAVED = 'melek:saved';
const HISTORY = 'melek:history';
const MAX_SAVED = 100;
const MAX_HISTORY = 20;

function read(key: string): LibraryItem[] {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '[]');
  } catch {
    return [];
  }
}

function write(key: string, items: LibraryItem[]) {
  try {
    localStorage.setItem(key, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent('melek:library'));
  } catch {}
}

export const savedItems = () => read(SAVED);
export const isSaved = (id: number) => read(SAVED).some((i) => i.id === id);

export function toggleSaved(item: Omit<LibraryItem, 'at'>) {
  const items = read(SAVED);
  const exists = items.some((i) => i.id === item.id);
  write(SAVED, exists ? items.filter((i) => i.id !== item.id) : [{ ...item, at: Date.now() }, ...items].slice(0, MAX_SAVED));
  return !exists;
}

export function removeSaved(id: number) {
  write(SAVED, read(SAVED).filter((i) => i.id !== id));
}

/** Catat posisi baca (0–1). Dipanggil berkala saat pembaca menggulir artikel. */
export function recordProgress(item: Omit<LibraryItem, 'at' | 'progress'>, progress: number) {
  const rest = read(HISTORY).filter((i) => i.id !== item.id);
  write(HISTORY, [{ ...item, progress: Math.round(progress * 100) / 100, at: Date.now() }, ...rest].slice(0, MAX_HISTORY));
}

/** Artikel yang dibuka 7 hari terakhir dan belum selesai dibaca (10–85%). */
export function unfinished(limit = 3) {
  const week = Date.now() - 7 * 86_400_000;
  return read(HISTORY)
    .filter((i) => i.at > week && (i.progress ?? 0) >= 0.1 && (i.progress ?? 0) < 0.85)
    .slice(0, limit);
}
