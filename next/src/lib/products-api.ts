import 'server-only'
import { cache } from 'react'
import { Locale } from '@/i18n-config'

type Visibility = 'published' | 'draft'

export interface ProductCategoryRecord {
  slug: string
  parent_slug: string | null
  locale: Locale
  name: string
  description: string | null
  display_order: number
  visibility: Visibility
}

export interface ProductRecord {
  slug: string
  category_slug: string | null
  locale: Locale
  name: string
  short_description: string | null
  description: string | null
  price: number | null
  original_price?: number | null
  currency: string
  images: string[]
  tags: string[]
  specifications: Record<string, unknown>
  display_order: number
  visibility: Visibility
  extra: Record<string, unknown>
  category_name?: string | null
  created_at?: string
  updated_at?: string
}

interface ApiListResponse<T> {
  ok: boolean
  data: T[]
  total?: number
}

interface ApiItemResponse<T> {
  ok: boolean
  data: T
}

export interface ProductMetric {
  value: string
  label: string
}

export interface ProductListCard {
  id: string
  model: string
  subtitle: string
  description: string
  specs: string[]
  image: string | null
  imageIsReference: boolean
  brand: string
  resolution: string
  interfaces: string[]
  applications: string[]
}

export interface ProductFamilySection {
  id: string
  name: string
  lead: string
  products: ProductListCard[]
  children: Array<{ id: string; name: string }>
}

export interface ProductDetailView {
  id: string
  familyId: string
  familyName: string
  model: string
  subtitle: string
  description: string
  specs: string[]
  image: string
  hasImage: boolean
  intro: string
  highlights: string[]
  applications: string[]
  metrics: ProductMetric[]
  sourceUrl: string | null
  sourceName: string
  sourceIsCatalog: boolean
  documents: Array<{ label: string; url: string }>
}

const CATEGORY_IMAGE_MAP: Record<string, string> = {
  cores: '/assets/images/services/services-1-1.jpg',
  lenses: '/assets/images/services/services-1-2.jpg',
  eyepieces: '/assets/images/services/services-1-3.jpg',
  systems: '/assets/images/services/services-1-4.jpg',
}

const PRODUCT_IMAGE_FALLBACK = '/assets/images/services/services-details-benefit-img.jpg'
const DEFAULT_API_URL = 'http://43.139.70.61:3001'
const PRODUCTS_PAGE_SIZE = 100
const MAX_PRODUCT_PAGES = 20

const getApiBaseUrl = (): string | null => {
  const apiUrl = process.env.SEO_API_URL || process.env.NEXT_PUBLIC_API_URL || DEFAULT_API_URL
  if (!apiUrl) {
    return null
  }

  return apiUrl.replace(/\/+$/, '')
}

async function fetchFromApi<T>(path: string): Promise<T | null> {
  const apiBaseUrl = getApiBaseUrl()
  if (!apiBaseUrl) {
    return null
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 8000)
  try {
    const response = await fetch(`${apiBaseUrl}${path}`, {
      headers: {
        'Content-Type': 'application/json',
        'x-cooyue-internal': 'server-rendered',
      },
      next: { revalidate: 300 },
      signal: controller.signal,
    })

    if (!response.ok) {
      if (response.status === 404) {
        return null
      }
      throw new Error(`Products API error: ${response.status}`)
    }

    return (await response.json()) as T
  } catch (error) {
    console.warn(`[Products API] Failed to fetch ${path}.`, error)
    throw error
  } finally { clearTimeout(timeout) }
}

export const getProductCategories = cache(async (locale: Locale): Promise<ProductCategoryRecord[]> => {
  const response = await fetchFromApi<ApiListResponse<ProductCategoryRecord>>(
    `/api/products/categories?locale=${locale}`
  )
  if (!response?.ok || !Array.isArray(response.data)) throw new Error('Invalid product categories response')
  return response.data.filter((category) => category.visibility === 'published' && category.locale === locale)
})

export const getProducts = cache(async (locale: Locale): Promise<ProductRecord[]> => {
  const fetchPage = async (page: number) => {
    const response = await fetchFromApi<ApiListResponse<ProductRecord>>(
      `/api/products?locale=${locale}&page=${page}&pageSize=${PRODUCTS_PAGE_SIZE}`
    )
    if (!response?.ok || !Array.isArray(response.data) || typeof response.total !== 'number') throw new Error('Invalid products response')
    return response
  }
  const [firstPage, categories] = await Promise.all([fetchPage(1), getProductCategories(locale)])
  const totalPages = Math.ceil(firstPage.total! / PRODUCTS_PAGE_SIZE)
  if (totalPages > MAX_PRODUCT_PAGES) throw new Error('Product catalog exceeds the supported page limit')
  const products = [...firstPage.data]
  for (let page = 2; page <= totalPages; page += 3) {
    const pages = await Promise.all(Array.from({ length: Math.min(3, totalPages - page + 1) }, (_item, offset) => fetchPage(page + offset)))
    pages.forEach((result) => products.push(...result.data))
  }
  return products.filter((record) => isPublicProduct(record, locale, categories))
})

