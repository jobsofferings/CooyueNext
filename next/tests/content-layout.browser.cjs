const assert = require('node:assert/strict')
const { mkdir } = require('node:fs/promises')
const { join } = require('node:path')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')

const origin = process.env.COOYUE_TEST_ORIGIN || 'http://127.0.0.1:3011'
const screenshotDirectory = process.env.COOYUE_CONTENT_SCREENSHOTS
const widths = [1440, 1024, 768, 390, 320]

async function visit(page, route) {
  const response = await page.goto(`${origin}${route}`, { waitUntil: 'networkidle' })
  assert.equal(response.status(), 200, `${route} must load`)
}

async function verifyBounds(page) {
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Content must not overflow horizontally')
}

async function screenshot(page, name) {
  if (screenshotDirectory) await page.screenshot({ path: join(screenshotDirectory, `${name}.png`), fullPage: true })
}

async function verifyCatalogHeading(page, locale, width) {
  const layout = await page.locator('.products-catalog').evaluate((section) => {
    const title = section.querySelector('.section-title')
    const heading = title.querySelector('h2')
    const highlight = heading.querySelector('span')
    const prefix = document.createRange()
    prefix.selectNodeContents(heading.firstChild)
    const button = section.querySelector('a[href$="/search"]')
    const note = section.querySelector('.catalog-reference-note')
    const bounds = (element) => {
      const rectangle = element.getBoundingClientRect()
      return { top: rectangle.top, bottom: rectangle.bottom, left: rectangle.left, right: rectangle.right }
    }
    return {
      section: bounds(section),
      title: bounds(title),
      heading: bounds(heading),
      button: bounds(button),
      note: bounds(note),
      highlightDisplay: getComputedStyle(highlight).display,
      prefixLineCount: prefix.getClientRects().length,
      highlightLines: [...highlight.getClientRects()].map(({ left, right }) => ({ left, right })),
      underlineDisplay: getComputedStyle(highlight, '::before').display,
    }
  })
  assert(layout.title.top - layout.section.top >= 64, 'Catalog heading must retain section spacing')
  assert(layout.button.top - layout.title.bottom >= 20, 'Search action must sit below the heading without covering its tagline')
  assert(layout.note.top - layout.button.bottom >= 28, 'Catalog reference note must be separated from the search action')
  assert.equal(layout.highlightDisplay, locale === 'zh' ? 'inline-block' : 'inline', 'Keep the Chinese product phrase together while allowing English words to wrap')
  if (locale === 'zh') assert.equal(layout.prefixLineCount, 1, 'Do not split the Chinese heading prefix across lines')
  assert.equal(layout.underlineDisplay, 'none', 'A multi-line highlight must not use an absolutely positioned underline')
  for (const bounds of [layout.heading, layout.button, ...layout.highlightLines]) {
    assert(bounds.left >= 0 && bounds.right <= width + 1, 'Catalog heading and action must stay inside the viewport')
  }
  if (screenshotDirectory) await page.locator('.products-catalog__header').screenshot({ path: join(screenshotDirectory, `${locale}-${width}-catalog-heading.png`) })
}

