const assert = require('node:assert/strict')
const { mkdir } = require('node:fs/promises')
const { join } = require('node:path')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')

const origin = process.env.COOYUE_TEST_ORIGIN || 'http://127.0.0.1:3011'
const screenshotDirectory = process.env.COOYUE_LAYOUT_SCREENSHOTS
const widths = [1440, 1024, 768, 390, 320]

function contrastRatio(foreground, background) {
  const parseColor = (value) => value.match(/[\d.]+/g).map(Number)
  const foregroundChannels = parseColor(foreground)
  const backgroundChannels = parseColor(background)
  const opacity = foregroundChannels[3] ?? 1
  const luminance = (channels) => channels.slice(0, 3).reduce((total, channel, index) => {
    const normalized = channel / 255
    const linear = normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4
    return total + linear * [0.2126, 0.7152, 0.0722][index]
  }, 0)
  const foregroundLuminance = luminance(foregroundChannels.slice(0, 3).map((channel, index) => (
    channel * opacity + backgroundChannels[index] * (1 - opacity)
  )))
  const backgroundLuminance = luminance(backgroundChannels)
  return (Math.max(foregroundLuminance, backgroundLuminance) + 0.05) / (Math.min(foregroundLuminance, backgroundLuminance) + 0.05)
}

async function verifyHome(page, locale, width) {
  await page.goto(`${origin}/${locale}`, { waitUntil: 'networkidle' })
  assert.equal(await page.locator('.contact-page__draft-note').count(), 0, 'Home inquiry form must not render the removed contact notices')
  assert.doesNotMatch(await page.locator('.contact-page__form').innerText(), /草稿保存在当前浏览器标签页中|邮件会附带当前产品或来源页面|Your draft stays in this browser tab|The email includes the product or referring page/)
  for (const image of await page.locator('.project-two__img img').all()) {
    await image.scrollIntoViewIfNeeded()
    await image.evaluate((element) => element.decode())
  }
  const layout = await page.evaluate(() => {
    const bounds = (element) => {
      const rectangle = element.getBoundingClientRect()
      return { left: rectangle.left, right: rectangle.right, top: rectangle.top, bottom: rectangle.bottom, height: rectangle.height, width: rectangle.width }
    }
    const color = (selector) => getComputedStyle(document.querySelector(selector)).color
    const processSection = document.querySelector('.expectation-one')
    return {
      servicesPadding: parseFloat(getComputedStyle(document.querySelector('.services-one')).paddingBottom),
      productPadding: parseFloat(getComputedStyle(document.querySelector('.project-two')).paddingTop),
      services: [...document.querySelectorAll('.services-one__single')].map((card) => ({
        card: bounds(card),
        icon: bounds(card.querySelector('.services-one__icon')),
        title: bounds(card.querySelector('.services-one__title')),
      })),
      products: [...document.querySelectorAll('.project-two__single')].map((card) => {
        const image = card.querySelector('img')
        return { card: bounds(card), image: bounds(image), imageLoaded: image.complete && image.naturalWidth > 0 }
      }),
      processBackground: getComputedStyle(processSection).backgroundColor,
      processIntro: color('.expectation-one__intro'),
      processTitles: [...processSection.querySelectorAll('.expectation-one__title')].map((title) => getComputedStyle(title).color),
      steps: [...processSection.querySelectorAll('.expectation-one__points li')].map((step) => ({
        card: bounds(step),
        icon: bounds(step.querySelector('.icon')),
        glyph: getComputedStyle(step.querySelector('.icon span'), '::before').content,
      })),
      serviceContainer: bounds(document.querySelector('.services-one .container')),
      processContainer: bounds(processSection.querySelector('.container')),
      documentWidth: document.documentElement.scrollWidth,
      viewportWidth: innerWidth,
    }
  })

  assert(layout.servicesPadding <= 120, 'Text-only services must not retain the template’s 360px overlap spacing')
  assert(layout.productPadding >= 64, 'Featured products need their own section spacing')
  assert.equal(layout.services.length, 3)
  assert.equal(layout.products.length, 3)
  assert.equal(layout.steps.length, 3)
  assert(layout.documentWidth <= layout.viewportWidth + 1, 'Home must not overflow horizontally')
  for (const service of layout.services) {
    assert(service.icon.top >= service.card.top, 'Service icon must stay inside its text-only card')
    assert(service.icon.bottom <= service.title.top, 'Service icon must not overlap its title')
  }
  for (const product of layout.products) {
    assert(product.imageLoaded, 'Featured product images must load')
    assert(product.image.left >= product.card.left - 1 && product.image.right <= product.card.right + 1, 'Featured images must stay inside their grid column')
    assert(product.card.left >= 0 && product.card.right <= width, 'Featured cards must stay inside the viewport')
  }
  if (width >= 992) {
    for (const cards of [layout.services, layout.products]) {
      assert(Math.max(...cards.map(({ card }) => card.height)) - Math.min(...cards.map(({ card }) => card.height)) <= 1, 'Desktop cards must have matching heights')
    }
  }
  assert(contrastRatio(layout.processIntro, layout.processBackground) >= 4.5, 'Process introduction must be readable on its dark background')
  for (const titleColor of layout.processTitles) {
    assert(contrastRatio(titleColor, layout.processBackground) >= 4.5, 'Process headings must be readable without link wrappers')
  }
  for (const step of layout.steps) {
    assert(step.icon.height > 0 && !['none', 'normal', '""'].includes(step.glyph), 'Every process step must render an icon')
    assert(step.card.left >= 0 && step.card.right <= width, 'Process steps must stay inside the viewport')
  }
  assert(Math.abs(layout.serviceContainer.left - layout.processContainer.left) <= 1, 'Process and services containers must share their left edge')
  assert(Math.abs(layout.serviceContainer.right - layout.processContainer.right) <= 1, 'Process and services containers must share their right edge')
  if (width >= 768) {
    assert(layout.steps.every(({ card }) => Math.abs(card.top - layout.steps[0].card.top) <= 1), 'Desktop process steps must align at the top')
  } else {
    assert(layout.steps[1].card.top >= layout.steps[0].card.bottom, 'Mobile process steps must stack vertically')
  }

  for (const type of ['services', 'project']) {
    const prefix = type === 'services' ? 'services-one' : 'project-two'
    await page.locator(`.${prefix}__single`).first().hover()
    await page.waitForTimeout(650)
    const hovered = await page.evaluate((cardPrefix) => {
      const card = document.querySelector(`.${cardPrefix}__single`)
      const titleBox = card.querySelector(`.${cardPrefix}__title-box`)
      return {
        background: getComputedStyle(titleBox, cardPrefix === 'services-one' ? '::before' : null).backgroundColor,
        title: getComputedStyle(card.querySelector(`.${cardPrefix}__title a`) || card.querySelector(`.${cardPrefix}__title`)).color,
        description: getComputedStyle(card.querySelector(`.${cardPrefix}__description`)).color,
      }
    }, prefix)
    assert(contrastRatio(hovered.title, hovered.background) >= 4.5, `${prefix} hover title must remain readable`)
    assert(contrastRatio(hovered.description, hovered.background) >= 4.5, `${prefix} hover description must remain readable`)
  }
  await page.mouse.move(0, 0)
  await page.waitForTimeout(650)
  if (screenshotDirectory) {
    for (const section of ['services-one', 'project-two', 'expectation-one']) {
      await page.locator(`.${section}`).screenshot({ path: join(screenshotDirectory, `${locale}-${width}-${section}.png`) })
    }
  }
}

