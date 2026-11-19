/// <reference types="astro/client" />

declare namespace App {
  interface Locals {
    /** Edisi bahasa halaman: 'en' untuk /en/..., selain itu 'id'. Diisi src/middleware.ts. */
    lang: import('./lib/i18n').Lang;
  }
}
