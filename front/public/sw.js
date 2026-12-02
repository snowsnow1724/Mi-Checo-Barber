/* eslint-env serviceworker */
// ChecoBarber · Service Worker (temario 3.3)
// Escrito a mano (sin Workbox) para que se vea el ciclo install -> activate -> fetch.
// @vite-pwa/astro (strategies: 'injectManifest', swSrc: 'public/sw.js') reemplaza el punto de
// inyección (la constante PRECACHE, más abajo) por la lista de archivos con hash del build.
// OJO: el texto del punto de inyección debe aparecer UNA sola vez en este archivo.

// ---------- Configuración ----------
// true  = también se guardan las páginas del catálogo vistas con sesión iniciada (aparece el nombre del usuario).
// false = solo se guardan las que el servidor marca como públicas (visitantes sin sesión).
const GUARDAR_PAGINAS_CON_SESION = true
const MAX_PAGINAS = 40
const MAX_IMAGENES = 120
const TIMEOUT_RED_MS = 5000
// Idiomas con prefijo en la URL (los de astro.config.mjs menos el de por defecto). Al agregar un idioma, agrégalo aquí.
const IDIOMAS = ['en']

const PRECACHE = self.__WB_MANIFEST || []
const VERSION = hashCorto(JSON.stringify(PRECACHE))
const CACHE_SHELL = `cb-shell-${VERSION}` // se renueva en cada build
const CACHE_PAGINAS = 'cb-pages-v1' // catálogo y fichas (network-first)
const CACHE_ASSETS = 'cb-assets-v1' // imágenes y otros estáticos (cache-first)
const OFFLINE_URL = '/offline.html'
const SYNC_TAG = 'enviar-citas-pendientes'
const HOSTS_IMAGENES = ['res.cloudinary.com']

function hashCorto(texto) {
  let h = 5381
  for (let i = 0; i < texto.length; i++) h = ((h << 5) + h + texto.charCodeAt(i)) | 0
  return (h >>> 0).toString(36)
}

// ---------- 1. INSTALL: precache del shell ----------
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_SHELL)

      // offline.html es imprescindible: si falla, la instalación falla y sigue el SW anterior.
      // Vercel puede servirla como /offline (URLs limpias): se prueban ambas rutas.
      await guardarPaginaOffline(cache)

      const extras = ['/icons/icon-192.png', '/icons/icon-512.png', '/logo.webp', '/logo.jpg', '/favicon.svg']
      const urls = new Set(extras)
      for (const entrada of PRECACHE) {
        const url = typeof entrada === 'string' ? entrada : entrada.url
        urls.add(new URL(url, self.registration.scope).pathname)
      }
      // CSS, JS, fuentes e iconos: lo que falle no bloquea la instalación
      await Promise.allSettled([...urls].filter((url) => url !== OFFLINE_URL).map((url) => precachear(cache, url)))

      // HTML del shell: la portada (catálogo) en cada idioma queda lista aunque el usuario aún no navegue
      for (const portadaUrl of ['/', ...IDIOMAS.map((l) => `/${l}/`)]) {
        try {
          const portada = await fetch(new Request(portadaUrl, { cache: 'reload' }))
          if (esRespuestaGuardable(portada)) {
            await (await caches.open(CACHE_PAGINAS)).put(portadaUrl, await sinRedireccion(portada))
          }
        } catch {
          /* sin red durante la instalación: se guardará en la primera visita */
        }
      }

      await self.skipWaiting() // el SW nuevo no espera a que se cierren las pestañas
    })()
  )
})

// ---------- 2. ACTIVATE: limpiar cachés viejas y tomar el control ----------
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const vigentes = [CACHE_SHELL, CACHE_PAGINAS, CACHE_ASSETS]
      for (const nombre of await caches.keys()) {
        if (nombre.startsWith('cb-') && !vigentes.includes(nombre)) await caches.delete(nombre)
      }
      await self.clients.claim() // controla también las pestañas ya abiertas
    })()
  )
})

