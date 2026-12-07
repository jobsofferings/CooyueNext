import Link from 'next/link'
import type { Metadata } from 'next'
import { PageHeader } from '@/components/layout'
import { getPurchasingContent } from '@/content/purchasing'
import { i18n, type Locale } from '@/i18n-config'

export function generateMetadata({ params: { lang } }: { params: { lang: Locale } }): Metadata {
  const copy = getPurchasingContent(lang)
  return { title: `${copy.title} - Cooyue Tech`, description: copy.intro,
    alternates: { canonical: `/${lang}/purchasing`, languages: Object.fromEntries(i18n.locales.map((locale) => [locale, `/${locale}/purchasing`])) } }
}

export default function PurchasingPage({ params: { lang } }: { params: { lang: Locale } }) {
  const copy = getPurchasingContent(lang)
  return <main>
    <PageHeader title={copy.title} breadcrumbs={[{ label: lang === 'zh' ? '首页' : 'Home', href: '/' }, { label: copy.title }]} />
    <section className="faq-page"><div className="container">
      <p>{copy.intro}</p><p className="purchasing-notice">{copy.notice}</p>
      <div className="row">{copy.sections.map((section) => <div className="col-lg-6 purchasing-section" key={section.title}><h2>{section.title}</h2><p>{section.text}</p></div>)}</div>
      <h2>{copy.checklistTitle}</h2><p style={{ whiteSpace: 'pre-line' }}>{copy.checklist}</p>
      <Link className="thm-btn" href={`/${lang}/contact?from=${encodeURIComponent(`/${lang}/purchasing`)}&message=${encodeURIComponent(copy.checklist)}`}>{copy.button}</Link>
    </div></section>
  </main>
}
