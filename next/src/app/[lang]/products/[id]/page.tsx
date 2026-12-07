import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Metadata } from 'next'
import { PageHeader } from '@/components/layout'
import { SectionTitle } from '@/components/ui'
import { siteConfig } from '@/config/site.config'
import { getDictionary } from '@/get-dictionary'
import { i18n, Locale } from '@/i18n-config'
import {
  getProductBySlug,
  getProducts,
  getProductCategories,
  getRelatedProducts,
  toProductDetail,
} from '@/lib/products-api'
import { getSeoByPath, extractSeoMeta } from '@/lib/seo-api'
import Pv400Experience from '@/components/products/pv400/Pv400Experience'
import ImagingKitExperience from '@/components/products/imaging-kit/ImagingKitExperience'
import { imagingKitSlug } from '@/components/products/imaging-kit/imaging-kit-data'
import { getCompanyContent } from '@/content/company'

export const revalidate = 300
export const dynamic = 'force-static'
export const dynamicParams = true

export async function generateStaticParams() {
  const locales = await Promise.all(i18n.locales.map(async (lang) => {
    const [products, categories] = await Promise.all([getProducts(lang), getProductCategories(lang)])
    const infraredCategories = new Set(categories.filter((category) => category.slug === 'infrared-products' || category.parent_slug === 'infrared-products').map((category) => category.slug))
    const primaryProducts = products.filter((product) => product.category_slug && infraredCategories.has(product.category_slug))
    const featured = products.filter((product) => product.slug === imagingKitSlug || product.slug.includes('pv400'))
    return Array.from(new Set([...featured, ...primaryProducts.slice(0, 8)].map((product) => product.slug))).map((id) => ({ lang, id }))
  }))
  return locales.flat()
}

const detailCopy: Record<
  Locale,
  {
    backLabel: string
    overviewTagline: string
    featuresTitle: string
    applicationsTitle: string
    specsTitle: string
    relatedTitle: string
    inquiryTitle: string
    inquiryText: string
    inquiryButton: string
    relatedButton: string
    imagePendingLabel: string
  }
> = {
  zh: {
    backLabel: '返回产品中心',
    overviewTagline: '产品详情',
    featuresTitle: '核心亮点',
    applicationsTitle: '典型应用',
    specsTitle: '关键规格',
    relatedTitle: '相关产品',
    inquiryTitle: '需要项目级方案支持？',
    inquiryText: '如果你已经确定了使用场景、探测距离或结构限制，我们可以基于当前产品进一步匹配方案。',
    inquiryButton: '联系销售团队',
    relatedButton: '查看详情',
    imagePendingLabel: '暂无产品图',
  },
  en: {
    backLabel: 'Back to Products',
    overviewTagline: 'Product Detail',
    featuresTitle: 'Key Highlights',
    applicationsTitle: 'Typical Applications',
    specsTitle: 'Key Specs',
    relatedTitle: 'Related Products',
    inquiryTitle: 'Need project-fit solution support?',
    inquiryText:
      'If you already know the deployment scenario, target range, or integration limits, we can match this product to a more complete solution path.',
    inquiryButton: 'Talk to Sales',
    relatedButton: 'View Detail',
    imagePendingLabel: 'Image pending',
  },
}

interface ProductDetailPageProps {
  params: { lang: Locale; id: string }
}

export async function generateMetadata({ params }: ProductDetailPageProps): Promise<Metadata> {
  const record = await getProductBySlug(params.lang, decodeURIComponent(params.id))
  if (!record) {
    return {}
  }

  const product = toProductDetail(record)
  const companyCopy = getCompanyContent(params.lang)
  const seoData = await getSeoByPath(`/products/${params.id}`, params.lang)
  const seoMeta = extractSeoMeta(seoData, {
    title: siteConfig.seo.titleTemplate(`${product.model} infrared equipment`),
    description: `${product.description} ${companyCopy.contactText}`,
  })

  return {
    title: seoMeta.title,
    description: seoMeta.description,
    keywords: seoMeta.keywords,
    robots: seoMeta.noIndex ? { index: false, follow: false } : undefined,
    openGraph: {
      title: seoMeta.title,
      description: seoMeta.description,
      url: seoMeta.canonical || `/${params.lang}/products/${params.id}`,
      images: seoMeta.ogImage ? [seoMeta.ogImage] : product.hasImage ? [product.image] : undefined,
    },
    alternates: {
      canonical: seoMeta.canonical || `/${params.lang}/products/${params.id}`,
      languages: Object.fromEntries(
        i18n.locales.map((locale) => [locale, `/${locale}/products/${params.id}`])
      ),
    },
  }
}

