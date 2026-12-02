// Textos y rutas de la tienda. Los textos viven en archivos JSON (uno por idioma):
//   src/i18n/locales/es.json   src/i18n/locales/en.json
// Astro decide el idioma por la URL:  /...  -> es (por defecto, sin prefijo)   /en/...  -> en
import es from './locales/es.json'
import en from './locales/en.json'

// ---------- 1. Idiomas disponibles ----------
// Para agregar un idioma: crea locales/<código>.json, impórtalo aquí y agrégalo a `dictionaries`.
export const dictionaries = { es, en }
export type Locale = keyof typeof dictionaries
export const locales = Object.keys(dictionaries) as Locale[]
export const defaultLocale: Locale = 'es'

// Idiomas con prefijo en la URL (todos menos el de por defecto)
export const altLocales = locales.filter((l) => l !== defaultLocale)
export const isLocale = (value: unknown): value is Locale => typeof value === 'string' && value in dictionaries
export const isAltLocale = (value: unknown): value is Locale => isLocale(value) && value !== defaultLocale

export type Alternates = Partial<Record<Locale, string>>

export function getLocale(currentLocale: string | undefined): Locale {
  return isLocale(currentLocale) ? currentLocale : defaultLocale
}

// ---------- 2. Traducción ----------
// es.json es la referencia: sus claves son las únicas válidas. Si a otro idioma le falta una clave,
// TypeScript lo marca (npm run build) y, en ejecución, se usa el texto en español.
export type UiKey = keyof typeof es
export const ui: Record<Locale, Record<UiKey, string>> = dictionaries

export type Translate = (key: UiKey, vars?: Record<string, string | number>) => string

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

// ---------- 3. Rutas por idioma ----------
// Español: /categoria/3, /producto/7, /carrito. Resto de idiomas: /<código>/category/3, /<código>/product/7, /<código>/cart
// (una sola carpeta src/pages/[lang]/ atiende a todos). Las páginas sin traducir mantienen su ruta en español.
const prefix = (l: Locale) => (l === defaultLocale ? '' : `/${l}`)

export const paths = {
  home: (l: Locale) => (l === defaultLocale ? '/' : `/${l}/`),
  category: (l: Locale, id: string) => (l === defaultLocale ? `/categoria/${id}` : `${prefix(l)}/category/${id}`),
  product: (l: Locale, id: string) => (l === defaultLocale ? `/producto/${id}` : `${prefix(l)}/product/${id}`),
  cart: (l: Locale) => (l === defaultLocale ? '/carrito' : `${prefix(l)}/cart`),
}

// Páginas equivalentes en cada idioma (para hreflang y para el selector de idioma)
const forAll = (build: (l: Locale) => string): Alternates =>
  Object.fromEntries(locales.map((l) => [l, build(l)])) as Alternates

export const alternates = {
  home: (): Alternates => forAll((l) => paths.home(l)),
  category: (id: string): Alternates => forAll((l) => paths.category(l, id)),
  product: (id: string): Alternates => forAll((l) => paths.product(l, id)),
  cart: (): Alternates => forAll((l) => paths.cart(l)),
}

// ---------- 4. Datos del idioma que también salen del JSON ----------
export const ogLocale = Object.fromEntries(locales.map((l) => [l, ui[l]['lang.og']])) as Record<Locale, string>
export const languageName = (l: Locale) => ui[l]['lang.name']
export const languageShort = (l: Locale) => ui[l]['lang.short']
