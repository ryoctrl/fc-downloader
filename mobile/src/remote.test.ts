import { describe, expect, it } from 'vitest'
import {
  absolutizeMedia,
  normalizeBaseUrl,
  pairWithCode,
  RemoteClient,
  RemoteError,
  type FetchFn
} from './remote'

const BASE = 'https://fc-downloader.example.ts.net'

describe('normalizeBaseUrl', () => {
  it('keeps only the https origin, adding https:// to a bare host', () => {
    expect(normalizeBaseUrl(' https://fc-downloader.example.ts.net/ ')).toBe(BASE)
    expect(normalizeBaseUrl('fc-downloader.example.ts.net')).toBe(BASE)
    expect(normalizeBaseUrl('https://fc-downloader.example.ts.net/some/path?x=1')).toBe(BASE)
  })

  it('allows plain http only for localhost (development)', () => {
    expect(normalizeBaseUrl('http://localhost:5174')).toBe('http://localhost:5174')
    expect(normalizeBaseUrl('http://127.0.0.1:47823')).toBe('http://127.0.0.1:47823')
    expect(normalizeBaseUrl('http://fc-downloader.example.ts.net')).toBeNull()
  })

  it('rejects empty, malformed, credentialed and non-web URLs', () => {
    for (const bad of [
      '',
      '   ',
      'https://',
      'ftp://example.ts.net',
      'https://user:pw@example.ts.net',
      'javascript:alert(1)'
    ]) {
      expect(normalizeBaseUrl(bad)).toBeNull()
    }
  })
})

describe('absolutizeMedia', () => {
  it('prefixes /media/ URLs anywhere in a result and leaves others alone', () => {
    const out = absolutizeMedia(
      [
        {
          coverUrl: '/media/1/s/a.jpg',
          postUrl: 'https://example.invalid/p',
          nested: { url: '/media/2/t/b.png' }
        }
      ],
      BASE
    )
    expect(out).toEqual([
      {
        coverUrl: `${BASE}/media/1/s/a.jpg`,
        postUrl: 'https://example.invalid/p',
        nested: { url: `${BASE}/media/2/t/b.png` }
      }
    ])
  })
})

function fakeFetch(
  status: number,
  body: unknown,
  seen: { url?: string; init?: RequestInit } = {}
): FetchFn {
  return async (url, init) => {
    seen.url = url
    seen.init = init
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' }
    })
  }
}

describe('RemoteClient', () => {
  it('sends the token and the arguments, and absolutizes media URLs in the result', async () => {
    const seen: { url?: string; init?: RequestInit } = {}
    const client = new RemoteClient(
      { baseUrl: BASE, token: 'tok' },
      fakeFetch(200, { result: [{ name: 'a.jpg', url: '/media/1/s/a.jpg' }] }, seen)
    )
    const files = await client.call('posts:files', 'fanbox/c/2026/01/p')
    expect(seen.url).toBe(`${BASE}/api/v1/call/posts:files`)
    expect((seen.init?.headers as Record<string, string>).Authorization).toBe('Bearer tok')
    expect(JSON.parse(String(seen.init?.body))).toEqual({ args: ['fanbox/c/2026/01/p'] })
    expect(files[0].url).toBe(`${BASE}/media/1/s/a.jpg`)
  })

  it('maps failures to error kinds the UI can explain', async () => {
    const kind = async (f: FetchFn): Promise<string> =>
      new RemoteClient({ baseUrl: BASE, token: 't' }, f).ping().then(
        () => 'ok',
        (e: RemoteError) => e.kind
      )
    expect(await kind(fakeFetch(401, { error: 'unauthorized' }))).toBe('unauthorized')
    expect(await kind(fakeFetch(400, { error: 'invalid path' }))).toBe('badRequest')
    expect(await kind(fakeFetch(502, 'bad gateway'))).toBe('server')
    expect(
      await kind(async () => {
        throw new TypeError('Failed to fetch')
      })
    ).toBe('network')
  })
})

describe('pairWithCode', () => {
  it('posts the code to /api/v1/pair and returns the token', async () => {
    const seen: { url?: string; init?: RequestInit } = {}
    const out = await pairWithCode(
      BASE,
      ' ABCD-EFGH-JKLM-NPQR ',
      fakeFetch(200, { token: 'tok', device: 'iPhone' }, seen)
    )
    expect(seen.url).toBe(`${BASE}/api/v1/pair`)
    expect(JSON.parse(String(seen.init?.body))).toEqual({ code: 'ABCD-EFGH-JKLM-NPQR' })
    expect(out).toEqual({ token: 'tok', device: 'iPhone' })
  })

  it('reports a wrong, used or expired code (and too many tries) as badCode', async () => {
    const kind = (status: number): Promise<string> =>
      pairWithCode(BASE, 'X', fakeFetch(status, { error: 'x' })).then(
        () => 'ok',
        (e: RemoteError) => e.kind
      )
    expect(await kind(403)).toBe('badCode')
    expect(await kind(429)).toBe('badCode')
    expect(await kind(401)).toBe('unauthorized')
    expect(await kind(500)).toBe('server')
  })
})

describe('another Tailscale account', () => {
  it('is reported as accountNotAllowed for calls and pairing', async () => {
    const f = fakeFetch(403, { error: 'account not allowed' })
    await expect(new RemoteClient({ baseUrl: BASE, token: 't' }, f).ping()).rejects.toMatchObject({
      kind: 'accountNotAllowed'
    })
    await expect(pairWithCode(BASE, 'X', f)).rejects.toMatchObject({ kind: 'accountNotAllowed' })
  })
})