export default async function ProductDetailPage({ params }: ProductDetailPageProps) {
  const copy = detailCopy[params.lang]
  const slug = decodeURIComponent(params.id)
  const [dict, record] = await Promise.all([getDictionary(params.lang), getProductBySlug(params.lang, slug)])

  if (!record) {
    notFound()
  }

  const product = toProductDetail(record)
  const companyCopy = getCompanyContent(params.lang)
  const relatedRecords = await getRelatedProducts(params.lang, slug)
  const relatedProducts = relatedRecords.map(toProductDetail)
  const inquiryHref = `/${params.lang}/contact?product=${encodeURIComponent(product.id)}`

  return (
    <>
      <PageHeader
        title={product.model}
        breadcrumbs={[
          { label: dict('Home'), href: '/' },
          { label: dict('Products'), href: '/products' },
          { label: product.model },
        ]}
      />

      <section className="product-detail-top">
        <div className="container">
          <div className="row">
            <div className="col-xl-6 col-lg-6">
              <div className={`product-detail-top__image${product.hasImage ? '' : ' product-detail-top__image--empty'}`}>
                {product.hasImage ? (
                  <img src={product.image} alt={product.model} />
                ) : (
                  <div className="product-detail-top__placeholder" role="img" aria-label={copy.imagePendingLabel}>
                    <span className="product-detail-top__placeholder-icon">
                      <i className="fa fa-image" aria-hidden="true"></i>
                    </span>
                    <span className="product-detail-top__placeholder-label">{copy.imagePendingLabel}</span>
                    <strong className="product-detail-top__placeholder-model">{product.model}</strong>
                  </div>
                )}
              </div>
            </div>
            <div className="col-xl-6 col-lg-6">
              <div className="product-detail-top__content">
                <Link
                  href={`/${params.lang}/products#${product.familyId}`}
                  className="product-detail-top__back"
                >
                  <span className="fa fa-angle-left"></span>
                  {copy.backLabel}
                </Link>
                <span className="product-detail-top__family">{product.familyName}</span>
                <h2 className="product-detail-top__title">{product.model}</h2>
                <p className="product-detail-top__subtitle">{product.subtitle}</p>
                {product.description !== product.subtitle && <p className="product-detail-top__description">{product.description}</p>}
                <p className="product-detail-top__source-note">{companyCopy.productNote}</p>
                <p><Link href={`/${params.lang}/purchasing`}>{params.lang === 'zh' ? '跨境采购条件与询盘清单' : 'International purchasing terms & RFQ checklist'}</Link></p>
                {product.sourceUrl && (
                  <p className="product-detail-top__source-note">
                    <a className="product-detail-top__source-link" href={product.sourceUrl} target="_blank" rel="noopener noreferrer">
                      {product.sourceIsCatalog ? (params.lang === 'zh' ? '厂家产品目录（非型号资料）' : 'Manufacturer catalog (not model documentation)') : (params.lang === 'zh' ? '厂家型号资料' : 'Manufacturer model documentation')}
                      {product.sourceName ? ` · ${product.sourceName}` : ''}
                      <span className="fa fa-external-link-alt" aria-hidden="true"></span>
                    </a>
                  </p>
                )}
                {product.documents.length > 0 && <ul className="product-detail-top__documents">
                  {product.documents.map((document) => <li key={document.url}><a href={document.url} target="_blank" rel="noopener noreferrer">{document.label}</a></li>)}
                </ul>}
                {product.documents.length > 0 && product.sourceUrl?.includes('hikmicrotech.com/') && <p className="product-detail-top__source-note">
                  {params.lang === 'zh' ? '厂家限制 PDF 直链时，可从该型号的下载区打开资料：' : 'If the manufacturer blocks a direct PDF link, open the documents from this model’s downloads section: '}
                  <a href={`${product.sourceUrl}#Downloads`} target="_blank" rel="noopener noreferrer">{params.lang === 'zh' ? '型号下载区' : 'Model downloads'}</a>
                </p>}
                <ul className="products-overview__badges list-unstyled">
                  {product.specs.map((spec) => (
                    <li key={spec}>{spec}</li>
                  ))}
                </ul>
                <div className="product-detail-top__actions">
                  <Link href={inquiryHref} className="thm-btn">
                    {copy.inquiryButton}
                  </Link>
                  <a href={`mailto:${siteConfig.contact.email}?subject=${encodeURIComponent(`RFQ: ${product.model}`)}&body=${encodeURIComponent(`${product.model}\n${siteConfig.siteUrl}/${params.lang}/products/${product.id}\n\n`)}`} className="product-detail-top__phone">
                    {siteConfig.contact.email}
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {slug === 'guide-sensmart-pv400' && (
        <Pv400Experience locale={params.lang} image={product.image} />
      )}

      {slug === imagingKitSlug && <ImagingKitExperience locale={params.lang} />}

      <section className="product-detail-overview">
        <div className="container">
          <div className="row">
            <div className="col-xl-7 col-lg-7">
              <SectionTitle
                tagline={copy.overviewTagline}
                title={`${product.model} ${product.subtitle}`}
                highlight={product.model}
              />
              {product.intro !== product.description && <p className="product-detail-overview__intro">{product.intro}</p>}
            </div>
            <div className="col-xl-5 col-lg-5">
              <div className="product-detail-overview__metrics">
                {product.metrics.map((metric) => (
                  <div key={`${metric.label}-${metric.value}`} className="product-detail-overview__metric">
                    <span className="product-detail-overview__metric-value">{metric.value}</span>
                    <p>{metric.label}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="product-detail-panels">
        <div className="container">
          <div className="row">
            <div className="col-xl-6 col-lg-6">
              <div className="product-detail-panel">
                <h3 className="product-detail-panel__title">{copy.featuresTitle}</h3>
                <ul className="product-detail-panel__list list-unstyled">
                  {product.highlights.map((item) => (
                    <li key={item}>
                      <span className="fa fa-check-circle"></span>
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <div className="col-xl-6 col-lg-6">
              <div className="product-detail-panel">
                <h3 className="product-detail-panel__title">{copy.applicationsTitle}</h3>
                {!product.applications.length && <p>{params.lang === 'zh' ? '请提供目标、工况和安装要求，以便确认具体应用适用性。' : 'Share your target, operating conditions and installation requirements to confirm application suitability.'}</p>}
                <ul className="product-detail-panel__list list-unstyled">
                  {product.applications.map((item) => (
                    <li key={item}>
                      <span className="fa fa-location-arrow"></span>
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="product-detail-specs">
        <div className="container">
          <SectionTitle
            tagline={copy.overviewTagline}
            title={copy.specsTitle}
            highlight={copy.specsTitle}
            align="center"
          />
          <div className="row">
            {product.specs.map((spec) => (
              <div key={spec} className="col-xl-4 col-lg-4 col-md-6">
                <div className="product-detail-specs__item">
                  <span className="product-detail-specs__icon" aria-hidden="true">
                    <i className="fa fa-cog"></i>
                  </span>
                  <p>{spec}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {relatedProducts.length > 0 ? (
        <section className="products-catalog product-detail-related">
          <div className="container">
            <SectionTitle
              tagline={copy.overviewTagline}
              title={copy.relatedTitle}
              highlight={copy.relatedTitle}
              align="center"
            />
            <div className="row">
              {relatedProducts.map((item) => (
                <div key={item.id} className="col-xl-4 col-lg-4 col-md-6">
                  <Link
                    href={`/${params.lang}/products/${item.id}`}
                    className="products-catalog__card"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <span className="products-catalog__card-label">{item.familyName}</span>
                    <h4 className="products-catalog__card-model">{item.model}</h4>
                    <p className="products-catalog__card-subtitle">{item.subtitle}</p>
                    <p className="products-catalog__card-description">{item.description}</p>
                    <span className="products-catalog__detail-link">
                      {copy.relatedButton}
                      <span className="fa fa-angle-right"></span>
                    </span>
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <section className="products-cta">
        <div className="container">
          <div className="products-cta__inner">
            <div className="products-cta__shape float-bob-x"></div>
            <div className="products-cta__content">
              <span className="products-cta__tagline">{copy.overviewTagline}</span>
              <h2 className="products-cta__title">{copy.inquiryTitle}</h2>
              <p className="products-cta__text">{copy.inquiryText}</p>
            </div>
            <div className="products-cta__actions">
              <Link href={inquiryHref} className="thm-btn">
                {copy.inquiryButton}
              </Link>
              <a href={`tel:${siteConfig.contact.phone}`} className="products-cta__phone">
                {siteConfig.contact.phoneDisplay}
              </a>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
