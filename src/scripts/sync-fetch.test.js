const { test } = require('node:test')
const assert = require('node:assert/strict')
const { execFile } = require('node:child_process')
const http = require('node:http')
const path = require('node:path')
const { fetchText, keepSnapshot } = require('./sync-fetch')

const ok = (res) => res.end('body')
const status = (code) => (res) => res.writeHead(code).end()
const cutShort = (res) => {
  res.writeHead(200, { 'content-length': 100 })
  res.write('half')
  setTimeout(() => res.destroy(), 20)
}
const neverAnswer = () => {}

// Answers each request with the next reply, repeating the last one.
async function serve(t, ...replies) {
  let hits = 0
  const server = http.createServer((req, res) => replies[Math.min(hits++, replies.length - 1)](res))
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })
  return { url: `http://127.0.0.1:${server.address().port}/`, hits: () => hits }
}

test('transient errors are retried until one succeeds', async (t) => {
  const s = await serve(t, status(503), status(429), ok)
  assert.equal(await fetchText(s.url, { delays: [1, 1, 1] }), 'body')
  assert.equal(s.hits(), 3)
})

test('the error is thrown once the retries run out', async (t) => {
  const s = await serve(t, status(503))
  await assert.rejects(fetchText(s.url, { delays: [1, 1] }), /HTTP 503/)
  assert.equal(s.hits(), 3)
})

test('a 404 is not retried', async (t) => {
  const s = await serve(t, status(404))
  await assert.rejects(fetchText(s.url, { delays: [1, 1] }), /HTTP 404/)
  assert.equal(s.hits(), 1)
})

test('a body cut short is retried', async (t) => {
  const s = await serve(t, cutShort, ok)
  assert.equal(await fetchText(s.url, { delays: [1] }), 'body')
  assert.equal(s.hits(), 2)
})

test('a server that never answers times out and is retried', async (t) => {
  const s = await serve(t, neverAnswer, ok)
  assert.equal(await fetchText(s.url, { delays: [1], timeoutMs: 200 }), 'body')
  assert.equal(s.hits(), 2)
})

test('keeping the snapshot fails only in strict mode', () => {
  assert.throws(() => keepSnapshot('no feed', 'Using the old one.', true), /no feed\. Stopping/)
  assert.doesNotThrow(() => keepSnapshot('no feed', 'Using the old one.', false))
})

test('a feed without any hardware targets stops a strict sync', async (t) => {
  for (const feed of ['{}', '{"noarch":{}}']) {
    const s = await serve(t, (res) => res.end(feed))
    const env = { ...process.env, SYNC_STRICT: '1', AVOCADO_TARGETS_FEED_URL: s.url }
    const script = path.join(__dirname, 'sync-targets.js')
    const { err, stderr } = await new Promise((resolve) =>
      execFile(process.execPath, [script], { env }, (err, _, stderr) => resolve({ err, stderr }))
    )
    assert.equal(err?.code, 1)
    assert.match(stderr, /lists no hardware targets/)
  }
})
