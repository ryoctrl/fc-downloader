import { describe, expect, it } from 'vitest'
import { createMediaSigner } from './sign'

const KEY = Buffer.alloc(32, 7)

function parts(url: string): [string, string, string] {
  const [expiry, sig, ...rest] = url.slice('/media/'.length).split('/')
  return [expiry, sig, rest.join('/')]
}

describe('media signer', () => {
  it('round-trips a path with spaces and non-ASCII names', () => {
    const s = createMediaSigner(KEY, () => 1_000)
    const rel = 'fanbox/作者 A/2026/01/post-1/画像 1.png'
    const url = s.url(rel)
    expect(url).toMatch(/^\/media\/\d+\/[A-Za-z0-9_-]+\//)
    expect(s.verify(...parts(url))).toBe(rel)
  })

  it('rejects an expired URL', () => {
    let now = 1_000
    const s = createMediaSigner(KEY, () => now, 60_000)
    const url = s.url('a/b.png')
    now += 60_001
    expect(s.verify(...parts(url))).toBeNull()
  })

  it('rejects a changed path, expiry or signature', () => {
    const s = createMediaSigner(KEY, () => 1_000)
    const [expiry, sig, rel] = parts(s.url('a/b.png'))
    expect(s.verify(expiry, sig, 'a/c.png')).toBeNull()
    expect(s.verify(String(Number(expiry) + 1), sig, rel)).toBeNull()
    expect(s.verify(expiry, sig.slice(0, -2) + 'AA', rel)).toBeNull()
    expect(s.verify('not-a-number', sig, rel)).toBeNull()
  })

  it('does not accept URLs signed with another key (e.g. a previous app run)', () => {
    const a = createMediaSigner(KEY, () => 1_000)
    const b = createMediaSigner(Buffer.alloc(32, 8), () => 1_000)
    expect(b.verify(...parts(a.url('a/b.png')))).toBeNull()
  })
})
