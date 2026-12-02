// Textos de la tienda. Los textos viven en archivos JSON (uno por idioma):
//   src/i18n/locales/es.json   src/i18n/locales/en.json
// El idioma NO va en la URL ni en carpetas: se guarda en la cookie "lang" (ver src/middleware.ts).
// Todas las páginas tienen una sola ruta (/, /producto/7, /carrito...) y muestran el idioma elegido.
import es from './locales/es.json'
import en from './locales/en.json'

// ---------- 1. Idiomas disponibles ----------
// Para agregar un idioma: crea locales/fr.json (mismas claves que es.json), impórtalo arriba
// y agrégalo aquí: { es, en, fr }. No hace falta crear carpetas ni páginas nuevas.
export const dictionaries = { es, en }
export type Locale = keyof typeof dictionaries
export const locales = Object.keys(dictionaries) as Locale[]
export const defaultLocale: Locale = 'es'

// Nombre de la cookie donde se guarda el idioma elegido
export const LANG_COOKIE = 'lang'

export const isLocale = (value: unknown): value is Locale =>
  typeof value === 'string' && value in dictionaries

// Idioma preferido del navegador. Ej. Accept-Language: "en-US,en;q=0.9,es;q=0.8" -> "en"
export function localeFromHeader(header: string | null): Locale {
  for (const part of (header ?? '').split(',')) {
    const code = part.split(';')[0].trim().slice(0, 2).toLowerCase()
    if (isLocale(code)) return code
  }
  return defaultLocale
}

// ---------- 2. Traducción ----------
// es.json es la referencia: sus claves son las únicas válidas. Si a otro idioma le falta una clave,
// TypeScript lo marca (npm run build) y, en ejecución, se usa el texto en español.
export type UiKey = keyof typeof es
export const ui: Record<Locale, Record<UiKey, string>> = dictionaries

export type Translate = (key: UiKey, vars?: Record<string, string | number>) => string

// Uso:  const t = useTranslations(Astro.locals.locale)   ->   t('nav.login')   t('nav.greeting', { name })
export function useTranslations(locale: Locale): Translate {
  const dict = ui[locale]
  return (key, vars = {}) =>
    Object.entries(vars).reduce(
      (text, [name, value]) => text.replaceAll(`{${name}}`, () => String(value)),
      dict[key] ?? ui[defaultLocale][key]
    )
}

// Etiquetas de la página del carrito (la isla React las recibe como props)
export type CartLabels = Record<Extract<UiKey, `cartview.${string}`>, string>
export function cartLabels(locale: Locale): CartLabels {
  return Object.fromEntries(
    Object.entries(ui[locale]).filter(([key]) => key.startsWith('cartview.'))
  ) as CartLabels
}

// ---------- 3. Datos del idioma que también salen del JSON ----------
export const ogLocale = Object.fromEntries(locales.map((l) => [l, ui[l]['lang.og']])) as Record<Locale, string>
export const languageName = (l: Locale) => ui[l]['lang.name']
export const languageShort = (l: Locale) => ui[l]['lang.short']
