'use client'

import Link from 'next/link'
import { useParams, usePathname } from 'next/navigation'
import BrandLogo from './BrandLogo'
import styles from './not-found.module.css'

export default function NotFoundPage({ product = false }: { product?: boolean }) {
  const params = useParams()
  const pathname = usePathname()
  const locale = (params.lang || pathname.split('/')[1]) === 'zh' ? 'zh' : 'en'
  const chinese = locale === 'zh'
  const title = product
    ? chinese ? '未找到这款产品' : 'Product not found'
    : chinese ? '未找到这个页面' : 'Page not found'

  return (
    <main className={styles.page} data-not-found lang={locale}>
      <div className={styles.content}>
        <Link href={`/${locale}`} aria-label={chinese ? 'Cooyue 首页' : 'Cooyue home'}><BrandLogo /></Link>
        <p className={styles.code}>404</p>
        <h1>{title}</h1>
        <p>{chinese ? '这个地址可能已失效，或内容已经移除。你可以继续浏览产品目录、联系工作人员确认型号，或返回首页。' : 'This address may be outdated or the content may have been removed. Browse the product catalog, contact us to confirm a model, or return home.'}</p>
        <nav className={styles.actions} aria-label={chinese ? '继续浏览' : 'Continue browsing'}>
          <Link href={`/${locale}/products`} className="thm-btn">{chinese ? '返回产品目录' : 'Back to products'}</Link>
          <Link href={`/${locale}/contact`} className="thm-btn">{chinese ? '联系工作人员' : 'Contact us'}</Link>
          <Link href={`/${locale}`} className="thm-btn">{chinese ? '回到首页' : 'Back to home'}</Link>
        </nav>
      </div>
    </main>
  )
}
