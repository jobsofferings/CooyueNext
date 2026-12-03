require("dotenv").config({ path: require("path").join(__dirname, "..", ".env"), quiet: true });

const fs = require("node:fs/promises");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { spawnSync } = require("node:child_process");
const { Pool } = require("pg");
const { buildPoolConfig } = require("../src/config/db");
const { upsertProduct } = require("../src/modules/products/queries");
const { getCatalog } = require("../src/modules/knowledge/catalog");
const { catalogDocuments, retrieveSparseCatalog, MODEL_VERSION } = require("../src/modules/knowledge/catalog-retriever");
const { getConfig } = require("../src/modules/agent/config");
const { loadContent } = require("../src/modules/agent/content");
const { pendingVectorItems, readVectorIndex } = require("../src/modules/agent/vector-index");

const CATALOG_PATH = path.join(__dirname, "../data/thermtec/catalog.json");
const LOG_ROOT = path.join(__dirname, "../../logs/thermtec-import");
const IMPORTER = "thermtec-official-v1";
const LOCALES = ["zh", "en"];
const hash = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

function officialUrl(value) {
  const parsed = new URL(value);
  if (parsed.protocol !== "https:" || parsed.hostname !== "www.thermeyetec.com" || parsed.username || parsed.password) {
    throw new Error(`Non-official source URL: ${value}`);
  }
}

function validateCatalog(catalog) {
  if (catalog.format_version !== 1 || !Array.isArray(catalog.products) || !catalog.products.length
    || catalog.products.length !== catalog.expected_products) throw new Error("Invalid catalog size or version");
  officialUrl(catalog.source);
  const slugs = new Set();
  for (const product of catalog.products) {
    if (!/^thermtec-[a-z0-9-]{1,110}$/.test(product.slug) || slugs.has(product.slug)) throw new Error("Invalid or duplicate product slug");
    slugs.add(product.slug);
    if (!product.model || !product.type_zh || !product.type_en || !catalog.categories[product.category_slug]
      || !product.parameters || !Object.keys(product.parameters).length
      || Object.values(product.parameters).some((value) => typeof value !== "string" || !value.trim())
      || !Array.isArray(product.images) || !Array.isArray(product.notes) || !Array.isArray(product.aliases)) {
      throw new Error(`Invalid product: ${product.slug}`);
    }
    officialUrl(product.source_url);
    product.images.forEach(officialUrl);
    if (product.document) {
      officialUrl(product.document.url);
      if (!/^[a-f0-9]{64}$/.test(product.document.sha256)) throw new Error("Invalid document checksum");
    } else if (product.category_slug !== "thermal-imaging-software") throw new Error("Missing hardware source document");
  }
  if (new Set(catalog.products.map((product) => product.group)).size !== catalog.expected_groups) throw new Error("Incomplete source groups");
  return catalog;
}