// ---------- 3. FETCH: decidir red / caché / mezcla ----------
self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  const mismoOrigen = url.origin === self.location.origin

  // Agendar cita sin red -> se guarda y se envía luego (Background Sync)
  if (request.method === 'POST' && mismoOrigen && url.pathname === '/citas') {
    event.respondWith(enviarCitaOGuardar(event))
    return
  }
  if (request.method !== 'GET') return

  if (request.mode === 'navigate' && mismoOrigen) {
    event.respondWith(esPaginaDeCatalogo(url) ? paginaNetworkFirst(event) : paginaSoloRed(request))
    return
  }

  // Imágenes (locales y Cloudinary): cache-first
  if (request.destination === 'image' && (mismoOrigen || HOSTS_IMAGENES.includes(url.hostname))) {
    event.respondWith(imagenCacheFirst(request, event))
    return
  }

  // JS, CSS, fuentes e iconos propios: cache-first
  if (mismoOrigen && (['script', 'style', 'font'].includes(request.destination) || url.pathname.startsWith('/icons/'))) {
    event.respondWith(cacheFirst(request, event))
  }
  // Todo lo demás (APIs, Mercado Pago, PayPal, mapas...) pasa directo a la red
})

// Un navegador rechaza responder una navegación con una respuesta que vino de una redirección
// (response.redirected). Se reconstruye la respuesta sin esa marca antes de guardarla.
async function sinRedireccion(res) {
  if (!res.redirected) return res
  return new Response(await res.blob(), { status: res.status, statusText: res.statusText, headers: res.headers })
}

async function precachear(cache, url) {
  const res = await fetch(new Request(url, { cache: 'reload' }))
  if (!res.ok) throw new Error(`HTTP ${res.status} en ${url}`)
  await cache.put(url, await sinRedireccion(res))
}

async function guardarPaginaOffline(cache) {
  let ultimoError
  for (const ruta of [OFFLINE_URL, '/offline']) {
    try {
      const res = await fetch(new Request(ruta, { cache: 'reload' }))
      if (!res.ok) throw new Error(`HTTP ${res.status} en ${ruta}`)
      await cache.put(OFFLINE_URL, await sinRedireccion(res)) // siempre se guarda con la clave /offline.html
      return
    } catch (err) {
      ultimoError = err
    }
  }
  throw ultimoError
}

// Páginas públicas del catálogo que sí se guardan para usar sin conexión
function esPaginaDeCatalogo(url) {
  const p = url.pathname
  const esp = p === '/' || p === '/carrito' || p.startsWith('/categoria/') || p.startsWith('/producto/')
  const otro = IDIOMAS.some((l) => p === `/${l}` || p === `/${l}/` || p === `/${l}/cart` || p.startsWith(`/${l}/category/`) || p.startsWith(`/${l}/product/`))
  return esp || otro
}

// Una respuesta se guarda solo si salió bien y la página no reportó un error de backend
function esRespuestaGuardable(res) {
  if (!res || !res.ok) return false
  if (res.headers.has('X-Pagina-Con-Error')) return false
  if (!GUARDAR_PAGINAS_CON_SESION) {
    const cc = (res.headers.get('Cache-Control') || '').toLowerCase()
    if (!cc.includes('public')) return false
  }
  return true
}

// --- network-first: catálogo y ficha de producto ---
async function paginaNetworkFirst(event) {
  const { request } = event
  const cache = await caches.open(CACHE_PAGINAS)
  try {
    const res = await fetchConTimeout(request, TIMEOUT_RED_MS)
    if (esRespuestaGuardable(res)) {
      event.waitUntil(cache.put(request, res.clone()).then(() => recortar(CACHE_PAGINAS, MAX_PAGINAS)).catch(() => {}))
      return res
    }
    // La red respondió pero con error (backend dormido, 404...): si hay copia buena, se usa esa
    const copia = await cache.match(request)
    return copia || res
  } catch {
    const copia = await cache.match(request)
    return copia || (await paginaSinConexion())
  }
}

// --- resto de páginas (login, checkout, citas, admin...): siempre red; sin red -> offline.html ---
async function paginaSoloRed(request) {
  try {
    return await fetch(request)
  } catch {
    return paginaSinConexion()
  }
}

