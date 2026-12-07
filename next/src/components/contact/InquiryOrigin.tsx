'use client'

import { useEffect } from 'react'

export default function InquiryOrigin() {
  useEffect(() => {
    const remember = (event: MouseEvent) => {
      const anchor = (event.target as Element)?.closest?.('a[href]')
      if (!anchor) return
      const target = new URL(anchor.getAttribute('href') || '', window.location.href)
      if (target.origin !== window.location.origin || !/^\/(en|zh)\/contact$/.test(target.pathname) || /\/contact$/.test(window.location.pathname)) return
      const sourcePath = window.location.pathname + window.location.hash
      try { window.sessionStorage.setItem('cooyue:inquiry-origin', JSON.stringify({ sourcePath, savedAt: Date.now() })) } catch {}
    }
    document.addEventListener('click', remember, true)
    return () => document.removeEventListener('click', remember, true)
  }, [])
  return null
}
