'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Locale } from '@/i18n-config'
import type { ProductFamilySection } from '@/lib/products-api'
import styles from './catalog.module.css'

interface ProductCatalogProps {
  sections: ProductFamilySection[]
  lang: Locale
  contactLabel: string
  viewLabel: string
  moreLabel: string
  lessLabel: string
}

const PAGE_SIZE = 12
const UNKNOWN = '__unknown__'
const emptyFilters = { category: '', brand: '', resolution: '', application: '', connection: '' }

export default function ProductCatalog({ sections, lang, contactLabel, viewLabel }: ProductCatalogProps) {
  const chinese = lang === 'zh'
  const [filters, setFilters] = useState(emptyFilters)
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({})
  const dropdownRef = useRef<HTMLDetailsElement>(null)
  const products = useMemo(() => sections.flatMap((section) => section.products.map((product) => ({ ...product, section }))), [sections])
  const categoryIds = (category: string, visited = new Set<string>()): string[] => {
    if (visited.has(category)) return []
    visited.add(category)
    return [category, ...(sections.find((section) => section.id === category)?.children || []).flatMap((child) => categoryIds(child.id, visited))]
  }
  const emptyCategoryAnchors = sections.filter((section) => !section.products.length)

  useEffect(() => {
    const closeOutside = (event: Event) => {
      const dropdown = dropdownRef.current
      if (dropdown?.open && event.target instanceof Node && !dropdown.contains(event.target)) dropdown.open = false
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      const dropdown = dropdownRef.current
      if (event.key === 'Escape' && dropdown?.open) {
        dropdown.open = false
        dropdown.querySelector('summary')?.focus()
      }
    }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('focusin', closeOutside)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('focusin', closeOutside)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [])

  useEffect(() => {
    const syncCategory = (category = window.location.hash.slice(1)) => {
      if (sections.some((section) => section.id === category)) {
        setFilters({ ...emptyFilters, category })
        setQuery('')
        setPage(1)
        window.setTimeout(() => document.getElementById('catalog-results')?.scrollIntoView({ block: 'start' }), 0)
      }
    }
    const onHashChange = () => syncCategory()
    const onCategoryLink = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const anchor = (event.target as Element)?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!anchor || anchor.target === '_blank') return
      const destination = new URL(anchor.href, window.location.href)
      if (destination.origin === window.location.origin && destination.pathname === `/${lang}/products`) syncCategory(destination.hash.slice(1))
    }
    syncCategory()
    window.addEventListener('hashchange', onHashChange)
    document.addEventListener('click', onCategoryLink)
    return () => { window.removeEventListener('hashchange', onHashChange); document.removeEventListener('click', onCategoryLink) }
  }, [sections, lang])

  const choices = (values: string[]) => Array.from(new Set(values.filter(Boolean))).sort((left, right) => left.localeCompare(right))
  const normalizedQuery = query.normalize('NFKC').trim().toLowerCase()
  const exactModels = normalizedQuery ? products.filter((product) => [product.model, `${product.brand} ${product.model}`, product.id].some((value) => value.toLowerCase() === normalizedQuery)) : []
  const categorySet = new Set(filters.category ? categoryIds(filters.category) : [])
  const matches = products.filter((product) => {
    const matchValue = (value: string, selected: string) => !selected || (selected === UNKNOWN ? !value : value === selected)
    const matchArray = (values: string[], selected: string) => !selected || (selected === UNKNOWN ? !values.length : values.includes(selected))
    return (!filters.category || categorySet.has(product.section.id))
      && matchValue(product.brand, filters.brand) && matchValue(product.resolution, filters.resolution)
      && matchArray(product.applications, filters.application) && matchArray(product.interfaces, filters.connection)
      && (!normalizedQuery || (exactModels.length ? exactModels.some((exact) => exact.id === product.id)
        : `${product.brand} ${product.model} ${product.description}`.toLowerCase().includes(normalizedQuery)))
  })
  const totalPages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const visible = matches.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const activeCount = Object.values(filters).filter(Boolean).length
  const updateFilter = (field: keyof typeof filters, value: string) => {
    setFilters((current) => ({ ...current, [field]: value })); setPage(1)
    if (field === 'category') window.history.replaceState(null, '', window.location.pathname + window.location.search + (value ? `#${value}` : ''))
  }
  const reset = () => { setFilters(emptyFilters); setQuery(''); setPage(1); window.history.replaceState(null, '', window.location.pathname + window.location.search) }
  const filterControls = [
    { field: 'brand' as const, label: chinese ? '品牌' : 'Brand', values: choices(products.map((product) => product.brand)) },
    { field: 'resolution' as const, label: chinese ? '原生红外分辨率' : 'Native IR resolution', values: choices(products.map((product) => product.resolution)) },
    { field: 'application' as const, label: chinese ? '用途' : 'Application', values: choices(products.flatMap((product) => product.applications)) },
    { field: 'connection' as const, label: chinese ? '接口' : 'Interface', values: choices(products.flatMap((product) => product.interfaces)) },
  ]

  return <div id="catalog-results" className={`products-catalog__list ${styles.catalog}`}>
    {emptyCategoryAnchors.map((section) => <span key={section.id} id={section.id} className={styles.anchor} aria-hidden="true" />)}
    <div className={styles.toolbar}>
      <label className={styles.search}>{chinese ? '搜索品牌或型号' : 'Search brand or model'}
        <input type="search" value={query} placeholder={chinese ? '例如 MiniE' : 'For example, MiniE'} onChange={(event) => { setQuery(event.target.value); setPage(1) }} />
      </label>
      <details ref={dropdownRef} className={styles.dropdown}>
        <summary>{chinese ? '采购筛选' : 'Filter products'}{activeCount ? ` (${activeCount})` : ''}</summary>
        <div className={styles.filters}>
          <label>{chinese ? '产品分类' : 'Category'}<select aria-label={chinese ? '产品分类' : 'Category'} value={filters.category} onChange={(event) => updateFilter('category', event.target.value)}>
            <option value="">{chinese ? '全部分类' : 'All categories'}</option>
            {sections.filter((section) => section.products.length || section.children.length).map((section) => <option key={section.id} value={section.id}>{section.name}</option>)}
          </select></label>
          {filterControls.map(({ field, label, values }) => <label key={field}>{label}<select aria-label={label} value={filters[field]} onChange={(event) => updateFilter(field, event.target.value)}>
            <option value="">{chinese ? '不限' : 'Any'}</option>
            {values.map((value) => <option key={value} value={value}>{value}</option>)}
            <option value={UNKNOWN}>{chinese ? '待确认 / 未列出' : 'Not listed / to confirm'}</option>
          </select></label>)}
          <button type="button" onClick={reset}>{chinese ? '清除筛选' : 'Clear filters'}</button>
        </div>
      </details>
    </div>
    <p role="status" aria-live="polite">{chinese ? `找到 ${matches.length} 个产品，当前显示 ${visible.length} 个` : `${matches.length} products found · showing ${visible.length}`}{exactModels.length ? (chinese ? ' · 精确型号匹配' : ' · Exact model matches') : ''}</p>
    {(activeCount > 0 || query) && <button type="button" className={styles.reset} onClick={reset}>{chinese ? '重置全部条件' : 'Reset all conditions'}</button>}
    {!matches.length && <p>{chinese ? '没有符合全部条件的产品。请减少筛选条件，或联系销售确认未列参数。' : 'No products match all conditions. Try fewer filters or ask sales about specifications not yet listed.'}</p>}
    {!matches.length && <Link href={`/${lang}/contact${filters.category ? `?category=${encodeURIComponent(filters.category)}` : ''}`}>{contactLabel}</Link>}
    {sections.filter((section) => visible.some((product) => product.section.id === section.id)).map((section) => <section key={section.id} id={section.id} className="products-catalog__section products-anchor">
      <div className="products-catalog__section-header">
        <div><h3 className="products-catalog__section-title">{section.name}</h3><p className="products-catalog__section-lead">{section.lead}</p></div>
        <Link href={`/${lang}/contact?category=${encodeURIComponent(section.id)}&from=${encodeURIComponent(`/${lang}/products#${section.id}`)}`} className="products-catalog__header-link">{contactLabel}<span className="fa fa-angle-right" aria-hidden="true" /></Link>
      </div>
      <div className="row products-catalog__grid">{visible.filter((product) => product.section.id === section.id).map((product) => <div key={product.id} className="col-xl-4 col-lg-4 col-md-6">
        <Link href={`/${lang}/products/${product.id}`} className="products-catalog__card">
          <div className={styles.image}>
            {product.image && !failedImages[product.id] ? <img src={product.image} alt={product.model} width={320} height={220} loading="lazy" decoding="async" onError={() => setFailedImages((current) => ({ ...current, [product.id]: true }))} />
              : <span>{chinese ? '型号图片待确认' : 'Model image to be confirmed'}</span>}
            {product.image && !failedImages[product.id] && product.imageIsReference && <small>{chinese ? '系列参考图，请确认型号外观' : 'Series reference image; confirm model appearance'}</small>}
          </div>
          <span className="products-catalog__card-label">{product.brand || section.name}</span>
          <h4 className="products-catalog__card-model">{product.model}</h4>
          <p className="products-catalog__card-description">{product.description}</p>
          <ul className="products-catalog__specs list-unstyled">{product.specs.slice(0, 4).map((spec) => <li key={spec}><span className="fa fa-check-circle" aria-hidden="true" />{spec}</li>)}</ul>
          <span className="products-catalog__detail-link">{viewLabel}<span className="fa fa-angle-right" aria-hidden="true" /></span>
        </Link>
      </div>)}</div>
    </section>)}
    <nav className={styles.pagination} aria-label={chinese ? '产品分页' : 'Product pagination'}>
      <button type="button" disabled={currentPage === 1} onClick={() => { setPage(currentPage - 1); document.getElementById('catalog-results')?.scrollIntoView() }}>{chinese ? '上一页' : 'Previous'}</button>
      <span>{chinese ? `第 ${currentPage} / ${totalPages} 页` : `Page ${currentPage} of ${totalPages}`}</span>
      <button type="button" disabled={currentPage === totalPages} onClick={() => { setPage(currentPage + 1); document.getElementById('catalog-results')?.scrollIntoView() }}>{chinese ? '下一页' : 'Next'}</button>
    </nav>
  </div>
}
