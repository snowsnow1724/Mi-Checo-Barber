import { defineMiddleware } from 'astro:middleware'
import { BackendUnavailableError } from '@/application/errors'
import { endSession, readSessionToken } from '@/infrastructure/auth/session'
import { getCurrentUser } from '@/infrastructure/container'
import { isLocale, LANG_COOKIE, localeFromHeader } from '@/i18n/ui'
import type { User } from '@/domain/auth/User'

// Páginas que requieren haber iniciado sesión
const PROTECTED = ['/checkout', '/pago', '/mis-compras', '/datos-fiscales']

const ADMIN_ONLY = ['/dashboard']

const UN_ANIO = 60 * 60 * 24 * 365

export const onRequest = defineMiddleware(async (context, next) => {
  // ---------- Idioma ----------
  // 1) ¿Se picó el botón de idioma? (/cualquier-pagina?lang=en)
  //    Se guarda la cookie y se regresa a la misma página sin el ?lang (URL limpia).
  const pedido = context.url.searchParams.get('lang')
  if (isLocale(pedido)) {
    context.cookies.set(LANG_COOKIE, pedido, { path: '/', maxAge: UN_ANIO, sameSite: 'lax' })
    const limpia = new URL(context.url)
    limpia.searchParams.delete('lang')
    return context.redirect(limpia.pathname + limpia.search)
  }

  // 2) Cookie guardada  ->  3) idioma del navegador  ->  4) español
  const guardado = context.cookies.get(LANG_COOKIE)?.value
  context.locals.locale = isLocale(guardado)
    ? guardado
    : localeFromHeader(context.request.headers.get('accept-language'))

  // ---------- Sesión ----------
  const token = readSessionToken(context.cookies)
  let user: User | null = null
  let backendDown = false

  if (token) {
    try {
      user = await getCurrentUser.execute(token)
      // null = token vencido o inválido: se limpia la cookie
      if (!user) endSession(context.cookies)
    } catch (err) {
      // Backend caído: seguimos como anónimo pero NO borramos la cookie (el usuario no hizo nada mal)
      if (!(err instanceof BackendUnavailableError)) throw err
      backendDown = true
    }
  }

  context.locals.user = user
  context.locals.token = user ? token : null
  context.locals.backendDown = backendDown

  const { pathname, search } = context.url
  const needsAdmin = ADMIN_ONLY.some((path) => pathname === path || pathname.startsWith(`${path}/`))
  const isProtected = PROTECTED.some((path) => pathname === path || pathname.startsWith(`${path}/`))

  if (isProtected && !user) {
    if (backendDown) {
      return new Response('El servidor no está disponible. Intenta de nuevo en un momento.', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '30' },
      })
    }
    return context.redirect(`/login?next=${encodeURIComponent(pathname + search)}`)
  }

  if (needsAdmin && user?.role !== 'ADMIN') {
    if (backendDown || user) return context.redirect('/')
    return context.redirect(`/login?next=${encodeURIComponent(pathname + search)}`)
  }

  const response = await next()

  // ---------- Caché e idioma ----------
  // La MISMA URL se ve en español o en inglés según la cookie. Por eso ningún caché compartido
  // (el CDN de Vercel) debe guardar la página: si no, a todos les mostraría el primer idioma que guardó.
  if (response.headers.get('Content-Type')?.includes('text/html')) {
    try {
      response.headers.set('Content-Language', context.locals.locale)
      response.headers.append('Vary', 'Cookie, Accept-Language')
      if (response.headers.get('Cache-Control')?.includes('public')) {
        response.headers.set('Cache-Control', 'private, no-cache')
      }
    } catch {
      // Algunas respuestas traen cabeceras de solo lectura: se dejan como vienen
    }
  }

  return response
})
