import { Metadata } from 'next'
import { ContactForm } from '@/components/contact/ContactForm'
import { PageHeader } from '@/components/layout'
import { SectionTitle } from '@/components/ui'
import { siteConfig } from '@/config/site.config'
import { getDictionary } from '@/get-dictionary'
import { i18n, Locale } from '@/i18n-config'
import { getSeoByPath, extractSeoMeta } from '@/lib/seo-api'
import { getCompanyContent } from '@/content/company'
import { getProductBySlug, toProductDetail } from '@/lib/products-api'
import Link from 'next/link'

type ContactPageSearchParams = {
  name?: string | string[]
  email?: string | string[]
  message?: string | string[]
  product?: string | string[]
  category?: string | string[]
  from?: string | string[]
}

function firstSearchValue(value?: string | string[]) {
  if (Array.isArray(value)) {
    return value[0] || ''
  }

  return value || ''
}

export async function generateMetadata({
  params: { lang },
}: {
  params: { lang: Locale }
}): Promise<Metadata> {
  const dict = await getDictionary(lang)
  const copy = getCompanyContent(lang)

  // 尝试从数据库获取 SEO 数据
  const seoData = await getSeoByPath('/contact', lang)
  const seoMeta = extractSeoMeta(seoData, {
    title: siteConfig.seo.titleTemplate(dict('Contact')),
    description: copy.contactText,
  })

  return {
    title: seoMeta.title,
    description: seoMeta.description,
    keywords: seoMeta.keywords,
    robots: seoMeta.noIndex ? { index: false, follow: false } : undefined,
    openGraph: {
      title: seoMeta.title,
      description: seoMeta.description,
      url: seoMeta.canonical || `/${lang}/contact`,
      images: seoMeta.ogImage ? [seoMeta.ogImage] : undefined,
    },
    alternates: {
      canonical: seoMeta.canonical || `/${lang}/contact`,
      languages: Object.fromEntries(
        i18n.locales.map((locale) => [locale, `/${locale}/contact`])
      ),
    },
  }
}

export default async function ContactPage({
  params: { lang },
  searchParams,
}: {
  params: { lang: Locale }
  searchParams?: ContactPageSearchParams
}) {
  const dict = await getDictionary(lang)
  const productSlug = firstSearchValue(searchParams?.product)
  const record = productSlug ? await getProductBySlug(lang, productSlug) : null
  const product = record ? toProductDetail(record) : null
  const pagePath = `/${lang}/contact${product ? `?product=${encodeURIComponent(product.id)}` : ''}`
  const copy = getCompanyContent(lang)
  const initialValues = {
    name: firstSearchValue(searchParams?.name),
    email: firstSearchValue(searchParams?.email),
    message: firstSearchValue(searchParams?.message) || (product ? `${product.model}\n` : ''),
  }
  
  return (
    <main>
      <PageHeader
        title={dict('Contact')}
        breadcrumbs={[{ label: dict('Home'), href: '/' }, { label: dict('Contact') }]}
      />

      <section className="contact-page">
        <div className="container">
          <div className="row">
            <div className="col-xl-5 col-lg-6">
              <ContactForm
                lang={lang}
                pagePath={pagePath}
                labels={{
                  name: dict('Your name'),
                  email: dict('Email address'),
                  message: dict('Write message'),
                  submit: dict('Send a Message'),
                }}
                initialValues={initialValues}
                product={product ? { slug: product.id, model: product.model } : undefined}
                context={{ categorySlug: firstSearchValue(searchParams?.category), sourcePath: firstSearchValue(searchParams?.from) }}
              />
            </div>
            <div className="col-xl-7 col-lg-6">
              <div className="contact-page__right">
                <SectionTitle
                  tagline={copy.email}
                  title={copy.contactTitle}
                />
                <p className="contact-page__intro">{copy.contactText}</p>
                <p><Link href={`/${lang}/purchasing`}>{lang === 'zh' ? '询盘前了解：目的地、付款、样品、运输与税费责任' : 'Before your RFQ: destinations, payment, samples, shipping and tax responsibilities'}</Link></p>
                <ul className="contact-page__points list-unstyled">
                  <li>
                    <div className="icon">
                      <span className="icon-telephone-1"></span>
                    </div>
                    <div className="text">
                      <p>{copy.phone}</p>
                      <h3>
                        <a href={`tel:${siteConfig.contact.phone}`}>{siteConfig.contact.phoneDisplay}</a>
                      </h3>
                    </div>
                  </li>
                  <li>
                    <div className="icon">
                      <span className="icon-email"></span>
                    </div>
                    <div className="text">
                      <p>{copy.email}</p>
                      <h3>
                        <a href={`mailto:${siteConfig.contact.email}`}>{siteConfig.contact.email}</a>
                      </h3>
                    </div>
                  </li>
                  <li>
                    <div className="icon">
                      <span className="icon-pin"></span>
                    </div>
                    <div className="text">
                      <p>{copy.locationLabel}</p>
                      <h3>{copy.location}</h3>
                    </div>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  )
}
