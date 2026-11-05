/**
 * Baca env saat runtime (process.env, dipakai di Docker) dengan fallback ke
 * import.meta.env (file .env saat `astro dev`). Jangan pakai import.meta.env langsung
 * untuk nilai yang berbeda per server, karena Vite membekukannya saat build.
 */
export function env(name: string): string {
  return process.env[name] ?? (import.meta.env as Record<string, string | undefined> | undefined)?.[name] ?? '';
}

export const isProd = () => env('NODE_ENV') === 'production' || import.meta.env.PROD;