async function verifyCatalog(page, locale, width) {
  await visit(page, `/${locale}/products#infrared-products`)
  await verifyCatalogHeading(page, locale, width)
  const catalog = page.locator('#catalog-results')
  const dropdown = catalog.locator('details')
  const summary = dropdown.locator('summary')
  const search = catalog.locator('input[type="search"]')
  const category = dropdown.locator('select').first()
  await page.waitForFunction(() => document.querySelector('#catalog-results select')?.value === 'infrared-products')
  assert(await catalog.locator('.products-catalog__card').count() > 0)
  const cards = await catalog.locator('.products-catalog__card').evaluateAll((elements) => elements.map((card) => ({
    left: card.getBoundingClientRect().left,
    right: card.getBoundingClientRect().right,
    modelSize: parseFloat(getComputedStyle(card.querySelector('.products-catalog__card-model')).fontSize),
    badgeWidth: card.querySelector('.products-catalog__card-label').getBoundingClientRect().width,
    width: card.getBoundingClientRect().width,
  })))
  for (const card of cards) {
    assert(card.left >= 0 && card.right <= width + 1)
    assert(card.modelSize <= 24, 'Catalog titles must use the template’s compact card scale')
    assert(card.badgeWidth < card.width, 'Brand badges must remain inside the card')
  }
  await summary.click()
  assert(await dropdown.evaluate((element) => element.open))
  const panel = await dropdown.locator('select').first().evaluate((select) => {
    const bounds = select.getBoundingClientRect()
    const panelBounds = select.closest('label').parentElement.getBoundingClientRect()
    const style = getComputedStyle(select)
    return { width: bounds.width, height: bounds.height, left: panelBounds.left, right: panelBounds.right, appearance: style.appearance, paddingRight: parseFloat(style.paddingRight), arrow: style.backgroundImage, position: style.backgroundPosition }
  })
  assert(panel.width <= 288 && panel.height <= 40, 'Filter selects must stay compact')
  assert(panel.left >= 0 && panel.right <= width + 1, 'Filter panel must stay inside the viewport')
  assert.equal(panel.appearance, 'none', 'Selects must use an inset arrow instead of the edge-aligned native arrow')
  assert(panel.paddingRight >= 30 && panel.arrow !== 'none' && panel.position.includes('12px'))
  assert(!await dropdown.innerText().then((text) => /筛选只依据已列资料|Filters use listed specifications only/.test(text)), 'Removed filter disclaimer must not render')
  await dropdown.locator('label').first().click({ position: { x: 5, y: 5 } })
  assert(await dropdown.evaluate((element) => element.open), 'Clicking inside must not close filters')
  const brand = dropdown.locator('select').nth(1)
  const brandValue = await brand.locator('option').nth(1).getAttribute('value')
  await brand.selectOption(brandValue)
  assert(await dropdown.evaluate((element) => element.open), 'Selecting an option must keep filters open')
  await screenshot(page, `${locale}-${width}-catalog-filters`)
  const outsideText = page.locator('.catalog-reference-note')
  if (width <= 390) await outsideText.tap()
  else await outsideText.click()
  assert(!await dropdown.evaluate((element) => element.open), 'Clicking outside must close filters')
  await summary.click()
  assert.equal(await brand.inputValue(), brandValue, 'Closing filters must preserve selected values')
  await category.focus()
  await page.keyboard.press('Escape')
  assert(!await dropdown.evaluate((element) => element.open), 'Escape must close filters')
  assert(await summary.evaluate((element) => element === document.activeElement), 'Escape must restore focus to the trigger')
  await summary.press('Enter')
  assert(await dropdown.evaluate((element) => element.open), 'Keyboard must reopen filters')
  await search.focus()
  assert(!await dropdown.evaluate((element) => element.open), 'Moving focus outside must close filters')
  await summary.click()
  await dropdown.locator('button').click()
  assert.equal(await category.inputValue(), '')
  assert.equal(await brand.inputValue(), '')
  assert.equal(new URL(page.url()).hash, '')
  await summary.click()
  assert(!await dropdown.evaluate((element) => element.open), 'Trigger must also close filters')
  await search.fill('MiniE')
  await page.waitForFunction(() => [...document.querySelectorAll('.products-catalog__card-model')].some((element) => element.textContent === 'MiniE'))
  assert(await catalog.locator('[role="status"]').innerText().then((text) => /精确型号匹配|Exact model matches/.test(text)))
  await verifyBounds(page)
}

