import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { i18n } from './i18n-config'

function getLocale(request: NextRequest): string {
  const preferences = (request.headers.get('accept-language') || '').split(',').map((entry) => {
    const [language, ...parameters] = entry.toLowerCase().split(';').map((part) => part.trim())
    const qualityParameter = parameters.find((parameter) => parameter.startsWith('q='))
    const quality = qualityParameter === undefined ? 1 : /^q=(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/.test(qualityParameter)
      ? Number(qualityParameter.slice(2)) : 0
    return { language, quality }
  }).filter(({ quality }) => quality > 0).sort((left, right) => right.quality - left.quality)

  for (const { language } of preferences) {
    const locale = i18n.locales.find((candidate) => language === candidate || language.startsWith(`${candidate}-`))
    if (locale) return locale
  }

  return i18n.defaultLocale
}

export function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname
  const pathnameIsMissingLocale = i18n.locales.every(
    (locale) => !pathname.startsWith(`/${locale}/`) && pathname !== `/${locale}`
  )

  if (pathnameIsMissingLocale) {
    const destination = request.nextUrl.clone()
    destination.pathname = `/${getLocale(request)}${pathname}`
    return NextResponse.redirect(destination)
  }
}

export const config = {
  matcher: ['/((?!api(?:/|$)|_next(?:/|$)|assets(?:/|$)|favicon\\.ico$|robots\\.txt$|sitemap\\.xml$).*)'],
}
