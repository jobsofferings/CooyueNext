const test = require("node:test");
const assert = require("node:assert/strict");
const catalog = require("../data/thermtec/catalog.json");
const { validateCatalog, recordsFor, localizedProduct, importProducts } = require("../scripts/sync-thermtec-products");
const { searchableFields } = require("../src/modules/knowledge/catalog");

test("ThermTec snapshot covers every catalog group with unique bilingual records", () => {
  validateCatalog(catalog);
  const records = recordsFor(catalog);
  assert.equal(catalog.products.length, 99);
  assert.equal(records.length, 198);
  assert.equal(new Set(records.map((record) => `${record.slug}:${record.locale}`)).size, 198);
  assert.equal(new Set(catalog.products.map((product) => product.group)).size, 25);
  for (const record of records) {
    assert.equal(record.visibility, "published");
    assert.equal(record.price, null);
    assert.equal(record.extra.brand, "ThermTec");
    assert.ok(record.extra.metrics.length);
    assert.ok(record.extra.source_url.startsWith("https://www.thermeyetec.com/"));
    assert.match(searchableFields(record).map((field) => field.text).join("\n"), /ThermTec/);
  }
});

test("catalog validation rejects duplicate IDs, untrusted sources and missing models", () => {
  const duplicate = structuredClone(catalog);
  duplicate.products[1].slug = duplicate.products[0].slug;
  assert.throws(() => validateCatalog(duplicate), /duplicate/);
  const untrusted = structuredClone(catalog);
  untrusted.products[0].source_url = "https://example.com/fake";
  assert.throws(() => validateCatalog(untrusted), /Non-official/);
  const incomplete = structuredClone(catalog);
  incomplete.products.pop();
  assert.throws(() => validateCatalog(incomplete), /size/);
});

test("uncertain specifications stay documented and are never silently invented", () => {
  const wild = catalog.products.find((product) => product.model === "Wild 650L Pro");
  assert.equal(wild.parameters["Laser rangefinder"], undefined);
  assert.ok(wild.notes.some((note) => note.includes("1200") && note.includes("1000")));
  const harness = catalog.products.find((product) => product.model.startsWith("V-Bag"));
  assert.equal(harness.parameters.Dimensions, undefined);
  assert.ok(harness.notes.length);
  const record = localizedProduct(wild, "zh", catalog, 0);
  assert.match(record.description, /差异/);
  assert.equal(record.extra.reviewed_facts, undefined);
  assert.equal(record.specifications.sample_entry, undefined);
});

test("localization is deterministic and creates Chinese searchable metric labels", () => {
  const first = localizedProduct(catalog.products[0], "zh", catalog, 0);
  assert.deepEqual(first, localizedProduct(catalog.products[0], "zh", catalog, 0));
  assert.ok(first.extra.metrics.some((metric) => metric.label === "热成像分辨率"));
  assert.notEqual(first.extra.import_hash, localizedProduct(catalog.products[0], "en", catalog, 0).extra.import_hash);
  assert.match(searchableFields(first).map((field) => field.text).join(" "), /650DL/);
});

test("legacy downloads are included and variant-specific specifications stay distinct", () => {
  for (const model of ["Vidar 319", "Vidar 319L", "Vidar 325", "Vidar 325L"]) {
    assert.ok(catalog.products.find((product) => product.model === model)?.document);
  }
  const vidar = catalog.products.find((product) => product.model === "Vidar 335L 2.0");
  const ares = catalog.products.find((product) => product.model === "Ares 335L 2.0");
  assert.equal(vidar.parameters["Laser rangefinder"], "1200 m");
  assert.equal(ares.parameters["Laser rangefinder"], "1000 m");
});

test("an unmanaged slug collision rolls back before any product write", async () => {
  const statements = [];
  let released = false;
  const client = { async query(sql) {
    statements.push(sql);
    return { rows: sql.startsWith("SELECT *") ? [{ slug: catalog.products[0].slug, locale: "zh", extra: {} }] : [] };
  }, release() { released = true; } };
  await assert.rejects(importProducts({ connect: async () => client }, recordsFor(catalog), catalog), /unmanaged product/);
  assert.ok(statements.includes("ROLLBACK"));
  assert.ok(!statements.some((sql) => sql.includes("INSERT")));
  assert.equal(released, true);
});

test("reimporting an unchanged managed snapshot does not rewrite products", async () => {
  const records = recordsFor(catalog);
  const statements = [];
  const client = { async query(sql) {
    statements.push(sql);
    return { rows: sql.startsWith("SELECT *") ? records : [] };
  }, release() {} };
  const result = await importProducts({ connect: async () => client }, records, catalog);
  assert.deepEqual(result, { inserted: 0, updated: 0, unchanged: records.length });
  assert.ok(statements.includes("COMMIT"));
  assert.ok(!statements.some((sql) => /INSERT INTO products_key/.test(sql)));
});