async function verifyNews(page, locale, width) {
  await visit(page, `/${locale}/news`)
  const layout = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.news-page__card')]
    const intro = document.querySelector('.company-content__intro')
    return {
      gap: parseFloat(getComputedStyle(document.querySelector('.news-page__grid')).rowGap),
      introGap: cards[0].getBoundingClientRect().top - intro.getBoundingClientRect().bottom,
      cards: cards.map((card) => {
        const bounds = card.getBoundingClientRect()
        const title = card.querySelector('h2')
        return { top: bounds.top, bottom: bounds.bottom, left: bounds.left, right: bounds.right, height: bounds.height, size: parseFloat(getComputedStyle(title).fontSize), color: getComputedStyle(title.querySelector('a')).color }
      }),
    }
  })
  assert.equal(layout.cards.length, 6)
  assert(layout.gap >= 24 && layout.introGap >= 32, 'Guide introduction and card rows must have breathing room')
  const columns = width >= 992 ? 3 : width >= 768 ? 2 : 1
  for (const [index, card] of layout.cards.entries()) {
    assert(card.size <= 24 && card.color === 'rgb(15, 33, 60)', 'Guide headings must match the original news card typography')
    assert(card.left >= 0 && card.right <= width + 1)
    if (index >= columns) assert(card.top - layout.cards[index - columns].bottom >= 24, 'Guide cards must not touch the next row')
  }
  assert(Math.max(...layout.cards.slice(0, columns).map((card) => card.height)) - Math.min(...layout.cards.slice(0, columns).map((card) => card.height)) <= 1)
  await verifyBounds(page)
  await screenshot(page, `${locale}-${width}-news`)
  const routes = await page.locator('.news-page__card h2 a').evaluateAll((links) => links.map((link) => new URL(link.href).pathname))
  await page.locator('.news-page__card h2 a').first().click()
  await page.waitForURL(`**${routes[0]}`)
  await page.waitForLoadState('networkidle')
  await verifyGuide(page, locale, width)
  for (const route of routes.slice(1)) {
    await visit(page, route)
    await verifyGuide(page, locale, width)
  }
}

async function verifyGuide(page, locale, width) {
  const layout = await page.evaluate(() => {
    const article = document.querySelector('.company-content__article')
    const sidebar = document.querySelector('.news-details__sidebar')
    const articleBounds = article.getBoundingClientRect()
    const sidebarBounds = sidebar.getBoundingClientRect()
    return {
      article: { top: articleBounds.top, bottom: articleBounds.bottom, height: articleBounds.height },
      sidebar: { top: sidebarBounds.top, height: sidebarBounds.height },
      headingSizes: [...article.querySelectorAll('h2')].map((element) => parseFloat(getComputedStyle(element).fontSize)),
      checklistGap: article.querySelector('section:last-of-type').getBoundingClientRect().top - article.querySelector('section:nth-last-of-type(2)').getBoundingClientRect().bottom,
    }
  })
  assert(layout.headingSizes.every((size) => size <= 28), 'Article headings must retain the template’s type scale')
  assert(layout.checklistGap >= 30, 'The inquiry checklist needs the same spacing as other article sections')
  if (width >= 992) {
    assert(Math.abs(layout.article.top - layout.sidebar.top) <= 1)
    assert(layout.sidebar.height < layout.article.height - 40, 'Related guides must not stretch to the article’s height')
  } else {
    assert(layout.sidebar.top - layout.article.bottom >= 24, 'Stacked related guides need a gap after the article')
  }
  assert.equal(await page.locator('.company-content__article a[href^="mailto:"]').count(), 1)
  await verifyBounds(page)
  if (page.url().endsWith('/news/1')) await screenshot(page, `${locale}-${width}-news-detail`)
}

async function verifyProductMetrics(page, locale, width) {
  await visit(page, `/${locale}/products/hikmicro-minie`)
  const overview = page.locator('.product-detail-overview')
  const metrics = overview.locator('.product-detail-overview__metric')
  const visibleMetrics = overview.locator('.product-detail-overview__metric:visible')
  const details = overview.locator('details')
  const summary = details.locator('summary')
  const count = await metrics.count()
  const showMore = `${locale === 'zh' ? '展开更多' : 'Show more'} (${count - 3})`
  const showLess = locale === 'zh' ? '收起' : 'Show less'
  assert(count > 3, 'The long-metadata fixture must include additional metrics')
  assert.equal(await visibleMetrics.count(), 3)
  assert(!(await details.evaluate((element) => element.open)))
  assert.equal((await summary.innerText()).trim(), showMore)
  const collapsedHeight = (await overview.boundingBox()).height
  assert(collapsedHeight < 850, 'Collapsed metadata must not leave a tall blank overview')
  await verifyBounds(page)
  await screenshot(page, `${locale}-${width}-product-metrics-collapsed`)

  await summary.click()
  await page.waitForFunction(() => document.querySelector('.product-detail-overview details')?.open)
  assert.equal(await visibleMetrics.count(), count, 'Expanding must reveal every metric')
  assert.equal((await summary.innerText()).trim(), showLess)
  assert((await overview.boundingBox()).height > collapsedHeight)
  await verifyBounds(page)
  await summary.press('Enter')
  await page.waitForFunction(() => !document.querySelector('.product-detail-overview details')?.open)
  assert.equal(await visibleMetrics.count(), 3)
  assert.equal((await summary.innerText()).trim(), showMore)
  assert(Math.abs((await overview.boundingBox()).height - collapsedHeight) <= 1, 'Collapsing must reclaim the extra space')
  await summary.press('Space')
  await page.waitForFunction(() => document.querySelector('.product-detail-overview details')?.open)
  assert.equal(await visibleMetrics.count(), count, 'The disclosure must also support the Space key')

  await visit(page, `/${locale}/products/flir-one-pro`)
  assert.equal(await page.locator('.product-detail-overview__metric:visible').count(), 3)
  assert.equal(await page.locator('.product-detail-overview details').count(), 0, 'Short metric lists must not show a redundant toggle')
}

