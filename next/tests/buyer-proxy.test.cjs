const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { resolve } = require('node:path')
const { runInNewContext } = require('node:vm')
const typescript = require('typescript')

function loadProxy(fetcher) {
  const source = readFileSync(resolve(__dirname, '../src/app/api/knowledge/[...path]/route.ts'), 'utf8')
  const compiled = typescript.transpileModule(source, { compilerOptions: { module: typescript.ModuleKind.CommonJS, target: typescript.ScriptTarget.ES2022 } }).outputText
  const module = { exports: {} }
  runInNewContext(compiled, { module, exports: module.exports, require: (name) => {
    assert.equal(name, 'next/server')
    return { NextResponse: { json: (body, init) => Response.json(body, init) } }
  }, process: { env: { KNOWLEDGE_API_URL: 'https://backend.example.test' } }, fetch: fetcher, TextDecoder, AbortController, setTimeout, clearTimeout })
  return module.exports.POST
}

test('RFQ proxy forwards 5000 escaped characters plus twenty product identifiers without truncation', async () => {
  const body = JSON.stringify({ locale: 'zh', query: 'MiniE', requirements: '\u0001'.repeat(4995),
    productSlugs: Array.from({ length: 20 }, (_, index) => `${'product-'.repeat(15)}${index}`) })
  assert(Buffer.byteLength(body) > 16384)
  let forwarded
  const proxy = loadProxy(async (_url, init) => { forwarded = init.body; return Response.json({ ok: true, data: {} }, { status: 201 }) })
  const response = await proxy(new Request('https://www.cooyue.tech/api/knowledge/inquiries/draft', { method: 'POST', body }), { params: { path: ['inquiries', 'draft'] } })
  assert.equal(response.status, 201)
  assert.equal(forwarded, body)
})

test('RFQ proxy still rejects oversized bodies before forwarding', async () => {
  const proxy = loadProxy(() => { throw new Error('Oversized input must not reach backend') })
  const response = await proxy(new Request('https://www.cooyue.tech/api/knowledge/inquiries/draft', { method: 'POST', body: JSON.stringify({ requirements: 'x'.repeat(65536) }) }), { params: { path: ['inquiries', 'draft'] } })
  assert.equal(response.status, 413)
})