function localizedProduct(product, locale, catalog, index) {
  const chinese = locale === "zh";
  const categoryName = catalog.categories[product.category_slug][chinese ? 0 : 1];
  const name = product.model.startsWith("ThermTec ") ? product.model : `ThermTec ${product.model}`;
  const metrics = Object.entries(product.parameters).map(([label, value]) => ({ label: chinese ? catalog.labels_zh[label] || label : label, value }));
  const summaryKeys = ["Thermal resolution", "Objective lens", "NETD", "Battery life", "Laser rangefinder", "Compatible devices", "Functions"];
  const summary = summaryKeys.filter((key) => product.parameters[key]).slice(0, 4)
    .map((key) => `${chinese ? catalog.labels_zh[key] || key : key}: ${product.parameters[key]}`).join("；");
  const shortDescription = chinese ? `${name} ${product.type_zh}。${summary}` : `${name} ${product.type_en}. ${summary}`;
  const caveat = chinese
    ? "资料整理自 ThermTec 官网与官方规格文件，未提供价格或库存承诺。具体配置、适用性和供货情况请确认。"
    : "Compiled from ThermTec official pages and specification documents. No price, availability or suitability guarantee is implied; confirm the required configuration before ordering.";
  const discrepancy = !product.notes.length ? "" : chinese
    ? "部分官方资料存在差异，存疑字段已保留说明或暂不录入；请向厂家确认最终规格。"
    : `Source discrepancies: ${product.notes.join(" ")}`;
  const description = [shortDescription, caveat, discrepancy].filter(Boolean).join("\n\n");
  const aliases = [...new Set([...product.aliases, product.model.replace(/\s+(?=\d)/g, "")])];
  const applications = product.category_slug === "thermal-monoculars" || product.category_slug === "thermal-binoculars"
    ? chinese ? ["户外观察", "搜寻与救援", "徒步与旅行"] : ["Outdoor observation", "Search and rescue", "Hiking and travel"] : [];
  const source = { source_name: "ThermTec official product catalog", source_url: product.source_url, source_checked_at: catalog.checked_at };
  const extra = {
    ...source, importer: IMPORTER, import_hash: hash({ version: IMPORTER, product, locale, labels: catalog.labels_zh }),
    brand: "ThermTec", model: product.model, family_id: product.category_slug, family_name: categoryName,
    source_family: product.family, source_group: product.group, subtitle: chinese ? product.type_zh : product.type_en,
    card_description: shortDescription, highlights: metrics.slice(0, 6).map((metric) => `${metric.label}: ${metric.value}`),
    applications, metrics, aliases, source_notes: product.notes,
    source_documents: product.document ? [{ ...product.document, title: `${product.family} official specifications` }] : [],
  };
  return {
    slug: product.slug, locale, category_slug: product.category_slug, name,
    short_description: shortDescription, description, images: product.images,
    price: null, original_price: null, currency: "USD", visibility: "published", display_order: 1000 + index,
    tags: ["ThermTec", product.family, categoryName, ...aliases],
    specifications: { ...source, brand: "ThermTec", model: product.model, family: product.family,
      cards: metrics.slice(0, 6).map((metric) => `${metric.label}: ${metric.value}`), metrics, source_parameters: product.parameters },
    extra,
  };
}

function recordsFor(catalog) {
  return catalog.products.flatMap((product, index) => LOCALES.map((locale) => localizedProduct(product, locale, catalog, index)));
}

async function saveJson(filename, value) {
  await fs.mkdir(path.dirname(filename), { recursive: true, mode: 0o700 });
  await fs.writeFile(filename, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600, flag: "wx" });
}

async function backupTable(client, table, filename) {
  await fs.mkdir(path.dirname(filename), { recursive: true, mode: 0o700 });
  const output = await fs.open(filename, "wx", 0o600);
  let count = 0;
  try {
    await client.query(`DECLARE backup_rows NO SCROLL CURSOR FOR SELECT * FROM ${table}`);
    await output.write("[\n");
    while (true) {
      const { rows } = await client.query("FETCH FORWARD 32 FROM backup_rows");
      if (!rows.length) break;
      await output.write(`${count ? ",\n" : ""}${rows.map((row) => JSON.stringify(row)).join(",\n")}`);
      count += rows.length;
    }
    await output.write("\n]\n");
    await output.sync();
    await client.query("CLOSE backup_rows");
  } finally { await output.close(); }
  console.log(JSON.stringify({ backedUp: table, rows: count }));
}

async function backup(productsPool, seoPool) {
  const directory = path.join(LOG_ROOT, `backup-${new Date().toISOString().replace(/[:.]/g, "-")}`);
  for (const [pool, tables, prefix] of [
    [productsPool, ["public.products_key", "public.product_categories", "knowledge.product_vectors", "agent.search_vectors", "knowledge.documents", "knowledge.chunks"], "products"],
    [seoPool, ["public.seo_keys", "public.seo_records"], "seo"],
  ]) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
      for (const table of tables) {
        await backupTable(client, table, path.join(directory, `${prefix}-${table}.json`));
      }
      await client.query("COMMIT");
    } catch (error) { await client.query("ROLLBACK"); throw error; }
    finally { client.release(); }
  }
  console.log(JSON.stringify({ backup: directory }));
  return directory;
}

