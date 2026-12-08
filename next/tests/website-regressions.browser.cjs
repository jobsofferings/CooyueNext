const assert = require('node:assert/strict')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')

const origin = process.env.COOYUE_TEST_ORIGIN || 'http://127.0.0.1:3011'

async function visit(page, path) {
  const response = await page.goto(`${origin}${path}`, { waitUntil: 'networkidle' })
  if (path.includes('/contact')) await contactReady(page)
  return response
}

async function contactReady(page) {
  await page.locator('textarea[name="message"]:enabled').waitFor()
  assert.equal(await page.locator('.contact-page__draft-note').count(), 0, 'Removed contact notices must not render')
  assert.doesNotMatch(await page.locator('.contact-page__form').innerText(), /草稿保存在当前浏览器标签页中|邮件会附带当前产品或来源页面|Your draft stays in this browser tab|The email includes the product or referring page/)
}

async function switchLanguage(page, locale) {
  await page.evaluate(() => window.scrollTo(0, 0))
  const switcher = page.locator('.main-header .language-switcher')
  await switcher.locator('summary').click()
  await switcher.locator(`a[href^="/${locale}"]`).click()
  await page.waitForURL(`**/${locale}/contact**`)
  await page.waitForLoadState('networkidle')
  await contactReady(page)
}

async function verifyContact(page, locale) {
  await visit(page, `/${locale}/contact`)
  const name = page.locator('input[name="name"]')
  const email = page.locator('input[name="email"]')
  const message = page.locator('textarea[name="message"]')
  const submit = page.locator('.contact-page__form button[type="submit"]')
  const draft = 'MiniE，两件，请确认交期。'
  await name.fill('测试客户')
  await email.fill('website-regression@example.com')
  await message.fill(draft)
  const otherLocale = locale === 'zh' ? 'en' : 'zh'
  for (let attempt = 0; attempt < 2; attempt += 1) {
    await switchLanguage(page, otherLocale)
    assert.equal(await message.inputValue(), draft)
    assert.equal(await name.inputValue(), '测试客户')
    assert.equal(await email.inputValue(), 'website-regression@example.com')
    await page.goBack({ waitUntil: 'networkidle' })
    await contactReady(page)
    assert.equal(await message.inputValue(), draft)
    assert.equal(await name.inputValue(), '测试客户')
  }
  await page.reload({ waitUntil: 'networkidle' })
  await contactReady(page)
  assert.equal(await message.inputValue(), draft)
  await message.fill('字'.repeat(4999))
  await message.press('End')
  await page.keyboard.type('x')
  assert.match(await page.locator('.contact-page__message-count').innerText(), /5000\s*\/\s*5000/)
  assert.ok(await page.locator('.contact-page__message-limit').innerText())
  await page.keyboard.insertText('。')
  assert.equal((await message.inputValue()).length, 5001)
  assert.equal(await message.getAttribute('aria-invalid'), 'true')
  assert.equal(await submit.isDisabled(), true)
  await page.keyboard.press('Backspace')
  assert.equal(await submit.isDisabled(), false)
  await message.fill('粘贴内容'.repeat(1400))
  assert.equal((await message.inputValue()).length, 5600)
  assert.equal(await submit.isDisabled(), true)
  await message.fill(draft)
  await page.route('**/api/contact', (route) => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ ok: false }) }))
  await submit.click()
  await page.waitForFunction(() => !document.querySelector('.contact-page__form button[type="submit"]').disabled)
  await page.reload({ waitUntil: 'networkidle' })
  await contactReady(page)
  assert.equal(await message.inputValue(), draft)
  await page.unroute('**/api/contact')
  await page.route('**/api/contact', (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true }) }))
  await submit.click()
  await page.waitForFunction(() => document.querySelector('textarea[name="message"]').value === '')
  await page.reload({ waitUntil: 'networkidle' })
  await contactReady(page)
  assert.equal(await message.inputValue(), '')
  assert.equal(await name.inputValue(), '')
  await page.unroute('**/api/contact')
}

