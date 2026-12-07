const assert = require('node:assert/strict')
const { mkdir } = require('node:fs/promises')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')

const origin = process.env.COOYUE_TEST_ORIGIN || 'http://127.0.0.1:3011'
const screenshotDirectory = process.env.COOYUE_BUYER_SCREENSHOTS
const launch = { headless: true, executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH, args: ['--no-sandbox'] }

async function safeContext(browser, options = {}) {
  const context = await browser.newContext({ ...options })
  await context.route('**/api/contact', (route) => route.fulfill({ status: 503, contentType: 'application/json', body: '{"ok":false,"error":"Test intercept"}' }))
  await context.route('**/api/knowledge/inquiries/**', (route) => route.abort())
  return context
}

async function hero(browser, javaScriptEnabled) {
  const context = await safeContext(browser, { javaScriptEnabled, viewport: { width: 390, height: 844 } })
  await context.route('**/assets/vendors/owl-carousel/owl.carousel.min.js', (route) => route.abort())
  const page = await context.newPage()
  await page.goto(`${origin}/en`, { waitUntil: 'load' })
  const measurement = await page.locator('.main-slider').evaluate((element) => {
    const title = element.querySelector('h1')
    const style = getComputedStyle(title)
    return { height: element.getBoundingClientRect().height, opacity: style.opacity, visibility: style.visibility, scriptDependent: !!element.querySelector('.owl-carousel') }
  })
  assert(measurement.height > 300)
  assert.equal(measurement.opacity, '1')
  assert.equal(measurement.visibility, 'visible')
  assert.equal(measurement.scriptDependent, false)
  assert.equal(await page.locator('.main-slider a').getAttribute('href'), '/en/products')
  if (screenshotDirectory) await page.screenshot({ path: `${screenshotDirectory}/hero-js-${javaScriptEnabled}.png` })
  console.log(`PASS hero ${javaScriptEnabled ? 'Owl blocked' : 'JavaScript disabled'}: visible height=${measurement.height}`)
  await context.close()
}

