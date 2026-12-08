/**
 * Generate Google-compliant square favicons from tenant logos (sharp).
 * Output is a transparent 96×96 PNG data URL, fit/centered without crop.
 */
import sharp from 'sharp'

const FAVICON_SIZE = 96
const MAX_INPUT_BYTES = 2 * 1024 * 1024
const FETCH_TIMEOUT_MS = 8_000

function parseDataUrl(dataUrl) {
  const match = String(dataUrl || '').match(
    /^data:image\/(png|jpeg|jpg|gif|webp);base64,([A-Za-z0-9+/=\s]+)$/i,
  )
  if (!match) return null
  try {
    const buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64')
    if (!buffer.length || buffer.length > MAX_INPUT_BYTES) return null
    return buffer
  } catch {
    return null
  }
}

async function loadLogoBuffer(logoUrl) {
  if (!logoUrl || typeof logoUrl !== 'string') return null
  if (logoUrl.startsWith('data:')) return parseDataUrl(logoUrl)

  let parsed
  try {
    parsed = new URL(logoUrl)
  } catch {
    return null
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    const response = await fetch(parsed.href, {
      signal: controller.signal,
      redirect: 'follow',
      headers: { Accept: 'image/*' },
    })
    if (!response.ok) return null
    const contentLength = Number(response.headers.get('content-length') || 0)
    if (contentLength > MAX_INPUT_BYTES) return null
    const buffer = Buffer.from(await response.arrayBuffer())
    if (!buffer.length || buffer.length > MAX_INPUT_BYTES) return null
    return buffer
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Fit logo into a transparent 96×96 square (contain, centered, no crop/distort).
 * @returns {{ pngDataUrl: string, updatedAt: string, sourceLogoUrl: string } | null}
 */
export async function generateSquareFavicon(logoUrl) {
  const input = await loadLogoBuffer(logoUrl)
  if (!input) return null

  try {
    const png = await sharp(input, { failOn: 'none' })
      .rotate()
      .resize(FAVICON_SIZE, FAVICON_SIZE, {
        fit: 'contain',
        background: { r: 0, g: 0, b: 0, alpha: 0 },
        withoutEnlargement: false,
      })
      .png()
      .toBuffer()

    if (!png?.length) return null
    return {
      pngDataUrl: `data:image/png;base64,${png.toString('base64')}`,
      updatedAt: new Date().toISOString(),
      sourceLogoUrl: String(logoUrl).slice(0, 2048),
    }
  } catch {
    return null
  }
}

/** Decode a stored favicon data URL to raw PNG bytes for HTTP responses. */
export function brandFaviconToPngBuffer(brandFavicon) {
  const dataUrl = brandFavicon?.pngDataUrl
  if (!dataUrl || typeof dataUrl !== 'string') return null
  const match = dataUrl.match(/^data:image\/png;base64,([A-Za-z0-9+/=\s]+)$/i)
  if (!match) return null
  try {
    const buffer = Buffer.from(match[1].replace(/\s+/g, ''), 'base64')
    return buffer.length ? buffer : null
  } catch {
    return null
  }
}