async function importProducts(pool, records, catalog) {
  const client = await pool.connect();
  const counts = { inserted: 0, updated: 0, unchanged: 0 };
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL lock_timeout = '5s'");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [IMPORTER]);
    const { rows } = await client.query("SELECT * FROM public.products_key WHERE slug = ANY($1::text[]) FOR UPDATE", [catalog.products.map((product) => product.slug)]);
    const existing = new Map(rows.map((row) => [`${row.slug}:${row.locale}`, row]));
    for (const row of rows) if (row.extra.importer !== IMPORTER) throw new Error(`Refusing to overwrite unmanaged product ${row.slug}:${row.locale}`);
    for (const locale of LOCALES) {
      await client.query(`INSERT INTO public.product_categories(slug, parent_slug, locale, name, description, display_order, visibility)
        VALUES('thermal-imaging-software', 'infrared-products', $1, $2, $3, 31, 'published')
        ON CONFLICT(slug, locale) DO NOTHING`, [locale, catalog.categories["thermal-imaging-software"][locale === "zh" ? 0 : 1],
      locale === "zh" ? "热成像设备的配套软件与移动应用。" : "Companion software and mobile applications for thermal imaging devices."]);
    }
    for (const record of records) {
      const previous = existing.get(`${record.slug}:${record.locale}`);
      if (previous?.extra.import_hash === record.extra.import_hash) { counts.unchanged += 1; continue; }
      const data = previous ? { ...record, price: previous.price, original_price: previous.original_price,
        currency: previous.currency, visibility: previous.visibility, display_order: previous.display_order,
        extra: { ...previous.extra, ...record.extra } } : record;
      await upsertProduct({ pool: client, slug: record.slug, locale: record.locale, data });
      counts[previous ? "updated" : "inserted"] += 1;
    }
    await client.query("COMMIT");
    return counts;
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}

async function importSeo(pool, records) {
  const client = await pool.connect();
  let changed = 0;
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL lock_timeout = '5s'");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [IMPORTER]);
    for (const record of records) {
      const key = `product:${record.slug}`;
      const target = `/products/${record.slug}`;
      const conflicts = await client.query(`SELECT key FROM seo_keys WHERE $1 = ANY(targets) AND key <> $2`, [target, key]);
      if (conflicts.rowCount) throw new Error(`SEO path already managed: ${target}`);
      const previous = (await client.query("SELECT extra FROM seo_records WHERE seo_key = $1 AND locale = $2 FOR UPDATE", [key, record.locale])).rows[0];
      if (previous && previous.extra.importer !== IMPORTER) throw new Error(`Refusing to overwrite unmanaged SEO ${key}:${record.locale}`);
      if (previous?.extra.import_hash === record.extra.import_hash) continue;
      await client.query("INSERT INTO seo_keys(key, targets) VALUES($1,$2) ON CONFLICT(key) DO NOTHING", [key, [target]]);
      const result = await client.query(`INSERT INTO seo_records(seo_key, locale, title, description, keywords, og_image, canonical, visibility, extra)
        VALUES($1,$2,$3,$4,$5,$6,$7,'published',$8)
        ON CONFLICT(seo_key, locale) DO UPDATE SET title=EXCLUDED.title, description=EXCLUDED.description,
          keywords=EXCLUDED.keywords, og_image=EXCLUDED.og_image, canonical=EXCLUDED.canonical, extra=EXCLUDED.extra`,
      [key, record.locale, `${record.name} | Cooyue`, record.short_description, record.tags, record.images[0] || null,
        `/${record.locale}${target}`, JSON.stringify({ importer: IMPORTER, import_hash: record.extra.import_hash, source_url: record.extra.source_url })]);
      changed += result.rowCount;
    }
    await client.query("COMMIT");
    return { changed, unchanged: records.length - changed };
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}

async function indexCatalog(pool) {
  for (const locale of LOCALES) {
    const result = await retrieveSparseCatalog(pool, { locale, query: "ThermTec" });
    console.log(JSON.stringify({ index: "catalog-sparse", locale, mode: result.mode, candidates: result.products.length }));
  }
  const child = spawnSync(process.execPath, [path.join(__dirname, "agent.js"), "index", "--apply"], { stdio: "inherit", env: process.env });
  if (child.error) throw child.error;
  if (child.status !== 0) throw new Error("Agent indexing incomplete; re-run index --apply to resume missing batches");
}

