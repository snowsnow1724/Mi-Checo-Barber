import type { APIRoute } from 'astro'
import { isAltLocale, ui } from '@/i18n/ui'

// Manifiesto de la app para cada idioma con prefijo: /manifest.en.webmanifest, /manifest.fr.webmanifest...
// Los textos salen del JSON del idioma (claves manifest.*). El de español lo genera @vite-pwa/astro.
export const GET: APIRoute = ({ params }) => {
  const lang = params.lang
  if (!isAltLocale(lang)) return new Response(null, { status: 404 })
  const t = ui[lang]
  return new Response(
    JSON.stringify({
      id: `/${lang}/`,
      name: t['manifest.name'],
      short_name: t['manifest.shortName'],
      description: t['manifest.description'],
      lang,
      dir: 'ltr',
      start_url: `/${lang}/`,
      scope: '/',
      display: 'standalone',
      theme_color: '#171717',
      background_color: '#ffffff',
      icons: [
        { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    }),
    { headers: { 'Content-Type': 'application/manifest+json; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } }
  )
}