async function catalogAndInquiry(browser, locale, width) {
  const chinese = locale === 'zh'
  const context = await safeContext(browser, { viewport: { width, height: 844 }, reducedMotion: 'reduce' })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(`${origin}/${locale}/products`, { waitUntil: 'networkidle' })
  assert.equal(await page.locator('.products-catalog__card').count(), 12)
  assert.equal(await page.locator('a[href*="wireless-headphones"]').count(), 0)
  await page.getByRole('button', { name: chinese ? '下一页' : 'Next', exact: true }).click()
  assert.equal(await page.locator('.products-catalog__card').count(), 12)
  await page.getByRole('button', { name: chinese ? '上一页' : 'Previous', exact: true }).click()
  await page.locator('#catalog-results summary').click()
  await page.getByLabel(chinese ? '品牌' : 'Brand', { exact: true }).selectOption('HIKMICRO')
  await page.getByLabel(chinese ? '产品分类' : 'Category', { exact: true }).selectOption('thermal-phone-modules')
  await page.getByLabel(chinese ? '原生红外分辨率' : 'Native IR resolution', { exact: true }).selectOption('256 × 192')
  await page.getByLabel(chinese ? '接口' : 'Interface', { exact: true }).selectOption('USB-C')
  assert.equal(await page.locator('.products-catalog__card').count(), 2)
  assert.match(await page.locator('.products-catalog__grid').innerText(), /Mini2 V2/)
  assert.match(await page.locator('.products-catalog__grid').innerText(), /Mini2Plus V2/)
  await page.getByRole('button', { name: chinese ? '清除筛选' : 'Clear filters', exact: true }).click()
  await page.locator('#catalog-results summary').click()
  await page.getByRole('searchbox').fill('MiniE')
  assert.equal(await page.locator('.products-catalog__card').count(), 1)
  const cardImage = page.locator('.products-catalog__card img')
  await cardImage.scrollIntoViewIfNeeded()
  await cardImage.evaluate((image) => image.decode())
  assert(await cardImage.evaluate((image) => image.naturalWidth > 0))
  const content = await page.locator('#catalog-results').innerText()
  assert.match(content, chinese ? /精确型号匹配/ : /Exact model matches/)
  assert.doesNotMatch(content, /source-backed|Price intentionally left blank/)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)
  assert.equal(overflow, false)
  if (screenshotDirectory) await page.screenshot({ path: `${screenshotDirectory}/catalog-${locale}-${width}.png`, fullPage: true })
  await page.locator('.products-catalog__card').click()
  await page.waitForURL(`**/${locale}/products/hikmicro-minie`)
  await page.locator('.product-detail-top__documents a').first().waitFor()
  assert.equal(await page.locator('.product-detail-top__documents a').count(), 3)
  assert.match(await page.locator('.product-detail-top__source-link').getAttribute('href'), /miniE-thermal-camera-phone-attachment/)
  assert.doesNotMatch(await page.locator('body').innerText(), /source-backed|Price intentionally left blank/)
  await page.locator('.product-detail-top__actions .thm-btn').click()
  await page.locator('textarea[name="message"]:enabled').waitFor()
  const form = page.locator('.contact-page__form')
  const message = form.locator('textarea')
  await form.locator('input[name="name"]').fill('RFQ regression')
  await form.locator('input[name="email"]').fill('buyer@example.test')
  await message.fill('Please confirm the detector, lens, interface, accessories, warranty and destination requirements. '.repeat(14))
  assert((await message.inputValue()).length > 1248)
  assert.equal(await form.locator('button[type="submit"]').isEnabled(), true)
  await message.fill('x'.repeat(5000))
  assert.equal(await form.locator('button[type="submit"]').isEnabled(), true)
  await message.fill('x'.repeat(5001))
  assert.equal(await form.locator('button[type="submit"]').isEnabled(), false)
  await message.fill('x'.repeat(5000))
  let payload
  await context.route('**/api/contact', (route) => {
    payload = route.request().postDataJSON()
    return route.fulfill({ contentType: 'application/json', body: '{"ok":true}' })
  })
  await form.locator('button[type="submit"]').click()
  await page.waitForFunction(() => document.querySelector('textarea[name="message"]').value === '')
  assert.equal(payload.message.length, 5000)
  assert.equal(payload.context.productSlug, 'hikmicro-minie')
  assert.equal(payload.context.productModel, 'MiniE')
  assert.equal(payload.context.sourcePath, `/${locale}/products/hikmicro-minie`)
  await page.goto(`${origin}/${locale}/products/hikmicro-mini2-v2`, { waitUntil: 'networkidle' })
  await page.locator('.footer-widget__link-list a[href$="/contact"]').click()
  await page.locator('textarea[name="message"]:enabled').waitFor()
  await form.locator('input[name="name"]').fill('Context regression')
  await form.locator('input[name="email"]').fill('buyer@example.test')
  await message.fill('Please quote this model.')
  await form.locator('button[type="submit"]').click()
  await page.waitForFunction(() => document.querySelector('textarea[name="message"]').value === '')
  assert.equal(payload.context.sourcePath, `/${locale}/products/hikmicro-mini2-v2`)
  await page.goto(`${origin}/${locale}/purchasing`, { waitUntil: 'networkidle' })
  assert.equal(await page.locator('.purchasing-section').count(), 6)
  await page.locator('a.thm-btn[href*="message="]').click()
  await page.locator('textarea[name="message"]:enabled').waitFor()
  assert.match(await message.inputValue(), chinese ? /目的地国家/ : /Destination country/)
  assert.deepEqual(errors, [])
  console.log(`PASS ${locale} ${width}px: pagination, combined filters, exact search, real image, documents, 5000-character RFQ, hidden origin and purchasing guide`)
  await context.close()
}