async function paginaSinConexion() {
  const guardada = await caches.match(OFFLINE_URL)
  return (
    guardada ||
    new Response('<h1>Sin conexión</h1><p>Esta página no está guardada.</p>', {
      status: 503,
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    })
  )
}

function fetchConTimeout(request, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms)
    fetch(request).then(
      (res) => { clearTimeout(t); resolve(res) },
      (err) => { clearTimeout(t); reject(err) }
    )
  })
}

// --- cache-first: estáticos ---
async function cacheFirst(request, event) {
  const guardada = await caches.match(request)
  if (guardada) return guardada
  const res = await fetch(request)
  if (res.ok) {
    const copia = res.clone()
    event.waitUntil(caches.open(CACHE_ASSETS).then((c) => c.put(request, copia)).catch(() => {}))
  }
  return res
}

async function imagenCacheFirst(request, event) {
  const guardada = await caches.match(request)
  if (guardada) return guardada
  try {
    // Las imágenes de otro dominio llegan "opacas"; se piden con CORS para poder guardarlas completas
    const mismoOrigen = new URL(request.url).origin === self.location.origin
    const res = mismoOrigen
      ? await fetch(request)
      : await fetch(new Request(request.url, { mode: 'cors', credentials: 'omit' })).catch(() => fetch(request))
    if (res.ok) {
      const copia = res.clone()
      event.waitUntil(
        caches.open(CACHE_ASSETS).then((c) => c.put(request, copia)).then(() => recortar(CACHE_ASSETS, MAX_IMAGENES)).catch(() => {})
      )
    }
    return res
  } catch {
    return Response.error() // sin red y sin copia: la <img> falla y ProductImage la quita
  }
}

async function recortar(nombreCache, maximo) {
  const cache = await caches.open(nombreCache)
  const claves = await cache.keys()
  for (let i = 0; i < claves.length - maximo; i++) await cache.delete(claves[i])
}

// ---------- 4. Citas sin red: Background Sync ----------
async function enviarCitaOGuardar(event) {
  const copia = event.request.clone()
  try {
    return await fetch(event.request)
  } catch {
    try {
      const campos = Object.fromEntries(await copia.formData())
      await guardarPendiente({ campos, creada: Date.now() })
      if ('sync' in self.registration) await self.registration.sync.register(SYNC_TAG)
      return new Response(paginaCitaPendiente(), { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } })
    } catch {
      return paginaSinConexion()
    }
  }
}

self.addEventListener('sync', (event) => {
  if (event.tag === SYNC_TAG) event.waitUntil(enviarPendientes())
})

let enviando = null
function enviarPendientes() {
  if (!enviando) enviando = procesarPendientes().finally(() => { enviando = null })
  return enviando
}

async function procesarPendientes() {
  const pendientes = await listarPendientes()
  if (pendientes.length === 0) return
  const resumen = { enviadas: 0, rechazadas: 0, sesionVencida: 0 }

  for (const { key, value } of pendientes) {
    // Si no hay red, fetch lanza el error y el navegador reintenta el sync más tarde
    const res = await fetch('/citas', { method: 'POST', body: new URLSearchParams(value.campos), credentials: 'same-origin' })
    if (res.status >= 500) throw new Error('Servidor no disponible')

    const final = new URL(res.url)
    if (res.redirected && final.pathname === '/citas' && final.searchParams.has('ok')) resumen.enviadas++
    else if (final.pathname === '/login') resumen.sesionVencida++
    else resumen.rechazadas++ // horario ocupado u otro rechazo del servidor: no se reintenta
    await borrarPendiente(key)
  }

  await avisar(resumen)
}

async function avisar({ enviadas, rechazadas, sesionVencida }) {
  for (const cliente of await self.clients.matchAll({ includeUncontrolled: true })) {
    cliente.postMessage({ tipo: 'CITAS_SINCRONIZADAS', enviadas, rechazadas, sesionVencida })
  }
  let titulo = 'ChecoBarber'
  let cuerpo = ''
  if (enviadas) { titulo = 'Cita agendada'; cuerpo = 'Tu cita pendiente se envió al volver la conexión.' }
  else if (sesionVencida) { titulo = 'Inicia sesión para agendar'; cuerpo = 'Tu sesión venció antes de enviar la cita.' }
  else if (rechazadas) { titulo = 'No se pudo agendar'; cuerpo = 'El horario ya no estaba disponible. Elige otro.' }
  await mostrarNotificacion(titulo, { body: cuerpo, tag: 'cita-pendiente', data: { url: '/citas' } })
}

