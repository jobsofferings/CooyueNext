const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { resolve } = require('node:path')
const { runInNewContext } = require('node:vm')
const typescript = require('typescript')
const { NextRequest, NextResponse } = require('next/server')
const { getMiddlewareMatchers } = require('next/dist/build/analysis/get-page-static-info')

const i18n = { defaultLocale: 'en', locales: ['zh', 'en'] }

function loadModule(filename, mocks = {}) {
  const module = { exports: {} }
  const source = readFileSync(resolve(__dirname, '../src', filename), 'utf8')
  const compiled = typescript.transpileModule(source, { compilerOptions: { module: typescript.ModuleKind.CommonJS, target: typescript.ScriptTarget.ES2022 } }).outputText
  const dependencies = { 'next/server': { NextResponse }, './i18n-config': { i18n }, '@/i18n-config': { i18n }, ...mocks }
  runInNewContext(compiled, {
    module, exports: module.exports, URL, Date,
    require: (name) => {
      if (!(name in dependencies)) throw new Error(`Unexpected import: ${name}`)
      return dependencies[name]
    },
  })
  return module.exports
}

function redirect(path, language) {
  const request = new NextRequest(`https://www.cooyue.tech${path}`, { headers: language ? { 'accept-language': language } : {} })
  return loadModule('middleware.ts').middleware(request)
}

test('locale redirects retain product, search, encoded and repeated query parameters', () => {
  for (const path of ['/contact?product=hikmicro-minie', '/search?keywords=PV400', '/search?query=%E7%94%B2%E7%83%B7&tag=one&tag=two&message=hello%20world']) {
    const response = redirect(path, 'zh-CN,zh;q=0.9')
    const original = new URL(path, 'https://www.cooyue.tech')
    const destination = new URL(response.headers.get('location'))
    assert.equal(response.status, 307)
    assert.equal(destination.pathname, `/zh${original.pathname}`)
    assert.equal(destination.search, original.search)
  }
})

test('language negotiation supports regional tags and quality preferences', () => {
  const cases = [
    ['zh-CN', 'zh'], ['zh-TW', 'zh'], ['ZH-hans-CN', 'zh'], ['en-US', 'en'],
    ['zh-CN;q=0.4,en-US;q=0.9', 'en'], ['en-US;q=0.4,zh-CN;q=0.9', 'zh'],
    ['zh;q=0,en;q=0.8', 'en'], ['de-DE,zh-HK;q=0.7,en;q=0.5', 'zh'],
    ['zh;q=invalid,en;q=0.5', 'en'], ['fr-FR', 'en'], ['', 'en'],
  ]
  for (const [language, locale] of cases) assert.equal(new URL(redirect('/', language).headers.get('location')).pathname, `/${locale}`, language)
})

test('localized paths are not redirected', () => {
  for (const path of ['/zh', '/en', '/zh/contact?product=hikmicro-minie', '/en/search?keywords=PV400']) assert.equal(redirect(path, 'zh-CN'), undefined)
})

test('SEO files, API and static resources bypass locale middleware', () => {
  const { config } = loadModule('middleware.ts')
  const matchers = getMiddlewareMatchers(config.matcher, {})
  const matches = (path) => matchers.some((matcher) => new RegExp(matcher.regexp).test(path))
  for (const path of ['/robots.txt', '/sitemap.xml', '/favicon.ico', '/assets/images/resources/logo-1.png', '/_next/static/chunk.js', '/_next/image', '/api/contact']) assert.equal(matches(path), false, path)
  for (const path of ['/', '/contact', '/search', '/zh/products']) assert.equal(matches(path), true, path)
})

const records = {
  zh: [{ slug: 'shared-model', locale: 'zh', updated_at: '2026-11-30T09:00:00Z' }],
  en: [{ slug: 'shared-model', locale: 'en', updated_at: '2026-12-01T09:00:00Z' }, { slug: 'english-only', locale: 'en', updated_at: 'invalid' }],
}

function metadata(filename, getProducts = async (locale) => records[locale]) {
  return loadModule(`app/${filename}`, {
    '@/config/site.config': { siteConfig: { siteUrl: 'https://www.cooyue.tech/' } },
    '@/lib/products-api': { getProducts },
    '@/content/guides': { productGuides: { zh: [{ id: '1' }], en: [{ id: '1' }, { id: '2' }] } },
  })
}

test('robots advertises the canonical sitemap and excludes API routes', () => {
  const robots = metadata('robots.ts').default()
  assert.equal(robots.sitemap, 'https://www.cooyue.tech/sitemap.xml')
  assert.equal(robots.rules.userAgent, '*')
  assert.equal(robots.rules.allow, '/')
  assert.equal(robots.rules.disallow, '/api/')
})

test('sitemap includes public pages, guides and all localized catalog results', async () => {
  const sitemap = await metadata('sitemap.ts').default()
  const addresses = sitemap.map((entry) => entry.url)
  assert.equal(new Set(addresses).size, addresses.length)
  for (const locale of i18n.locales) {
    for (const path of ['', '/products', '/about', '/contact', '/news', '/faq', '/purchasing', '/news/1', '/products/shared-model']) assert(addresses.includes(`https://www.cooyue.tech/${locale}${path}`), `${locale}${path}`)
    assert(!addresses.includes(`https://www.cooyue.tech/${locale}/careers`))
  }
  assert(addresses.includes('https://www.cooyue.tech/en/news/2'))
  assert(addresses.includes('https://www.cooyue.tech/en/products/english-only'))
  assert(!addresses.includes('https://www.cooyue.tech/zh/products/english-only'))
  assert(addresses.every((address) => !address.includes('?') && !address.includes('/api/') && !address.includes('gas-imaging-assistant')))
})

test('sitemap uses actual language availability and valid modification times', async () => {
  const sitemap = await metadata('sitemap.ts').default()
  const shared = sitemap.find((entry) => entry.url.endsWith('/zh/products/shared-model'))
  assert.equal(shared.lastModified.toISOString(), '2026-11-30T09:00:00.000Z')
  assert.equal(shared.alternates.languages.en, 'https://www.cooyue.tech/en/products/shared-model')
  const single = sitemap.find((entry) => entry.url.endsWith('/products/english-only'))
  assert.equal(single.lastModified, undefined)
  assert.equal(single.alternates.languages.zh, undefined)
  assert.equal(single.alternates.languages.en, single.url)
  assert.equal(sitemap.find((entry) => entry.url.endsWith('/en/news/2')).alternates.languages.zh, undefined)
})

test('catalog failure does not silently publish an incomplete sitemap', async () => {
  const sitemap = metadata('sitemap.ts', async () => { throw new Error('Catalog unavailable') })
  await assert.rejects(sitemap.default(), /Catalog unavailable/)
  assert.equal(sitemap.revalidate, 300)
})
