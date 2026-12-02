import type { AstroGlobal } from 'astro'
import type { Category } from '@/domain/catalog/Category'
import type { Product } from '@/domain/catalog/Product'
import { getCategories, getCategoryById, getProductById, listProducts } from '@/infrastructure/container'

// Cabeceras de caché: solo se cachea en el borde lo que es igual para todos los visitantes
function setCache(Astro: AstroGlobal, isPublic: boolean) {
  Astro.response.headers.set('Cache-Control', isPublic ? 'public, s-maxage=30, stale-while-revalidate=300' : 'private, no-store')
}

// El Service Worker no guarda la página si el backend falló (así no pisa la copia buena)
function markError(Astro: AstroGlobal, error: string) {
  if (error) Astro.response.headers.set('X-Pagina-Con-Error', '1')
}

const errorText = (err: unknown) => (err instanceof Error ? err.message : 'Error de conexión.')

export async function loadHome(Astro: AstroGlobal) {
  // Búsqueda del encabezado: /?q=cera
  const search = (Astro.url.searchParams.get('q') ?? '').trim()
  const term = search.toLowerCase()
  let categories: Category[] = []
  let products: Product[] = []
  let error = ''

  try {
    const [categoriesData, productsData] = await Promise.all([getCategories.execute(), listProducts.execute()])
    categories = categoriesData
    products = term
      ? productsData.filter((p) => p.name.toLowerCase().includes(term) || (p.description && p.description.toLowerCase().includes(term)))
      : productsData
  } catch (err) {
    error = errorText(err)
  }

  setCache(Astro, !term && !error && !Astro.locals.user)
  markError(Astro, error)
  return { categories, products, search, error }
}

export async function loadCategory(Astro: AstroGlobal) {
  const id = Astro.params.id ?? ''
  let categories: Category[] = []
  let category: Category | null = null
  let error = ''

  try {
    ;[categories, category] = await Promise.all([getCategories.execute(), getCategoryById.execute(id)])
  } catch (err) {
    error = errorText(err)
  }

  if (!error && !category) Astro.response.status = 404
  setCache(Astro, !error && !!category && !Astro.locals.user)
  markError(Astro, error)
  return { id, categories, category, error }
}

export async function loadProduct(Astro: AstroGlobal) {
  const id = Astro.params.id ?? ''
  let product: Product | null = null
  let error = ''

  try {
    product = await getProductById.execute(id)
  } catch (err) {
    error = errorText(err)
  }

  if (!error && !product) Astro.response.status = 404
  setCache(Astro, !error && !!product && !Astro.locals.user)
  markError(Astro, error)
  return { id, product, error }
}