function paginaCitaPendiente() {
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Cita guardada | ChecoBarber</title>
<style>body{font-family:system-ui,sans-serif;margin:0;min-height:100vh;display:grid;place-items:center;background:#fff;color:#171717;padding:24px;text-align:center}
main{max-width:420px}a{display:inline-block;margin-top:16px;padding:8px 16px;background:#171717;color:#fff;text-decoration:none}</style></head>
<body><main><h1 id="t">Cita guardada</h1>
<p id="m">No hay conexión. Guardamos tu solicitud y la enviaremos sola cuando vuelva internet. Puedes cerrar esta página.</p>
<a href="/citas">Volver a citas</a></main>
<script>
navigator.serviceWorker.addEventListener('message', function (e) {
  if (!e.data || e.data.tipo !== 'CITAS_SINCRONIZADAS') return
  var t = document.getElementById('t'), m = document.getElementById('m')
  if (e.data.enviadas) { t.textContent = '¡Cita agendada!'; m.textContent = 'Volvió la conexión y tu cita ya quedó registrada.' }
  else if (e.data.sesionVencida) { t.textContent = 'Inicia sesión'; m.textContent = 'Tu sesión venció; inicia sesión y agenda de nuevo.' }
  else { t.textContent = 'No se pudo agendar'; m.textContent = 'Ese horario ya no estaba disponible. Elige otro.' }
})
</script></body></html>`
}

// IndexedDB mínima para la cola de citas pendientes
function abrirDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('cb-pendientes', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('citas', { autoIncrement: true })
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}
async function guardarPendiente(valor) {
  const db = await abrirDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('citas', 'readwrite')
    tx.objectStore('citas').add(valor)
    tx.oncomplete = () => { db.close(); resolve() }
    tx.onerror = tx.onabort = () => { db.close(); reject(tx.error) }
  })
}
async function borrarPendiente(clave) {
  const db = await abrirDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('citas', 'readwrite')
    tx.objectStore('citas').delete(clave)
    tx.oncomplete = () => { db.close(); resolve() }
    tx.onerror = tx.onabort = () => { db.close(); reject(tx.error) }
  })
}
async function listarPendientes() {
  const db = await abrirDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('citas', 'readonly')
    const store = tx.objectStore('citas')
    const claves = store.getAllKeys()
    const valores = store.getAll()
    tx.oncomplete = () => { db.close(); resolve(claves.result.map((key, i) => ({ key, value: valores.result[i] }))) }
    tx.onerror = tx.onabort = () => { db.close(); reject(tx.error) }
  })
}

// ---------- 5. Notification API ----------
async function mostrarNotificacion(titulo, opciones) {
  if (!('Notification' in self) || Notification.permission !== 'granted') return
  await self.registration.showNotification(titulo, { icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', ...opciones })
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const destino = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href
  event.waitUntil(
    (async () => {
      const ventanas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const abierta = ventanas.find((v) => v.url === destino)
      if (abierta) return abierta.focus()
      return self.clients.openWindow(destino)
    })()
  )
})

// Preparado para push real (requiere un servidor que envíe avisos; hoy nada los envía)
self.addEventListener('push', (event) => {
  let datos = {}
  try { datos = event.data ? event.data.json() : {} } catch { /* texto plano */ }
  event.waitUntil(mostrarNotificacion(datos.title || 'ChecoBarber', { body: datos.body || '', data: { url: datos.url || '/' } }))
})

// ---------- 6. Mensajes desde la página ----------
self.addEventListener('message', (event) => {
  const tipo = event.data && event.data.tipo
  if (tipo === 'LIMPIAR_PAGINAS') event.waitUntil(caches.delete(CACHE_PAGINAS)) // al cerrar sesión
  if (tipo === 'REINTENTAR') event.waitUntil(enviarPendientes().catch(() => {})) // volvió la red (navegadores sin Background Sync)
})
