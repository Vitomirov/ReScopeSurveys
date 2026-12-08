/**
 * Load the built SPA index.html for white-label head injection.
 * In Docker, fetch from the web container; optionally override via SPA_SHELL_URL/PATH.
 */
import { readFile } from 'node:fs/promises'
import { loadConfig } from '../../config.js'

const CACHE_TTL_MS = 30_000
let cached = null
let cachedAt = 0
let inflight = null

async function readShellFromPath(path) {
  return readFile(path, 'utf8')
}

async function readShellFromUrl(url) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 5_000)
  try {
    const response = await fetch(url, { signal: controller.signal })
    if (!response.ok) {
      throw new Error(`SPA shell fetch failed: ${response.status}`)
    }
    return await response.text()
  } finally {
    clearTimeout(timer)
  }
}

/** Fresh SPA index.html (short in-memory cache). */
export async function loadSpaShellHtml() {
  const now = Date.now()
  if (cached && now - cachedAt < CACHE_TTL_MS) return cached
  if (inflight) return inflight

  inflight = (async () => {
    const { spaShellPath, spaShellUrl } = loadConfig()
    let html
    if (spaShellPath) {
      html = await readShellFromPath(spaShellPath)
    } else {
      html = await readShellFromUrl(spaShellUrl)
    }
    if (!html || !html.includes('<html')) {
      throw new Error('SPA shell HTML is empty or invalid')
    }
    cached = html
    cachedAt = Date.now()
    return html
  })().finally(() => {
    inflight = null
  })

  return inflight
}

export function clearSpaShellCache() {
  cached = null
  cachedAt = 0
}
