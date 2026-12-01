/**
 * `fcfile://` — a custom protocol that serves files from *inside the download
 * root only*, so the renderer can preview downloaded media (<img>/<video>/
 * <audio>) without exposing the wider filesystem.
 *
 * URLs are root-relative: `fcfile:///<service>/<creator>/<year>/<month>/<id>/<file>`.
 * The handler joins the path onto the current download root and refuses
 * anything that escapes it. Range requests are supported for video/audio seek.
 */
import { join, normalize } from 'node:path'
import { protocol } from 'electron'
import { getSettings } from '@main/storage/settings'
import { isWithinRoot } from '@main/storage/files'
import { serveDownloadedFile } from '@main/storage/serve-file'
import { getThumbnail } from '@main/storage/thumbnails'

export const FCFILE_SCHEME = 'fcfile'

/** Must run before app `ready`. */
export function registerFcfileScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: FCFILE_SCHEME,
      privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true }
    }
  ])
}

/** Must run after app `ready` (reads the configured download root per request). */
export function registerFcfileHandler(): void {
  protocol.handle(FCFILE_SCHEME, async (request) => {
    const root = getSettings().downloadRoot
    let rel: string
    let thumbWidth = 0
    try {
      const url = new URL(request.url)
      rel = decodeURIComponent(url.pathname).replace(/^\/+/, '')
      const w = parseInt(url.searchParams.get('w') ?? '', 10)
      if (Number.isFinite(w) && w > 0) thumbWidth = w
    } catch {
      return new Response('Bad request', { status: 400 })
    }
    const full = normalize(join(root, rel))
    if (!isWithinRoot(root, full)) return new Response('Forbidden', { status: 403 })
    return serveDownloadedFile(full, request.headers.get('range'), thumbWidth, getThumbnail)
  })
}
