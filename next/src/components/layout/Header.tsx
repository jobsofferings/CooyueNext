'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { Suspense, useEffect } from 'react'
import LanguageSwitcher from '@/components/LanguageSwitcher'
import BrandLogo from './BrandLogo'
import { siteConfig } from '@/config/site.config'
import { useDictionary } from '@/hooks/useDictionary'
import { useNavigation } from './NavigationProvider'
import styles from './header.module.css'

export default function Header() {
  const params = useParams()
  const lang = params.lang as string
  const dict = useDictionary()
  const { navItems, mobileOpen, setMobileOpen } = useNavigation()

  const getLocalizedHref = (href: string) => `/${lang}${href}`

  useEffect(() => {
    const handleScroll = () => {
      document.querySelector('.stricky-header')?.classList.toggle('stricky-fixed', window.scrollY > 100)
    }
    handleScroll()
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  const menuContent = (
        <div className={`main-menu__wrapper ${styles.navigation}`}>
          <div className="main-menu__wrapper-inner">
            <div className="main-menu__logo">
              <Link href={getLocalizedHref('/')} aria-label={lang === 'zh' ? 'Cooyue 首页' : 'Cooyue home'}>
                <BrandLogo />
              </Link>
            </div>
            <div className="main-menu__call">
              <div className="main-menu__call-icon" aria-hidden="true">
                <span className="icon-telephone-1"></span>
              </div>
              <div className="main-menu__call-content">
                <p className="main-menu__call-sub-title">{dict('Call Anytime')}</p>
                <h5 className="main-menu__call-number">
                  <a href={`tel:${siteConfig.contact.phone}`}>{siteConfig.contact.phoneDisplay}</a>
                </h5>
              </div>
            </div>
            <div className="main-menu__wrapper-inner-content">
              <div className="main-menu__top">
                <div className="main-menu__top-inner">
                  <div className="main-menu__top-left">
                    <ul className="list-unstyled main-menu__contact-list">
                      <li>
                        <div className="icon">
                          <i className="fas fa-envelope"></i>
                        </div>
                        <div className="text">
                          <p>
                            <a href={`mailto:${siteConfig.contact.email}`}>{siteConfig.contact.email}</a>
                          </p>
                        </div>
                      </li>
                      <li>
                        <div className="icon">
                          <i className="fas fa-map-marker"></i>
                        </div>
                        <div className="text">
                          <p>{siteConfig.contact.address.en}</p>
                        </div>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
              <div className="main-menu__bottom">
                <div className="main-menu__bottom-inner">
                  <div className="main-menu__main-menu-box">
                    <button type="button" className="mobile-nav__toggler" aria-label={lang === 'zh' ? '打开菜单' : 'Open menu'} aria-expanded={mobileOpen} aria-controls="mobile-navigation" onClick={() => setMobileOpen(true)}>
                      <i className="fa fa-bars"></i>
                    </button>
                    <ul className="main-menu__list">
                      {navItems.map((item) => (
                        <li key={item.label} className={item.children ? 'dropdown' : ''}>
                          <Link href={getLocalizedHref(item.href)}>{item.label}</Link>
                          {item.children && (
                            <ul className="sub-menu">
                              {item.children.map((child) => (
                                <li key={child.label}>
                                  <Link href={getLocalizedHref(child.href)}>{child.label}</Link>
                                </li>
                              ))}
                            </ul>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="main-menu__right">
                    <div className="main-menu__lang-box">
                      <Suspense><LanguageSwitcher /></Suspense>
                    </div>
                    <div className="main-menu__search-box">
                      <Link
                        href={getLocalizedHref('/search')}
                        className="main-menu__search icon-magnifying-glass"
                        aria-label={dict('search here')}
                      />
                    </div>
                    <div className="main-menu__btn-box">
                      <Link href={getLocalizedHref('/contact')} className="thm-btn main-menu__btn">
                        {dict('Free Consultation')}
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
  )

  return (
    <>
      <header className="main-header">
        <nav className="main-menu">{menuContent}</nav>
      </header>
      <div className="stricky-header stricked-menu main-menu">
        <div className="sticky-header__react-content">{menuContent}</div>
      </div>
    </>
  )
}
