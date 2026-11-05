/**
 * Cache in-memory untuk data dari WordPress. Aplikasi berjalan sebagai satu proses,
 * jadi webhook /api/revalidate cukup memanggil `invalidateCache()`.
 *
 * - Request yang sama dan sedang berjalan digabung (tidak membanjiri WordPress).
 * - Bila WordPress lambat/mati, data lama tetap disajikan (stale-on-error),
 *   sehingga situs publik tetap hidup.
 */
type Entry = { value: unknown; expires: number };

const store = new Map<string, Entry>();
const inflight = new Map<string, Promise<unknown>>();
const MAX_ENTRIES = 2000;

export async function cached<T>(key: string, ttlSeconds: number, load: () => Promise<T>): Promise<T> {
  const hit = store.get(key);
  if (hit && hit.expires > Date.now()) return hit.value as T;

  const pending = inflight.get(key);
  if (pending) return pending as Promise<T>;

  const promise = load()
    .then((value) => {
      if (store.size >= MAX_ENTRIES) store.delete(store.keys().next().value!);
      store.set(key, { value, expires: Date.now() + ttlSeconds * 1000 });
      return value;
    })
    .catch((err) => {
      if (hit) {
        console.warn(`[cache] gagal memuat ${key}, menyajikan data lama:`, (err as Error).message);
        return hit.value as T;
      }
      throw err;
    })
    .finally(() => inflight.delete(key));

  inflight.set(key, promise);
  return promise;
}

/** Tandai semua data kedaluwarsa. Data lama tetap disimpan sebagai cadangan stale-on-error. */
export function invalidateCache() {
  for (const entry of store.values()) entry.expires = 0;
}