async function verify(pool, seoPool, catalog) {
  const config = getConfig();
  const locales = [];
  for (const locale of LOCALES) {
    const records = await getCatalog(pool, locale);
    const documents = catalogDocuments(records);
    const sparse = (await pool.query("SELECT product_slug, content_hash, model_version FROM knowledge.product_vectors WHERE locale=$1", [locale])).rows;
    const sparseBySlug = new Map(sparse.map((row) => [row.product_slug, row]));
    const pendingSparse = documents.filter((document) => sparseBySlug.get(document.slug)?.content_hash !== document.content_hash
      || sparseBySlug.get(document.slug)?.model_version !== MODEL_VERSION);
    const content = await loadContent(pool, config, locale, AbortSignal.timeout(15000));
    const vectors = await readVectorIndex(pool, config, locale);
    const pendingDense = pendingVectorItems(content.items, vectors, config.dimensions);
    const products = records.filter((record) => record.extra.importer === IMPORTER);
    const seo = await seoPool.query("SELECT count(*)::int AS count FROM seo_records WHERE locale=$1 AND extra->>'importer'=$2 AND visibility='published'", [locale, IMPORTER]);
    const entry = { locale, publicProducts: records.length, importedProducts: products.length, sparseVectors: sparse.length,
      pendingSparse: pendingSparse.length, agentItems: content.items.length, agentVectors: vectors.length,
      pendingDense: pendingDense.length, embeddingDimensions: config.dimensions, newsUnavailable: content.newsUnavailable, seoRecords: seo.rows[0].count };
    if (products.length !== catalog.products.length || entry.seoRecords !== catalog.products.length
      || pendingSparse.length || pendingDense.length || content.newsUnavailable) throw new Error(`Verification incomplete: ${JSON.stringify(entry)}`);
    locales.push(entry);
  }
  return { checkedAt: new Date().toISOString(), expectedModels: catalog.products.length, sourceGroups: catalog.expected_groups, locales };
}

async function main() {
  const operation = process.argv[2] || "preview";
  if (!["preview", "import", "index", "verify"].includes(operation)) throw new Error("Usage: node scripts/sync-thermtec-products.js preview|import|index|verify [--apply]");
  if (["import", "index"].includes(operation) && !process.argv.includes("--apply")) throw new Error("Writes require --apply; use preview first");
  const catalog = validateCatalog(JSON.parse(await fs.readFile(CATALOG_PATH, "utf8")));
  const records = recordsFor(catalog);
  if (operation === "preview") {
    console.log(JSON.stringify({ operation, products: catalog.products.length, localizedRows: records.length, groups: catalog.expected_groups,
      withImages: catalog.products.filter((product) => product.images.length).length,
      discrepancies: catalog.products.filter((product) => product.notes.length).map((product) => ({ model: product.model, notes: product.notes })),
      categories: Object.fromEntries(Object.keys(catalog.categories).map((category) => [category, catalog.products.filter((product) => product.category_slug === category).length])) }, null, 2));
    return;
  }
  const productsPool = new Pool({ ...buildPoolConfig("PRODUCTS").config, connectionTimeoutMillis: 5000, statement_timeout: 30000 });
  const seoPool = new Pool({ ...buildPoolConfig("SEO").config, connectionTimeoutMillis: 5000, statement_timeout: 30000 });
  try {
    if (operation === "import") {
      const directory = await backup(productsPool, seoPool);
      const products = await importProducts(productsPool, records, catalog);
      console.log(JSON.stringify({ productsCommitted: products }));
      const seo = await importSeo(seoPool, records);
      const report = { finishedAt: new Date().toISOString(), backup: directory, products, seo };
      await saveJson(path.join(directory, "import-result.json"), report);
      console.log(JSON.stringify(report, null, 2));
    } else if (operation === "index") await indexCatalog(productsPool);
    else {
      const report = await verify(productsPool, seoPool, catalog);
      await saveJson(path.join(LOG_ROOT, `verification-${Date.now()}.json`), report);
      console.log(JSON.stringify(report, null, 2));
    }
  } finally { await Promise.all([productsPool.end(), seoPool.end()]); }
}

module.exports = { IMPORTER, validateCatalog, localizedProduct, recordsFor, importProducts, importSeo, verify };
if (require.main === module) main().catch((error) => { console.error(error.message); process.exitCode = 1; });