function isPublicProduct(record: ProductRecord, locale: Locale, categories: ProductCategoryRecord[]) {
  if (record.visibility !== 'published' || record.locale !== locale) return false
  if (asRecord(record.extra).sample_entry === true) return false
  let categorySlug = record.category_slug
  const visited = new Set<string>()
  while (categorySlug) {
    const category = categories.find((item) => item.slug === categorySlug)
    if (!category || visited.has(categorySlug)) return false
    visited.add(categorySlug)
    categorySlug = category.parent_slug
  }
  return true
}

export const getProductBySlug = cache(async (locale: Locale, slug: string): Promise<ProductRecord | null> => {
  const [response, categories] = await Promise.all([
    fetchFromApi<ApiItemResponse<ProductRecord>>(`/api/products/${encodeURIComponent(slug)}?locale=${locale}`),
    getProductCategories(locale),
  ])
  if (!response) return null
  if (!response.ok || response.data?.slug !== slug || !['published', 'draft'].includes(response.data.visibility)) throw new Error('Invalid product response')
  return isPublicProduct(response.data, locale, categories) ? response.data : null
})

export const getRelatedProducts = cache(async (locale: Locale, slug: string): Promise<ProductRecord[]> => {
  const [response, categories] = await Promise.all([
    fetchFromApi<ApiListResponse<ProductRecord>>(`/api/products/${encodeURIComponent(slug)}/related?locale=${locale}&limit=3`),
    getProductCategories(locale),
  ])
  if (!response?.ok || !Array.isArray(response.data)) throw new Error('Invalid related products response')
  return response.data.filter((record) => isPublicProduct(record, locale, categories))
})

function asRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>
  }
  return {}
}

function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => String(item)).filter(Boolean)
  }
  return []
}

function asMetricArray(value: unknown): ProductMetric[] {
  if (!Array.isArray(value)) {
    return []
  }

  return value
    .map((item) => {
      if (!item || typeof item !== 'object') {
        return null
      }

      const metric = item as Record<string, unknown>
      const metricValue = metric.value ? String(metric.value) : ''
      const metricLabel = metric.label ? String(metric.label) : ''

      if (!metricValue || !metricLabel) {
        return null
      }

      return {
        value: metricValue,
        label: metricLabel,
      }
    })
    .filter((item): item is ProductMetric => Boolean(item))
}

function getSpecs(record: ProductRecord): string[] {
  const specifications = asRecord(record.specifications)
  const cards = asStringArray(specifications.cards)
  if (cards.length > 0) {
    return cards
  }

  const metrics = asMetricArray(specifications.metrics)
  if (metrics.length > 0) {
    return metrics.map((metric) => `${metric.label}: ${metric.value}`)
  }

  return []
}

function getMetrics(record: ProductRecord): ProductMetric[] {
  const extra = asRecord(record.extra)
  const extraMetrics = asMetricArray(extra.metrics)
  if (extraMetrics.length > 0) {
    return extraMetrics
  }

  const specifications = asRecord(record.specifications)
  const specMetrics = asMetricArray(specifications.metrics)
  if (specMetrics.length > 0) {
    return specMetrics
  }

  return getSpecs(record).slice(0, 3).map((item, index) => ({
    value: item,
    label: `Spec ${index + 1}`,
  }))
}

function getImage(record: ProductRecord): string {
  const productImage = getProductImage(record)
  if (productImage) {
    return productImage
  }
  if (record.category_slug && CATEGORY_IMAGE_MAP[record.category_slug]) {
    return CATEGORY_IMAGE_MAP[record.category_slug]
  }
  return PRODUCT_IMAGE_FALLBACK
}

function getProductImage(record: ProductRecord): string | null {
  const extra = asRecord(record.extra)
  if (typeof extra.cover_image === 'string' && extra.cover_image) {
    return extra.cover_image
  }
  if (record.images[0]) {
    return record.images[0]
  }
  if (record.slug === 'teledyne-flir-oem-boson') {
    return '/assets/images/products/boson.png'
  }
  return null
}

function getSourceUrl(record: ProductRecord): string | null {
  for (const value of [asRecord(record.extra).source_url, asRecord(record.specifications).source_url]) {
    if (typeof value !== 'string') continue
    try {
      const url = new URL(value)
      if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) return url.href
    } catch {}
  }
  return null
}

