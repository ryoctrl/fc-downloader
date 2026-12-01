import jsQR from 'jsqr'
import { describe, expect, it } from 'vitest'
import { qrMatrix, qrPath } from './qr'

/** Rasterize the matrix (with a quiet zone) and decode it like a camera would. */
function decode(m: boolean[][], scale = 6, quiet = 4): string | null {
  const n = m.length + quiet * 2
  const size = n * scale
  const data = new Uint8ClampedArray(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = Math.floor(y / scale) - quiet
      const c = Math.floor(x / scale) - quiet
      const dark = r >= 0 && c >= 0 && r < m.length && c < m.length && m[r][c]
      const i = (y * size + x) * 4
      data[i] = data[i + 1] = data[i + 2] = dark ? 0 : 255
      data[i + 3] = 255
    }
  }
  return jsQR(data, size, size)?.data ?? null
}

describe('QR', () => {
  it('encodes a pairing link that decodes back exactly', () => {
    const link =
      'fcdl://pair?u=https%3A%2F%2Ffc-downloader.example-tailnet.ts.net&c=ABCD-EFGH-JKLM-NPQR'
    const m = qrMatrix(link)
    expect(m.length).toBeGreaterThanOrEqual(21)
    expect(decode(m)).toBe(link)
  })

  it('draws one path segment per run of dark modules, offset by the quiet zone', () => {
    expect(qrPath([[true, true, false, true]], 4)).toBe('M4 4h2v1h-2zM7 4h1v1h-1z')
  })
})