async function verifyProductInquiry(page, locale) {
  await visit(page, `/${locale}/products/hikmicro-minie`)
  const actions = page.locator('.product-detail-top__actions .thm-btn, .products-cta__actions .thm-btn')
  assert.equal(await actions.count(), 2)
  for (const action of await actions.all()) assert.equal(await action.getAttribute('href'), `/${locale}/contact?product=hikmicro-minie`)
  await actions.first().click()
  await page.waitForURL('**/contact?product=hikmicro-minie')
  await contactReady(page)
  const message = page.locator('textarea[name="message"]')
  await message.waitFor()
  assert.match(await message.inputValue(), /MiniE/)
  await page.locator('input[name="name"]').fill('产品询盘测试')
  await page.locator('input[name="email"]').fill('website-regression@example.com')
  const messageLimit = Number((await page.locator('.contact-page__message-count').innerText()).split('/')[1].trim())
  assert.equal(messageLimit, 5000)
  await message.fill('字'.repeat(messageLimit + 1))
  assert.equal(await page.locator('.contact-page__form button[type="submit"]').isDisabled(), true)
  await message.fill('字'.repeat(messageLimit))
  assert.equal(await page.locator('.contact-page__form button[type="submit"]').isDisabled(), false)
  await message.fill('请报价')
  await switchLanguage(page, locale === 'zh' ? 'en' : 'zh')
  assert.equal(new URL(page.url()).searchParams.get('product'), 'hikmicro-minie')
  assert.equal(await message.inputValue(), '请报价')
  assert.match(await page.locator('.contact-page__product').innerText(), /MiniE/)
  let submitted
  await page.route('**/api/contact', (route) => {
    submitted = route.request().postDataJSON()
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true }) })
  })
  await page.locator('.contact-page__form button[type="submit"]').click()
  await page.waitForFunction(() => document.querySelector('textarea[name="message"]').value === '')
  assert.equal(submitted.context.productModel, 'MiniE')
  assert.equal(submitted.context.productSlug, 'hikmicro-minie')
  assert.match(submitted.message, /请报价/)
  assert.match(submitted.pagePath, /product=hikmicro-minie/)
  assert(submitted.message.length <= 5000)
  await page.unroute('**/api/contact')
  await visit(page, `/${locale}/contact?product=guide-sensmart-pv400`)
  assert.match(await message.inputValue(), /PV400/)
  assert.doesNotMatch(await message.inputValue(), /MiniE/)
}

async function verifyCategories(page, locale, width) {
  await visit(page, `/${locale}/products`)
  const categoryLinks = await page.locator('.main-header a[href*="/products#"]').evaluateAll((links) => links.map((link) => link.getAttribute('href')))
  assert(categoryLinks.length >= 16)
  for (const href of categoryLinks) {
    const anchor = href.split('#')[1]
    await page.evaluate(() => window.scrollTo(0, 0))
    if (width < 1200) {
      await page.locator('.main-header .mobile-nav__toggler').click()
      await page.locator('.mobile-nav__item').filter({ has: page.locator(`a[href="/${locale}/products"]`) }).locator('button').click()
      await page.locator(`.mobile-nav__submenu a[href="${href}"]`).click()
      await page.waitForFunction(() => !document.body.classList.contains('locked'))
    } else {
      await page.locator('.main-header li.dropdown').filter({ has: page.locator(`a[href="/${locale}/products"]`) }).hover()
      await page.locator(`.main-header a[href="${href}"]`).click()
    }
    await page.waitForFunction((target) => document.querySelector('#catalog-results select')?.value === target, anchor)
    await page.waitForFunction(() => document.getElementById('catalog-results').getBoundingClientRect().top < window.innerHeight)
    await page.waitForFunction((target) => window.location.hash === `#${target}`, anchor)
    assert.equal(new URL(page.url()).hash, `#${anchor}`)
  }
  assert.equal(await page.locator('a[href$="/products#electronics"]').count(), 0)
  await visit(page, `/${locale}/products#infrared-products`)
  await page.waitForFunction(() => document.querySelector('#catalog-results select')?.value === 'infrared-products')
}

