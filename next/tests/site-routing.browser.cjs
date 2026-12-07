const assert = require('node:assert/strict')
const { mkdir } = require('node:fs/promises')
const { join } = require('node:path')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')

const origin = process.env.COOYUE_TEST_ORIGIN || 'http://127.0.0.1:3011'
const screenshots = process.env.COOYUE_ROUTING_SCREENSHOTS

async function verifyHttp(context) {
  for (const [language, locale] of [['zh-CN', 'zh'], ['zh-TW', 'zh'], ['en-US;q=0.4,zh-CN;q=0.9', 'zh'], ['zh-CN;q=0.4,en-US;q=0.9', 'en']]) {
    const response = await context.request.get(`${origin}/`, { headers: { 'accept-language': language }, maxRedirects: 0 })
    assert.equal(response.status(), 307)
    assert.equal(new URL(response.headers().location, origin).pathname.replace(/\/$/, ''), `/${locale}`)
  }
  for (const path of ['/contact?product=hikmicro-minie', '/search?keywords=PV400', '/search?query=%E7%94%B2%E7%83%B7&tag=one&tag=two']) {
    const response = await context.request.get(`${origin}${path}`, { headers: { 'accept-language': 'zh-CN' }, maxRedirects: 0 })
    const destination = new URL(response.headers().location, origin)
    const original = new URL(path, origin)
    assert.equal(response.status(), 307)
    assert.equal(destination.pathname, `/zh${original.pathname}`)
    assert.equal(destination.search, original.search)
  }
  const robots = await context.request.get(`${origin}/robots.txt`, { maxRedirects: 0 })
  assert.equal(robots.status(), 200)
  assert.match(robots.headers()['content-type'], /text\/plain/)
  assert.match(await robots.text(), /User-Agent: \*/i)
  assert.match(await robots.text(), /Sitemap: https?:\/\/[^\s]+\/sitemap\.xml/)
  const sitemap = await context.request.get(`${origin}/sitemap.xml`, { maxRedirects: 0 })
  assert.equal(sitemap.status(), 200)
  assert.match(sitemap.headers()['content-type'], /xml/)
  const xml = await sitemap.text()
  assert.match(xml, /<urlset/)
  for (const locale of ['zh', 'en']) {
    assert(xml.includes(`/${locale}/products/hikmicro-minie</loc>`))
    assert(xml.includes(`/${locale}/news/1</loc>`))
  }
  assert.match(xml, /hreflang="zh"/)
  assert.match(xml, /hreflang="en"/)
  console.log('PASS HTTP: regional/weighted languages, query preservation, robots and localized public sitemap')
}

async function verifyBrand(page, locale, width) {
  await page.goto(`${origin}/${locale}/contact`, { waitUntil: 'networkidle' })
  for (const selector of ['.main-header .main-menu__logo', '.stricky-header .main-menu__logo', '.footer-widget__logo', '.mobile-nav__content .logo-box']) {
    assert.equal((await page.locator(selector).textContent()).trim(), 'Cooyue')
    assert.match(await page.locator(`${selector} a`).getAttribute('aria-label'), /^Cooyue /)
    assert.equal(await page.locator(`${selector} img`).count(), 0)
  }
  if (width < 1200) {
    await page.locator('.main-header .mobile-nav__toggler').click()
    await page.locator('.mobile-nav__content .logo-box').waitFor({ state: 'visible' })
    assert(await page.locator('.mobile-nav__content .logo-box').isVisible())
    if (screenshots) await page.screenshot({ path: join(screenshots, `${locale}-${width}-mobile-brand.png`) })
    await page.locator('.mobile-nav__close').click()
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  if (screenshots) await page.screenshot({ path: join(screenshots, `${locale}-${width}-brand.png`), fullPage: true })
}

async function verifyNotFound(page, locale, width) {
  for (const path of ['/products/missing-routing-regression-model', '/missing-routing-regression/page']) {
    const response = await page.goto(`${origin}/${locale}${path}`, { waitUntil: 'networkidle' })
    assert.equal(response.status(), 404, path)
    const content = page.locator('[data-not-found]')
    const product = path.startsWith('/products/')
    assert.equal(await content.locator('h1').innerText(), locale === 'zh'
      ? product ? '未找到这款产品' : '未找到这个页面'
      : product ? 'Product not found' : 'Page not found')
    for (const destination of ['/products', '/contact', '']) assert(await content.locator(`nav a[href="/${locale}${destination}"]`).isVisible())
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    if (screenshots) await page.screenshot({ path: join(screenshots, `${locale}-${width}-${product ? 'product' : 'page'}-404.png`), fullPage: true })
    await content.locator(`nav a[href="/${locale}/products"]`).click()
    await page.waitForURL(`**/${locale}/products`)
    assert.equal(await page.locator('[data-not-found]').count(), 0)
  }
}

async function main() {
  if (screenshots) await mkdir(screenshots, { recursive: true })
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined, headless: true, args: ['--no-sandbox'] })
  try {
    const context = await browser.newContext()
    await verifyHttp(context)
    await context.close()
    for (const locale of ['zh', 'en']) {
      for (const width of [1440, 390]) {
        const context = await browser.newContext({ viewport: { width, height: 1000 }, reducedMotion: 'reduce' })
        const page = await context.newPage()
        page.setDefaultTimeout(30000)
        page.setDefaultNavigationTimeout(90000)
        const errors = []
        page.on('pageerror', (error) => errors.push(error.message))
        await verifyBrand(page, locale, width)
        await verifyNotFound(page, locale, width)
        assert.deepEqual(errors, [])
        console.log(`PASS ${locale} ${width}px: Cooyue branding and localized, navigable product/general 404s`)
        await context.close()
      }
    }
  } finally {
    await browser.close()
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1 })