async function searchAndCompare(browser) {
  const context = await safeContext(browser, { viewport: { width: 1440, height: 1000 } })
  const page = await context.newPage()
  page.setDefaultTimeout(120000)
  await page.goto(`${origin}/en/search`, { waitUntil: 'domcontentloaded' })
  const input = page.locator('[data-agent-active="true"] textarea').first()
  const queries = [
    ['HIKMICRO MiniE', ['hikmicro-minie']],
    ['Compare HIKMICRO MiniE and Mini2 V2', ['hikmicro-mini2-v2', 'hikmicro-minie']],
    ['Compare HIKMICRO Mini2 V2 and Mini2Plus V2', ['hikmicro-mini2-v2', 'hikmicro-mini2plus-v2']],
  ]
  for (const [query, expected] of queries) {
    await input.fill(query)
    const response = page.waitForResponse((result) => result.url().includes('/messages') && result.request().method() === 'POST')
    await page.getByRole('button', { name: 'Send message', exact: true }).click()
    assert.equal((await response).status(), 200)
    await page.waitForFunction(() => !document.querySelector('[data-agent-active="true"] textarea')?.disabled)
    const reply = page.locator('[data-agent-active="true"] [data-role="assistant"]').last()
    await reply.locator('[data-agent-product-cards]').waitFor()
    const actual = await reply.locator('[data-product-id]').evaluateAll((cards) => cards.map((card) => card.dataset.productId).sort())
    assert.deepEqual(actual, expected)
    console.log(`PASS real agent: ${query} -> ${actual.join(', ')}`)
  }
  const reply = page.locator('[data-agent-active="true"] [data-role="assistant"]').last()
  for (const checkbox of await reply.locator('[data-agent-product-cards] input[type="checkbox"]').all()) await checkbox.check()
  await reply.getByRole('button', { name: 'Compare selected products', exact: true }).click()
  const table = page.locator('[data-chat-action="compare"] table').last()
  await table.waitFor()
  const comparison = await table.innerText()
  for (const value of ['Field of view', '50° × 37.2°', '25° × 18.8°', 'Focus free', 'Manual focus', 'Minimum focus distance', 'Device compatibility']) assert(comparison.includes(value), value)
  assert.equal(await table.locator('tr').filter({ hasText: /price|cost/i }).count(), 0)
  assert(await table.locator('.comparison-difference').count() >= 5)
  await page.getByLabel('Show differences only').last().check()
  assert.equal(await table.locator('tbody tr:not(.comparison-difference)').count(), 1)
  if (screenshotDirectory) await page.screenshot({ path: `${screenshotDirectory}/comparison.png`, fullPage: true })
  console.log('PASS real comparison: technical differences, no prices, differences-only control')
  await context.close()
}

async function imageFailure(browser) {
  const context = await safeContext(browser, { viewport: { width: 390, height: 844 } })
  await context.route('**/assets/images/products/hikmicro-minie.jpg', (route) => route.abort())
  const page = await context.newPage()
  await page.goto(`${origin}/en/products#thermal-phone-modules`, { waitUntil: 'networkidle' })
  await page.getByRole('searchbox').fill('MiniE')
  await page.locator('.products-catalog__card').scrollIntoViewIfNeeded()
  await page.locator('.products-catalog__card').getByText('Model image to be confirmed', { exact: true }).waitFor()
  assert.equal(await page.locator('.products-catalog__card img').count(), 0)
  console.log('PASS failed image has a stable, honest fallback')
  await context.close()
}

async function main() {
  if (screenshotDirectory) await mkdir(screenshotDirectory, { recursive: true })
  const browser = await chromium.launch(launch)
  try {
    if (process.env.COOYUE_TEST_REAL_AGENT_ONLY === '1') { await searchAndCompare(browser); return }
    await hero(browser, false)
    await hero(browser, true)
    for (const locale of ['en', 'zh']) for (const width of [1440, 390]) await catalogAndInquiry(browser, locale, width)
    await imageFailure(browser)
    const request = await browser.newContext()
    const sitemap = await (await request.request.get(`${origin}/sitemap.xml`)).text()
    assert(!sitemap.includes('wireless-headphones') && !sitemap.includes('/careers'))
    assert(sitemap.includes('/purchasing'))
    assert.equal((await request.request.get(`${origin}/en/products/wireless-headphones`)).status(), 404)
    await request.close()
    console.log('PASS removed product 404 and sitemap governance')
    if (process.env.COOYUE_TEST_REAL_AGENT === '1') await searchAndCompare(browser)
  } finally { await browser.close() }
}

main().catch((error) => { console.error(error); process.exitCode = 1 })
