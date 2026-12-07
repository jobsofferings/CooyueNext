const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { PGlite } = require('@electric-sql/pglite');
const { hardConditions, resolveSearch } = require('../src/modules/agent/intent');
const { searchPublicContent } = require('../src/modules/agent/search');
const { productItem } = require('../src/modules/agent/content');
const { publicCatalogProduct } = require('../src/modules/knowledge/catalog');
const { normalizeInquiryContext, INQUIRY_MESSAGE_LIMIT } = require('../src/modules/contact/payload');
const { buildContactEmail } = require('../src/modules/contact/mailer');
const { runInNewContext } = require('node:vm');
const express = require('express');

function items() {
  return ['MiniE', 'Mini2 V2', 'Mini2Plus V2', 'Eco', 'LE15 3.0'].map((model) => productItem({
    slug: `hikmicro-${model.toLowerCase().replaceAll(' ', '-')}`, locale: 'en', name: `HIKMICRO ${model}`,
    category_slug: model.startsWith('Mini') ? 'thermal-phone-modules' : 'handheld-thermal-cameras',
    category_name: model.startsWith('Mini') ? 'Smartphone Thermal Cameras' : 'Handheld Thermal Cameras',
    tags: ['HIKMICRO'], extra: { model },
  }));
}

test('complete model names include letter-only MiniE and do not treat V2 as a standalone model', () => {
  assert.deepEqual(hardConditions('Compare HIKMICRO MiniE and Mini2 V2', items()).models, ['minie', 'mini2 v2']);
  assert.deepEqual(hardConditions('比较 MiniE 与 Mini2Plus V2', items()).models, ['minie', 'mini2plus v2']);
  assert.deepEqual(hardConditions('Mini2   V2', items()).models, ['mini2 v2']);
  assert.deepEqual(hardConditions('MiniEPlus', items()).models, []);
  assert.deepEqual(hardConditions('PV400 and GF77').models, ['pv400', 'gf77']);
});

test('an assistant rewrite cannot replace a requested model with another V2 variant', async () => {
  const result = await searchPublicContent({ pool: {}, config: { embeddingModel: '' }, provider: {}, locale: 'en',
    input: { query: 'Compare Mini2 V2 and Mini2Plus V2', type: 'product' },
    message: 'Compare HIKMICRO MiniE and Mini2 V2',
    contentLoader: async () => ({ items: items(), newsUnavailable: false }) });
  assert.deepEqual(result.products.map((product) => product.model).sort(), ['Mini2 V2', 'MiniE']);
  assert.equal(result.retrieval.intent.queryRepaired, true);
  assert(result.products.every((product) => product.matchReasons.some((reason) => reason.includes('Exact model match'))));
});

test('exact MiniE search excludes same-brand products and related component mentions', async () => {
  const related = productItem({ slug: 'kit', locale: 'en', name: 'Kit', extra: { model: 'Kit' }, description: 'MiniE accessory' });
  const result = await searchPublicContent({ pool: {}, config: { embeddingModel: '' }, provider: {}, locale: 'en',
    input: { query: 'HIKMICRO MiniE', type: 'product' }, message: 'HIKMICRO MiniE',
    contentLoader: async () => ({ items: [...items(), related, productItem({ slug: 'hikmicro-minie-pro', name: 'HIKMICRO MiniE Pro', locale: 'en', extra: { model: 'MiniE Pro' } })], newsUnavailable: false }) });
  assert.deepEqual(result.products.map((product) => product.model), ['MiniE']);
  const resolved = resolveSearch({ input: { query: 'Mini2 V2', type: 'product' }, message: 'MiniE and Mini2 V2', items: items() });
  assert.deepEqual(resolved.conditions.models, ['minie', 'mini2 v2']);
});

test('RFQ context is bounded, stays out of the message allowance and is included in plain-text email', () => {
  assert.equal(INQUIRY_MESSAGE_LIMIT, 5000);
  const context = normalizeInquiryContext({ productSlug: 'hikmicro-minie', productModel: 'MiniE\r\nBcc: test',
    categorySlug: 'thermal-phone-modules', sourcePath: '/en/products/hikmicro-minie', ignored: 'secret' });
  assert.equal(context.ignored, undefined);
  assert(!context.productModel.includes('\n'));
  assert.equal(normalizeInquiryContext({ sourcePath: 'https://evil.example/', productSlug: '../bad' }).sourcePath, undefined);
  assert.equal(normalizeInquiryContext({ sourcePath: '/en/contact?email=private@example.com' }).sourcePath, undefined);
  const mail = buildContactEmail({ locale: 'en', name: 'Buyer', email: 'buyer@example.test', message: 'x'.repeat(5000), context });
  assert.match(mail.text, /Inquiry context \(productSlug, visitor-supplied\): hikmicro-minie/);
  assert.match(mail.text, /\/en\/products\/hikmicro-minie/);
  assert.equal(mail.subject.includes('Bcc'), false);
});

