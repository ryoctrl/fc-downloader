/**
 * Serve one downloaded file as a web `Response`: Range requests (video/audio
 * seek), a downscaled JPEG for `?w=N` (an image's thumbnail, or a still from a
 * video where the OS can make one), long private caching.
 * Shared by the `fcfile://` protocol (app window) and the remote HTTP API. The
 * caller has already resolved `full` to a path inside the download root.
 * No Electron imports — the thumbnail generator is passed in.
 */
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { kindForName, mimeForName } from './files'

export type ThumbnailFn = (absPath: string, width: number) => Promise<Buffer | null>

/** Parse a single `bytes=start-end` range against a file size. */
export function parseRange(
  range: string | null,
  size: number
): { start: number; end: number } | null {
  if (!range) return null
  const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim())
  if (!m) return null
  let start = m[1] ? parseInt(m[1], 10) : 0
  let end = m[2] ? parseInt(m[2], 10) : size - 1
  if (Number.isNaN(start)) start = 0
  if (Number.isNaN(end) || end >= size) end = size - 1
  if (start > end || start < 0) return null
  return { start, end }
}

// Downloaded files are immutable (a given path's bytes never change — dedup
// skips re-downloads), so let the client cache them. Without this every
// library re-navigation re-streams and re-decodes full-res images.
const CACHE_CONTROL = 'private, max-age=86400, immutable'

export async function serveDownloadedFile(
  full: string,
  rangeHeader: string | null,
  thumbWidth: number,
  getThumbnail: ThumbnailFn
): Promise<Response> {
  // Thumbnail request (?w=N): serve a downscaled JPEG instead of the
  // full-resolution original (huge originals otherwise jank the library), or a
  // still from a video.
  const kind = thumbWidth > 0 ? kindForName(full) : null
  if (kind === 'image' || kind === 'video') {
    const buf = await getThumbnail(full, thumbWidth)
    if (buf) {
      return new Response(new Uint8Array(buf), {
        status: 200,
        headers: {
          'Content-Type': 'image/jpeg',
          'Content-Length': String(buf.length),
          'Cache-Control': CACHE_CONTROL
        }
      })
    }
    // A video has no small stand-in: never send the whole file to an image.
    if (kind === 'video') return new Response('No thumbnail', { status: 404 })
    // An image falls through to serving the original on generation failure.
  }

  let size: number
  try {
    const s = await stat(full)
    if (!s.isFile()) return new Response('Not found', { status: 404 })
    size = s.size
  } catch {
    return new Response('Not found', { status: 404 })
  }

  const type = mimeForName(full)
  const range = parseRange(rangeHeader, size)
  if (range) {
    const { start, end } = range
    const body = Readable.toWeb(createReadStream(full, { start, end })) as ReadableStream
    return new Response(body, {
      status: 206,
      headers: {
        'Content-Type': type,
        'Content-Length': String(end - start + 1),
        'Content-Range': `bytes ${start}-${end}/${size}`,
        'Accept-Ranges': 'bytes',
        'Cache-Control': CACHE_CONTROL
      }
    })
  }
  const body = Readable.toWeb(createReadStream(full)) as ReadableStream
  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': type,
      'Content-Length': String(size),
      'Accept-Ranges': 'bytes',
      'Cache-Control': CACHE_CONTROL
    }
  })
}