function getDocuments(record: ProductRecord): Array<{ label: string; url: string }> {
  const extra = asRecord(record.extra)
  const documents = [extra.documents, extra.source_documents].flatMap((value) => Array.isArray(value) ? value : [])
  return documents.flatMap((item) => {
    const document = asRecord(item)
    const label = document.label || document.title
    if (typeof label !== 'string' || typeof document.url !== 'string') return []
    try {
      const url = new URL(document.url)
      return url.protocol === 'https:' && !url.username && !url.password ? [{ label, url: url.href }] : []
    } catch { return [] }
  }).filter((document, index, all) => all.findIndex((entry) => entry.url === document.url) === index)
}

function getPurchaseFilters(record: ProductRecord) {
  const specifications = asRecord(record.specifications)
  const extra = asRecord(record.extra)
  const filters = asRecord(specifications.purchase_filters)
  const metrics = getMetrics(record)
  const resolution = filters.resolution || metrics.find((metric) => /(?:IR|thermal|detector|native).*resolution|(?:红外|热成像|探测器).*分辨率/i.test(metric.label))?.value || ''
  const dimensions = String(resolution).match(/(\d+)\s*[x×*]\s*(\d+)/i)
  const interfaces = asStringArray(filters.interfaces)
  const interfaceText = metrics.filter((metric) => /interface|connectivity|接口|连接|USB|Wi-Fi|Bluetooth|output|input|输出|输入/i.test(metric.label)
    && !/^(no|none|not supported|不支持|无|—|-)$/i.test(metric.value.trim())).map((metric) => `${metric.label} ${metric.value}`).join(' ')
  return {
    brand: String(extra.brand || specifications.brand || ''),
    resolution: dimensions ? `${dimensions[1]} × ${dimensions[2]}` : '',
    interfaces: interfaces.length ? interfaces : ['USB-C', 'USB', 'Ethernet', 'SDI', 'HDMI', 'Wi-Fi', 'Bluetooth'].filter((value) => new RegExp(`\\b${value}\\b`, 'i').test(interfaceText)),
    applications: asStringArray(filters.applications).length ? asStringArray(filters.applications) : asStringArray(extra.applications),
  }
}

export function toProductFamilySections(
  categories: ProductCategoryRecord[],
  products: ProductRecord[]
): ProductFamilySection[] {
  return categories
    .map((category) => {
      const categoryProducts = products
        .filter((product) => product.category_slug === category.slug)
        .sort((a, b) => a.display_order - b.display_order)

      return {
        id: category.slug,
        name: category.name,
        lead: category.description || '',
        children: categories.filter((child) => child.parent_slug === category.slug).map((child) => ({ id: child.slug, name: child.name })),
        products: categoryProducts.map((record) => {
          const extra = asRecord(record.extra)
          return {
            id: record.slug,
            model: typeof extra.model === 'string' && extra.model ? extra.model : record.name,
            subtitle:
              typeof extra.subtitle === 'string' && extra.subtitle
                ? extra.subtitle
                : record.short_description || record.name,
            description:
              typeof extra.card_description === 'string' && extra.card_description
                ? extra.card_description
                : record.short_description || record.description || '',
            specs: getSpecs(record),
            image: getProductImage(record),
            imageIsReference: extra.image_confidence === 'source_page_fallback',
            ...getPurchaseFilters(record),
          }
        }),
      }
    })
}

export function toProductDetail(record: ProductRecord): ProductDetailView {
  const extra = asRecord(record.extra)
  const highlights = asStringArray(extra.highlights)
  const applications = asStringArray(extra.applications)
  const specifications = asRecord(record.specifications)

  return {
    id: record.slug,
    familyId: record.category_slug || 'products',
    familyName:
      (typeof extra.family_name === 'string' && extra.family_name) ||
      record.category_name ||
      record.category_slug ||
      'Products',
    model: (typeof extra.model === 'string' && extra.model) || record.name,
    subtitle:
      (typeof extra.subtitle === 'string' && extra.subtitle) ||
      record.short_description ||
      record.name,
    description:
      (typeof extra.card_description === 'string' && extra.card_description) ||
      record.short_description ||
      record.description ||
      '',
    specs: getSpecs(record),
    image: getImage(record),
    hasImage: Boolean(getProductImage(record)),
    intro: record.description || record.short_description || record.name,
    highlights: highlights.length > 0 ? highlights : getSpecs(record),
    applications,
    metrics: getMetrics(record),
    sourceUrl: getSourceUrl(record),
    sourceName: [extra.source_name, specifications.source_name, specifications.source_type].find((value): value is string => typeof value === 'string' && Boolean(value.trim())) || '',
    sourceIsCatalog: extra.source_scope === 'catalog' || /\/industrial-products\/?$|\/oem\/?$|\/products\/?$/.test(getSourceUrl(record) || ''),
    documents: getDocuments(record),
  }
}

export function getCategoryImage(slug: string): string {
  return CATEGORY_IMAGE_MAP[slug] || PRODUCT_IMAGE_FALLBACK
}
