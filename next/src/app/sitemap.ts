import type { MetadataRoute } from 'next'
import { siteConfig } from '@/config/site.config'
import { productGuides } from '@/content/guides'
import { i18n, type Locale } from '@/i18n-config'
import { getProducts } from '@/lib/products-api'

export const revalidate = 300

const pages = ['', '/products', '/about', '/contact', '/news', '/faq', '/purchasing']

function pageUrl(locale: Locale, path: string) {
  return new URL(`/${locale}${path}`, siteConfig.siteUrl).href
}

function alternates(path: string, locales: readonly Locale[]) {
  return { languages: Object.fromEntries(locales.map((locale) => [locale, pageUrl(locale, path)])) }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const catalogs = await Promise.all(i18n.locales.map(async (locale) => ({
    locale,
    products: new Map((await getProducts(locale)).map((product) => [product.slug, product])),
  })))
  const entries: MetadataRoute.Sitemap = []

  for (const { locale, products } of catalogs) {
    for (const path of pages) entries.push({ url: pageUrl(locale, path), alternates: alternates(path, i18n.locales) })

    for (const guide of productGuides[locale]) {
      const path = `/news/${encodeURIComponent(guide.id)}`
      const languages = i18n.locales.filter((language) => productGuides[language].some((translation) => translation.id === guide.id))
      entries.push({ url: pageUrl(locale, path), alternates: alternates(path, languages) })
    }

    for (const product of Array.from(products.values())) {
      const path = `/products/${encodeURIComponent(product.slug)}`
      const languages = catalogs.filter((catalog) => catalog.products.has(product.slug)).map((catalog) => catalog.locale)
      const modified = product.updated_at ? new Date(product.updated_at) : undefined
      entries.push({
        url: pageUrl(locale, path),
        alternates: alternates(path, languages),
        ...(modified && Number.isFinite(modified.getTime()) ? { lastModified: modified } : {}),
      })
    }
  }

  return entries
}