async function verifyFaq(page, locale, width) {
  await visit(page, `/${locale}/faq`)
  const faq = page.locator('.faq-page')
  const layout = await faq.evaluate((section) => {
    const columns = [...section.querySelectorAll('.faq-page__single')].map((column) => {
      const bounds = column.getBoundingClientRect()
      return { top: bounds.top, bottom: bounds.bottom, left: bounds.left }
    })
    return {
      topPadding: parseFloat(getComputedStyle(section).paddingTop),
      iconSpace: [...section.querySelectorAll('.accrodion-title h4')].map((heading) => parseFloat(getComputedStyle(heading).paddingRight)),
      actionsGap: section.querySelector('.faq-page__actions').getBoundingClientRect().top - section.querySelector('.faq-page__inner').getBoundingClientRect().bottom,
      columns,
    }
  })
  assert(layout.topPadding >= 80, 'FAQ heading must not touch the page banner')
  assert.equal(layout.columns.length, 2)
  if (width >= 992) assert(Math.abs(layout.columns[0].top - layout.columns[1].top) <= 1, 'Desktop FAQs must use the original two-column layout')
  else assert(layout.columns[1].top >= layout.columns[0].bottom + 9, 'Mobile FAQ columns must stack with spacing')
  assert(layout.iconSpace.every((space) => space >= 32), 'Long FAQ titles must reserve space for the plus/minus icon')
  assert(layout.actionsGap >= 32, 'FAQ contact actions must not touch the last question')
  assert.equal(await faq.locator('details').count(), 7)
  for (const details of await faq.locator('details').all()) {
    await details.locator('summary').click()
    assert(await details.evaluate((element) => element.open))
    assert(await details.locator('.accrodion-content').isVisible())
    assert(await details.locator('h4').evaluate((heading) => getComputedStyle(heading, '::before').content.includes('\uf068')), 'Expanded FAQ must show the minus icon')
    await details.locator('summary').press('Enter')
    assert(!await details.evaluate((element) => element.open))
  }
  await verifyBounds(page)
  await screenshot(page, `${locale}-${width}-faq`)
}

async function main() {
  if (screenshotDirectory) await mkdir(screenshotDirectory, { recursive: true })
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined, headless: true, args: ['--no-sandbox'] })
  try {
    for (const locale of ['zh', 'en']) {
      for (const width of widths) {
        const context = await browser.newContext({ viewport: { width, height: 1000 }, reducedMotion: 'reduce', hasTouch: width <= 390 })
        const page = await context.newPage()
        page.setDefaultTimeout(30000)
        page.setDefaultNavigationTimeout(90000)
        const errors = []
        page.on('pageerror', (error) => errors.push(error.message))
        await verifyCatalog(page, locale, width)
        await verifyProductMetrics(page, locale, width)
        await verifyNews(page, locale, width)
        await verifyFaq(page, locale, width)
        assert.deepEqual(errors, [], 'Content pages must not emit browser errors')
        console.log(`PASS ${locale} ${width}px: catalog filters, product metrics, news grid, all six guides and FAQ`)
        await context.close()
      }
    }
  } finally {
    await browser.close()
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1 })
