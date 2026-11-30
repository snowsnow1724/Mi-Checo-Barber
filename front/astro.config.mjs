import { defineConfig, envField } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';
import vercel from '@astrojs/vercel';
import { AstroPWAIntegration as AstroPWA } from '@vite-pwa/astro';

// https://astro.build/config
export default defineConfig({
  output: 'server',
  adapter: vercel(),
  integrations: [
    react(),
    AstroPWA({
      // Service Worker propio en public/sw.js (JavaScript clásico). Con @vite-pwa/astro 2.x,
      // injectManifest solo INYECTA en él la lista de archivos del build (self.__WB_MANIFEST);
      // no lo compila. El registro lo hace BaseLayout.astro.
      strategies: 'injectManifest',
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'favicon.ico', 'icons/apple-touch-icon.png'],
      maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
      injectManifest: {
        swSrc: 'public/sw.js',
        // Shell: JS, CSS, fuentes, offline.html, iconos y logo. Las páginas SSR NO van aquí:
        // se guardan en tiempo de ejecución (network-first) desde sw.js.
        globPatterns: ['**/*.{js,css,woff2,html}', 'icons/*.png', 'favicon.*', 'logo.webp', 'logo.jpg'],
        globIgnores: [
          'sw.js',
          'workbox-*.js',
          // Panel de administración, pago y facturación: no se usan sin conexión
          '**/*Admin*',
          '**/Checkout.*',
          '**/Payment.*',
          '**/PickupPayments.*',
          '**/paymentsApi.*',
          '**/Invoice*',
          '**/DatosFiscales*',
          '**/FiscalFields.*',
          '**/OrderTracking.*',
          '**/ClientRouter*',
          // De la fuente solo el subconjunto latino
          '**/jetbrains-mono-cyrillic*',
          '**/jetbrains-mono-greek*',
          '**/jetbrains-mono-latin-ext*',
          '**/jetbrains-mono-vietnamese*',
        ],
      },
      manifest: {
        id: '/',
        name: 'ChecoBarber · Barbería y tienda',
        short_name: 'ChecoBarber',
        description: 'Productos para cabello y barba, y citas en ChecoBarber.',
        lang: 'es',
        dir: 'ltr',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        // Tokens de diseño de src/styles/global.css:
        //   --primary    oklch(0.205 0 0) = #171717  -> theme_color
        //   --background oklch(1 0 0)     = #ffffff  -> background_color
        theme_color: '#171717',
        background_color: '#ffffff',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  devToolbar: {
    enabled: false,
  },

  env: {
    schema: {
      CLOUDINARY_CLOUD_NAME: envField.string({ context: 'server', access: 'secret' }),
      CLOUDINARY_API_KEY: envField.string({ context: 'server', access: 'secret' }),
      CLOUDINARY_API_SECRET: envField.string({ context: 'server', access: 'secret' }),
      GRAPHQL_URL: envField.string({
        context: 'server',
        access: 'secret',
        default: 'http://127.0.0.1:4000/',
      }),

      PUBLIC_GRAPHQL_WS_URL: envField.string({
        context: 'client',
        access: 'public',
        default: 'ws://localhost:4000/graphql',
      }),

      PUBLIC_PAYPAL_CLIENT_ID: envField.string({
        context: 'client',
        access: 'public',
        default: '',
        optional: true,
      }),

      PUBLIC_MP_PUBLIC_KEY: envField.string({
        context: 'client',
        access: 'public',
        default: '',
        optional: true,
      }),

      PUBLIC_GOOGLE_MAPS_KEY: envField.string({
        context: 'client',
        access: 'public',
        default: '',
        optional: true,
      }),

      PUBLIC_SHOP_MAP_QUERY: envField.string({
        context: 'client',
        access: 'public',
        default: 'ChecoBarber',
        optional: true,
      }),
    },
  },

  vite: {
    plugins: [tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve('./src'),
      },
    },
  },
});
