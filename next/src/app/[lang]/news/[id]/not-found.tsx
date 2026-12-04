'use client'

import Link from 'next/link'
import { PageHeader } from '@/components/layout'
import { useLocale } from '@/hooks/useDictionary'

export default function GuideNotFound() {
  const locale = useLocale() === 'zh' ? 'zh' : 'en'
  const chinese = locale === 'zh'
  const title = chinese ? '未找到这篇采购指南' : 'Purchasing guide not found'
  const guides = chinese ? '返回采购指南' : 'Back to purchasing guides'
  const home = chinese ? '回到首页' : 'Back to home'

  return (
    <main>
      <PageHeader title={title} breadcrumbs={[{ label: home, href: '/' }, { label: guides, href: '/news' }, { label: '404' }]} />
      <section className="company-content guide-not-found">
        <div className="container">
          <p>{chinese ? '这篇文章可能已移除，或书签地址不正确。你可以浏览其他采购指南，或回到首页继续了解产品。' : 'This article may have been removed, or the bookmark may be incorrect. Browse our other purchasing guides or return home to explore products.'}</p>
          <div className="guide-not-found__actions">
            <Link href={`/${locale}/news`} className="thm-btn">{guides}</Link>
            <Link href={`/${locale}`} className="thm-btn">{home}</Link>
          </div>
        </div>
      </section>
    </main>
  )
}