test('contact endpoint accepts a 5000-character RFQ plus hidden context without real delivery', async (context) => {
  let delivered;
  const moduleInstance = { exports: {} };
  const dependencies = {
    express,
    '../../config/db': { getProductsPool: async () => { throw new Error('Isolated test: no database'); } },
    '../mail/queries': {},
    './payload': { normalizeInquiryContext, INQUIRY_MESSAGE_LIMIT },
    './mailer': { buildContactEmail, getContactMailConfig: () => ({ enabled: true }), sendContactEmail: async (payload) => { delivered = payload; return {}; } },
  };
  runInNewContext(readFileSync(join(__dirname, '../src/modules/contact/routes.js'), 'utf8'), {
    module: moduleInstance, exports: moduleInstance.exports, require: (name) => {
      assert(name in dependencies, `Unexpected dependency ${name}`);
      return dependencies[name];
    }, console: { warn() {} },
  });
  const app = express();
  app.use(express.json());
  app.use('/contact', moduleInstance.exports);
  const server = await new Promise((resolve) => { const instance = app.listen(0, '127.0.0.1', () => resolve(instance)); });
  context.after(() => new Promise((resolve) => server.close(resolve)));
  const response = await fetch(`http://127.0.0.1:${server.address().port}/contact`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Buyer', email: 'buyer@example.test', message: '字'.repeat(5000), context: { productSlug: 'hikmicro-minie', sourcePath: '/en/products/hikmicro-minie' } }) });
  assert.equal(response.status, 201);
  assert.equal(delivered.message.length, 5000);
  assert.equal(delivered.context.productSlug, 'hikmicro-minie');
  assert.match(buildContactEmail(delivered).text, /\/en\/products\/hikmicro-minie/);
});

test('buyer migrations delete only the demo, preserve real products, add technical data and are idempotent', async () => {
  const database = new PGlite();
  try {
    await database.exec(`CREATE TABLE product_categories(slug text, locale text, name text, description text, visibility text);
      CREATE TABLE products_key(slug text, locale text, name text, category_slug text, short_description text,
        description text, images text[], specifications jsonb DEFAULT '{}', extra jsonb DEFAULT '{}');`);
    for (const locale of ['en', 'zh']) {
      await database.query(`INSERT INTO product_categories VALUES ('electronics',$1,'Electronics','Electronics','published'),
        ('thermal-phone-modules',$1,$2,'Thermal attachments','published')`, [locale, locale === 'en' ? 'Phone Thermal Modules' : '手机热像模块']);
      for (const slug of ['wireless-headphones', 'hikmicro-minie', 'hikmicro-mini2-v2', 'hikmicro-mini2plus-v2']) {
        await database.query(`INSERT INTO products_key(slug,locale,name,category_slug,description,images) VALUES ($1,$2,$1,$3,$4,'{}')`,
          [slug, locale, slug === 'wireless-headphones' ? 'electronics' : 'thermal-phone-modules', 'A source-backed infrared product catalog entry']);
      }
    }
    for (const filename of ['013_buyer_catalog_cleanup.sql', '014_smartphone_camera_specifications.sql', '015_smartphone_local_images.sql']) await database.exec(readFileSync(join(__dirname, '../migrations/products', filename), 'utf8'));
    const before = (await database.query('SELECT * FROM products_key ORDER BY locale,slug')).rows;
    assert.equal(before.length, 6);
    assert(before.every((product) => product.extra.documents.length === 3 && product.extra.metrics.length >= 15 && product.images.length === 1));
    const minie = before.find((product) => product.slug === 'hikmicro-minie' && product.locale === 'en');
    assert.equal(minie.specifications.purchase_filters.resolution, '96 × 96');
    assert.equal(minie.extra.source_url.endsWith('/miniE-thermal-camera-phone-attachment/'), true);
    assert.equal(minie.images[0], '/assets/images/products/hikmicro-minie.jpg');
    assert.match(minie.extra.image_original_urls[0], /^https:\/\/webassets.hikmicrotech.com\//);
    const mini2 = publicCatalogProduct(before.find((product) => product.slug === 'hikmicro-mini2-v2' && product.locale === 'en'));
    const plus = publicCatalogProduct(before.find((product) => product.slug === 'hikmicro-mini2plus-v2' && product.locale === 'en'));
    assert.notEqual(mini2.metrics.find((metric) => metric.label === 'Field of view').value, plus.metrics.find((metric) => metric.label === 'Field of view').value);
    assert.notEqual(mini2.metrics.find((metric) => metric.label === 'Focus').value, plus.metrics.find((metric) => metric.label === 'Focus').value);
    assert(mini2.metrics.every((metric) => !/price/i.test(metric.label)));
    for (const filename of ['013_buyer_catalog_cleanup.sql', '014_smartphone_camera_specifications.sql', '015_smartphone_local_images.sql']) await database.exec(readFileSync(join(__dirname, '../migrations/products', filename), 'utf8'));
    assert.deepEqual((await database.query('SELECT * FROM products_key ORDER BY locale,slug')).rows, before);
    assert((await database.query("SELECT * FROM product_categories WHERE slug='electronics'")).rows.every((category) => category.visibility === 'draft'));
  } finally { await database.close(); }
});
