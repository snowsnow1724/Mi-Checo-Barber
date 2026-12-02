/// <reference types="astro/client" />

declare namespace App {
  interface Locals {
    user: import('./domain/auth/User').User | null;
    token: string | null;
    backendDown: boolean;
    // Idioma de esta petición (lo decide src/middleware.ts)
    locale: import('./i18n/ui').Locale;
  }
}
