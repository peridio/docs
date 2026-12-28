// Fetching for the sync-*.js scripts, which refresh committed snapshots before
// a build. A failed fetch keeps the snapshot, so offline and local builds work.
// The deploy sets SYNC_STRICT=1, which retries and then fails the build instead:
// publishing an old snapshot looks like a successful deploy.

const STRICT = process.env.SYNC_STRICT === '1'
const RETRY_DELAYS_MS = STRICT ? [1000, 4000, 10000] : []
const TIMEOUT_MS = 30000

const isTransient = (status) => status === 429 || status >= 500

// Resolves to the body of a 2xx response and throws on anything else. The body
// is read inside the attempt, so a download cut short is retried too.
async function fetchText(url, { headers, delays = RETRY_DELAYS_MS, timeoutMs = TIMEOUT_MS } = {}) {
  for (let attempt = 0; ; attempt++) {
    let problem
    let transient = true
    try {
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) })
      if (res.ok) return await res.text()
      problem = `HTTP ${res.status}`
      transient = isTransient(res.status)
    } catch (err) {
      problem = err.message
    }
    if (!transient || attempt === delays.length) throw new Error(`${url}: ${problem}`)
    console.warn(`  ${url}: ${problem}, retrying...`)
    await new Promise((resolve) => setTimeout(resolve, delays[attempt]))
  }
}

function keepSnapshot(problem, fallback, strict = STRICT) {
  if (strict) throw new Error(`${problem}. Stopping, because SYNC_STRICT is set.`)
  console.warn(`  Warning: ${problem}. ${fallback}`)
}

module.exports = { fetchText, keepSnapshot }