async function verifySourcesAndImages(page, locale) {
  for (const slug of ['hikmicro-minie', 'flir-one-pro', 'guide-sensmart-pv400']) {
    const response = await visit(page, `/${locale}/products/${slug}`)
    assert.equal(response.status(), 200, `${slug} must resolve`)
    const source = page.locator('.product-detail-top__source-link')
    assert.match(await source.getAttribute('href'), /^https?:\/\//)
    assert.equal(await source.getAttribute('target'), '_blank')
    assert.match(await source.getAttribute('rel'), /noopener/)
    const sourceUrl = await source.getAttribute('href')
    await page.context().route(sourceUrl, (route) => route.fulfill({ contentType: 'text/html', body: '<h1>Source document</h1>' }))
    const opened = page.waitForEvent('popup')
    await source.click()
    const popup = await opened
    await popup.waitForLoadState('domcontentloaded')
    assert.equal(popup.url(), sourceUrl)
    await popup.close()
    await page.context().unroute(sourceUrl)
  }
  await visit(page, `/${locale}`)
  const images = page.locator('.project-two__img img')
  assert.equal(await images.count(), 3)
  for (const image of await images.all()) {
    await image.scrollIntoViewIfNeeded()
    await image.evaluate((element) => element.decode())
    assert.doesNotMatch(await image.getAttribute('src'), /project-1-\d\.jpg/)
  }
  const imageSources = await images.evaluateAll((elements) => elements.map((element) => element.getAttribute('src')))
  assert.match(imageSources[0], /imaging-kit/)
  assert.match(imageSources[1], /boson/)
  assert.match(imageSources[2], /pv400/)
  await visit(page, `/${locale}/products/guide-sensmart-pv400`)
  assert.equal(await page.locator('.product-detail-top__image img').getAttribute('src'), imageSources[2])
}

async function verifyMissingGuide(page, locale) {
  const response = await visit(page, `/${locale}/news/nonexistent-regression-bookmark`)
  assert.equal(response.status(), 404)
  assert.match(await page.locator('main').innerText(), locale === 'zh' ? /未找到这篇采购指南/ : /Purchasing guide not found/)
  const guideLink = page.locator(`.guide-not-found__actions a[href="/${locale}/news"]`)
  const homeLink = page.locator(`.guide-not-found__actions a[href="/${locale}"]`)
  assert(await guideLink.isVisible())
  assert(await homeLink.isVisible())
  await guideLink.click()
  await page.waitForURL(`**/${locale}/news`)
  await page.goBack({ waitUntil: 'networkidle' })
  await homeLink.click()
  await page.waitForURL(`**/${locale}`)
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined, headless: true, args: ['--no-sandbox'] })
  try {
    for (const locale of ['zh', 'en']) {
      for (const width of [1440, 390]) {
        const context = await browser.newContext({ viewport: { width, height: 1000 }, reducedMotion: 'reduce' })
        const page = await context.newPage()
        page.setDefaultTimeout(30000)
        page.setDefaultNavigationTimeout(90000)
        const errors = []
        page.on('pageerror', (error) => errors.push(error.message))
        await verifyContact(page, locale)
        console.log(`PASS ${locale} ${width}px: drafts, language/back/reload, length limits, failed/successful submissions`)
        await verifyProductInquiry(page, locale)
        console.log(`PASS ${locale} ${width}px: product context, language switch and submitted model`)
        await verifyCategories(page, locale, width)
        console.log(`PASS ${locale} ${width}px: every desktop/mobile category anchor`)
        await verifySourcesAndImages(page, locale)
        await verifyMissingGuide(page, locale)
        assert.deepEqual(errors, [], 'Pages must not emit browser errors')
        console.log(`PASS ${locale} ${width}px: sources, matching product images and localized 404 navigation`)
        await context.close()
      }
    }
  } finally {
    await browser.close()
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1 })
