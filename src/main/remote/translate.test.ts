import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createMediaSigner } from './sign'
import {
  BadRequest,
  isRemoteChannel,
  prepareArgs,
  sanitizeDownloadOptions,
  toRemoteResult
} from './translate'

const root = join(process.cwd(), 'remote-root')
const signer = createMediaSigner(Buffer.alloc(32, 1), () => 0)

const OPTIONS = {
  creatorIds: ['creator-1'],
  skipExisting: true,
  concurrency: 3,
  includeKinds: ['image', 'video']
}

describe('remote channel allowlist', () => {
  it('allows browsing, favorites and download control only', () => {
    for (const c of [
      'posts:list',
      'posts:files',
      'favorites:list',
      'favorites:set',
      'download:start',
      'download:cancel',
      'download:status'
    ]) {
      expect(isRemoteChannel(c)).toBe(true)
    }
    for (const c of [
      'posts:deleteFile',
      'archive:extract',
      'settings:get',
      'settings:update',
      'creators:add',
      'creators:remove',
      'shell:openExternal',
      'viewer:openPath',
      'services:clearSession',
      'services:importSessionCookie',
      'psd:read',
      'favorites:import'
    ]) {
      expect(isRemoteChannel(c)).toBe(false)
    }
  })
})

describe('favorites:set arguments', () => {
  it('passes a post key and a boolean through', async () => {
    expect(await prepareArgs('favorites:set', ['fanbox/creator-1/1001', true], root)).toEqual([
      'fanbox/creator-1/1001',
      true
    ])
  })

  it('rejects malformed keys and non-boolean flags', async () => {
    for (const args of [
      ['fanbox/creator-1', true],
      ['fanbox//1001', true],
      ['fanbox/creator-1/1001' + String.fromCharCode(10), true],
      ['x'.repeat(600) + '/a/b', true],
      [42, true],
      ['fanbox/creator-1/1001', 'yes'],
      ['fanbox/creator-1/1001']
    ]) {
      await expect(prepareArgs('favorites:set', args, root)).rejects.toBeInstanceOf(BadRequest)
    }
  })
})

describe('sanitizeDownloadOptions', () => {
  it('keeps only known, valid fields', () => {
    const out = sanitizeDownloadOptions({
      ...OPTIONS,
      period: { from: '2026-01-01T00:00:00Z' },
      extra: 'x'
    })
    expect(out).toEqual({ ...OPTIONS, period: { from: '2026-01-01T00:00:00Z' } })
  })

  it('rejects bad creator ids, concurrency, kinds and periods', () => {
    const bad = [
      { ...OPTIONS, creatorIds: ['../x'] },
      { ...OPTIONS, creatorIds: 'creator-1' },
      { ...OPTIONS, concurrency: 0 },
      { ...OPTIONS, concurrency: 99 },
      { ...OPTIONS, concurrency: 2.5 },
      { ...OPTIONS, includeKinds: ['exe'] },
      { ...OPTIONS, skipExisting: 'yes' },
      { ...OPTIONS, period: { from: 'not a date' } },
      { ...OPTIONS, sinceLastSync: 1 },
      null
    ]
    for (const b of bad) expect(() => sanitizeDownloadOptions(b)).toThrow(BadRequest)
  })
})

describe('toRemoteResult', () => {
  it('turns absolute paths into root-relative ones and drops paths outside the root', () => {
    const out = toRemoteResult(
      [
        { postId: '1', dirPath: join(root, 'fanbox', 'c', '2026', '01', '1') },
        { postId: '2', dirPath: join(process.cwd(), 'elsewhere') }
      ],
      root,
      signer
    ) as Record<string, unknown>[]
    expect(out[0].dirPath).toBe('fanbox/c/2026/01/1')
    expect(out[1]).not.toHaveProperty('dirPath')
  })

  it('converts nested viewer-tree paths', () => {
    const out = toRemoteResult(
      [
        {
          key: 's',
          label: 's',
          kind: 'service',
          children: [{ key: 'p', label: 'p', kind: 'post', path: join(root, 'fanbox', 'p') }]
        }
      ],
      root,
      signer
    ) as { children: { path: string }[] }[]
    expect(out[0].children[0].path).toBe('fanbox/p')
  })

  it('replaces fcfile:// URLs with signed media URLs and leaves other strings alone', () => {
    const out = toRemoteResult(
      {
        url: 'fcfile://fc/fanbox/%E4%BD%9C%E8%80%85/a%201.png',
        postUrl: 'https://example.invalid/p/1'
      },
      root,
      signer
    ) as Record<string, string>
    expect(out.url).toMatch(
      /^\/media\/\d+\/[A-Za-z0-9_-]+\/fanbox\/%E4%BD%9C%E8%80%85\/a%201\.png$/
    )
    expect(out.postUrl).toBe('https://example.invalid/p/1')
  })
})
