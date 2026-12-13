import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { serveDownloadedFile } from './serve-file'

let dir: string
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xd9])
const VIDEO = Buffer.alloc(4096, 7)
const IMAGE = Buffer.alloc(2048, 3)

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'fc-serve-'))
  writeFileSync(join(dir, 'clip.mp4'), VIDEO)
  writeFileSync(join(dir, 'pic.png'), IMAGE)
})
afterAll(() => rmSync(dir, { recursive: true, force: true }))

describe('serveDownloadedFile thumbnails', () => {
  it('serves a still for a video asked with ?w=', async () => {
    const thumb = vi.fn(async () => JPEG)
    const r = await serveDownloadedFile(join(dir, 'clip.mp4'), null, 320, thumb)
    expect(r.status).toBe(200)
    expect(r.headers.get('content-type')).toBe('image/jpeg')
    expect(Buffer.from(await r.arrayBuffer())).toEqual(JPEG)
    expect(thumb).toHaveBeenCalledWith(join(dir, 'clip.mp4'), 320)
  })

  it('never sends the whole video when no still can be made', async () => {
    const r = await serveDownloadedFile(join(dir, 'clip.mp4'), null, 320, async () => null)
    expect(r.status).toBe(404)
  })

  it('falls back to the original image when it cannot be downscaled', async () => {
    const r = await serveDownloadedFile(join(dir, 'pic.png'), null, 320, async () => null)
    expect(r.status).toBe(200)
    expect(Buffer.from(await r.arrayBuffer())).toEqual(IMAGE)
  })

  it('streams the video itself without ?w=', async () => {
    const thumb = vi.fn(async () => JPEG)
    const r = await serveDownloadedFile(join(dir, 'clip.mp4'), null, 0, thumb)
    expect(r.status).toBe(200)
    expect(Buffer.from(await r.arrayBuffer())).toEqual(VIDEO)
    expect(thumb).not.toHaveBeenCalled()
  })
})
