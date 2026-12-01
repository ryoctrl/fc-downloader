/**
 * Short-lived signed media URLs. `<img>`/`<video>` can't send an Authorization
 * header, so the API hands out URLs that carry their own proof instead:
 *
 *   /media/<expiry ms>/<HMAC-SHA256(expiry, path)>/<root-relative path>
 *
 * The signature lives in the PATH (not the query) because the UI appends
 * `?w=<width>` for thumbnails. The key is random per app run, so URLs die with
 * the process at the latest. No Electron imports.
 */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

/** How long a media URL stays valid. */
export const MEDIA_URL_TTL_MS = 10 * 60_000

export interface MediaSigner {
  /** Signed URL path for a root-relative file path (forward slashes). */
  url(rel: string): string
  /** Verify the parts of a `/media/...` path; the root-relative path when valid. */
  verify(expiry: string, sig: string, encodedRel: string): string | null
}

export function createMediaSigner(
  key: Buffer = randomBytes(32),
  now: () => number = Date.now,
  ttlMs: number = MEDIA_URL_TTL_MS
): MediaSigner {
  const mac = (expiry: string, rel: string): Buffer =>
    createHmac('sha256', key).update(`${expiry}\n${rel}`, 'utf8').digest()

  return {
    url(rel) {
      const expiry = String(now() + ttlMs)
      const sig = mac(expiry, rel).toString('base64url')
      const encoded = rel.split('/').map(encodeURIComponent).join('/')
      return `/media/${expiry}/${sig}/${encoded}`
    },
    verify(expiry, sig, encodedRel) {
      if (!/^\d{1,16}$/.test(expiry) || Number(expiry) < now()) return null
      let rel: string
      try {
        rel = encodedRel.split('/').map(decodeURIComponent).join('/')
      } catch {
        return null
      }
      const expected = mac(expiry, rel)
      let given: Buffer
      try {
        given = Buffer.from(sig, 'base64url')
      } catch {
        return null
      }
      if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null
      return rel
    }
  }
}