async function verifyNote(page, locale, route) {
  await page.goto(`${origin}/${locale}/${route}`, { waitUntil: 'networkidle' })
  const edges = await page.locator('.catalog-reference-note').evaluate((note) => {
    const bounds = note.getBoundingClientRect()
    const container = note.closest('.container')
    const containerBounds = container.getBoundingClientRect()
    const containerStyle = getComputedStyle(container)
    return {
      left: bounds.left,
      right: bounds.right,
      expectedLeft: containerBounds.left + parseFloat(containerStyle.paddingLeft),
      expectedRight: containerBounds.right - parseFloat(containerStyle.paddingRight),
    }
  })
  assert(Math.abs(edges.left - edges.expectedLeft) <= 1, `${route} reference note must align with the container’s left content edge`)
  assert(Math.abs(edges.right - edges.expectedRight) <= 1, `${route} reference note must align with the container’s right content edge`)
}

async function main() {
  if (screenshotDirectory) await mkdir(screenshotDirectory, { recursive: true })
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined,
    headless: true,
    args: ['--no-sandbox'],
  })
  try {
    for (const locale of ['zh', 'en']) {
      for (const width of widths) {
        const context = await browser.newContext({ viewport: { width, height: 1000 }, reducedMotion: 'reduce' })
        const page = await context.newPage()
        page.setDefaultNavigationTimeout(90000)
        const errors = []
        page.on('pageerror', (error) => errors.push(error.message))
        await verifyHome(page, locale, width)
        await verifyNote(page, locale, 'products')
        await verifyNote(page, locale, 'about')
        assert.deepEqual(errors, [], 'Layout pages must not emit browser errors')
        console.log(`PASS ${locale} ${width}px: home modules, hover contrast, catalog/about alignment`)
        await context.close()
      }
    }
  } finally {
    await browser.close()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
