import { request as httpRequest, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { serveDownloadedFile } from '@main/storage/serve-file'
import { DeviceStore } from './devices'
import { PairingCodes } from './pairing'
import { createRemoteServer } from './server'
import { createMediaSigner } from './sign'
import type { RemoteApi } from './translate'

const LOGIN = 'someone@example.invalid'
const POST_REL = 'fanbox/creator-1/2026/01/post-1'
const BYTES = Buffer.from(Array.from({ length: 1000 }, (_, i) => i % 256))

let base: string
let root: string
let server: Server
let url: string
let token: string
let clock = 1_000_000
let store: DeviceStore
/** The Tailscale account that owns the app's device (null = not known yet). */
let owner: string | null = null
const pairing = new PairingCodes()
const calls: { channel: string; args: unknown[] }[] = []
const signer = createMediaSigner(undefined, () => clock)
const PREFS_STATE = {
  prefs: { image: true, video: false, file: true, skipDup: true },
  creatorSel: { fanbox: ['creator-1'] }
}

function fakeApi(): RemoteApi {
  const record =
    (channel: string, result: unknown) =>
    async (...args: unknown[]): Promise<never> => {
      calls.push({ channel, args })
      return result as never
    }
  return {
    'services:list': record('services:list', []),
    'services:checkAuth': record('services:checkAuth', true),
    'creators:list': record('creators:list', []),
    'creators:checkNew': record('creators:checkNew', []),
    'posts:list': record('posts:list', [
      { postId: 'post-1', dirPath: join(root, ...POST_REL.split('/')) }
    ]),
    'posts:files': record('posts:files', [
      { name: 'a.bin', url: `fcfile://fc/${POST_REL}/a.bin`, kind: 'file', sizeBytes: BYTES.length }
    ]),
    'viewer:tree': async () => {
      throw new Error('boom (internal detail)')
    },
    'favorites:list': record('favorites:list', ['fanbox/creator-1/post-1']),
    'favorites:set': record('favorites:set', ['fanbox/creator-1/post-1']),
    'downloadPrefs:get': record('downloadPrefs:get', PREFS_STATE),
    'downloadPrefs:set': record('downloadPrefs:set', PREFS_STATE),
    'downloadPrefs:setCreators': record('downloadPrefs:setCreators', PREFS_STATE),
    'download:start': record('download:start', undefined),
    'download:cancel': record('download:cancel', undefined),
    'download:status': record('download:status', [])
  } as RemoteApi
}

beforeAll(async () => {
  base = mkdtempSync(join(tmpdir(), 'fc-remote-'))
  root = join(base, 'root')
  mkdirSync(join(root, ...POST_REL.split('/')), { recursive: true })
  writeFileSync(join(root, ...POST_REL.split('/'), 'a.bin'), BYTES)
  mkdirSync(join(base, 'outside'))
  writeFileSync(join(base, 'outside', 'secret.txt'), 'secret')
  symlinkSync(join(base, 'outside'), join(root, 'escape'), 'junction')

  store = new DeviceStore(join(base, 'remote-devices.json'))
  token = store.create('phone').token
  server = createRemoteServer({
    api: fakeApi(),
    authenticate: (t, l) => store.authenticate(t, l),
    signer,
    getRoot: () => root,
    serveFile: (abs, range, w) => serveDownloadedFile(abs, range, w, async () => null),
    snapshot: () => ({
      queue: { active: 'fanbox', queued: [] },
      progress: null,
      done: null,
      doneService: null,
      doneCount: 0,
      updatedAt: null
    }),
    pair: (code, login) => {
      const name = pairing.consume(code)
      if (name === null) return null
      const { device, token: t } = store.create(name, login)
      return { token: t, device: device.name }
    },
    isAllowedLogin: (login) => !owner || owner.toLowerCase() === login.toLowerCase(),
    version: '0.0.0-test',
    features: ['downloadPrefs']
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

afterAll(async () => {
  await new Promise<void>((r) => server.close(() => r()))
  rmSync(base, { recursive: true, force: true })
})

const auth = (extra: Record<string, string> = {}): Record<string, string> => ({
  Authorization: `Bearer ${token}`,
  'Tailscale-User-Login': LOGIN,
  ...extra
})

function call(channel: string, args: unknown[], headers = auth()): Promise<Response> {
  return fetch(`${url}/api/v1/call/${channel}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({ args })
  })
}

describe('authentication', () => {
  it('requires both the device token and the Tailscale login', async () => {
    expect((await fetch(`${url}/api/v1/ping`)).status).toBe(401)
    expect(
      (await fetch(`${url}/api/v1/ping`, { headers: { Authorization: `Bearer ${token}` } })).status
    ).toBe(401)
    expect(
      (await fetch(`${url}/api/v1/ping`, { headers: { 'Tailscale-User-Login': LOGIN } })).status
    ).toBe(401)
    const ok = await fetch(`${url}/api/v1/ping`, { headers: auth() })
    expect(ok.status).toBe(200)
    expect(await ok.json()).toEqual({
      app: 'fc-downloader',
      version: '0.0.0-test',
      device: 'phone',
      features: ['downloadPrefs']
    })
    expect(ok.headers.get('cache-control')).toBe('no-store')
  })

  it('refuses the token from another Tailscale login once bound', async () => {
    const r = await fetch(`${url}/api/v1/ping`, {
      headers: auth({ 'Tailscale-User-Login': 'other@example.invalid' })
    })
    expect(r.status).toBe(401)
  })

  it('refuses an unexpected Host header (DNS rebinding)', async () => {
    const status = await new Promise<number>((resolve, reject) => {
      const req = httpRequest(
        `${url}/api/v1/ping`,
        { headers: { ...auth(), Host: 'attacker.example' } },
        (res) => {
          res.resume()
          resolve(res.statusCode ?? 0)
        }
      )
      req.on('error', reject)
      req.end()
    })
    expect(status).toBe(421)
  })
})

describe('calls', () => {
  it('rejects channels outside the remote allowlist', async () => {
    expect((await call('settings:get', [])).status).toBe(403)
    expect((await call('posts:deleteFile', ['x', 'y'])).status).toBe(403)
    expect((await call('nope:nothing', [])).status).toBe(404)
  })

  it('validates method, content type, JSON, args and size', async () => {
    expect((await fetch(`${url}/api/v1/call/posts:list`, { headers: auth() })).status).toBe(405)
    const post = (body: string, type = 'application/json'): Promise<Response> =>
      fetch(`${url}/api/v1/call/posts:list`, {
        method: 'POST',
        headers: { ...auth(), 'Content-Type': type },
        body
      })
    expect((await post('{"args":[]}', 'text/plain')).status).toBe(415)
    expect((await post('{oops')).status).toBe(400)
    expect((await post('{"args":"x"}')).status).toBe(400)
    expect((await post(JSON.stringify({ args: ['x'.repeat(300 * 1024)] }))).status).toBe(413)
    expect((await call('posts:list', ['unexpected'])).status).toBe(400)
  })

  it('takes root-relative paths in and hands the handler the path under the root', async () => {
    calls.length = 0
    const r = await call('posts:files', [POST_REL])
    expect(r.status).toBe(200)
    expect(calls[0].args[0]).toBe(join(root, ...POST_REL.split('/')))
    const { result } = (await r.json()) as { result: { url: string }[] }
    expect(result[0].url).toMatch(/^\/media\//)
  })

  it('refuses traversal and links that leave the root', async () => {
    expect((await call('posts:files', ['../outside'])).status).toBe(400)
    expect((await call('posts:files', ['escape'])).status).toBe(400)
    expect((await call('posts:files', [join(root, POST_REL)])).status).toBe(400)
  })

  it('returns root-relative paths, never absolute PC paths', async () => {
    const r = await call('posts:list', [])
    const { result } = (await r.json()) as { result: { dirPath: string }[] }
    expect(result[0].dirPath).toBe(POST_REL)
  })

  it('passes sanitized download options and rejects invalid ones', async () => {
    calls.length = 0
    const opts = {
      creatorIds: ['creator-1'],
      skipExisting: true,
      concurrency: 2,
      includeKinds: ['image'],
      junk: 1
    }
    expect((await call('download:start', ['fanbox', opts])).status).toBe(200)
    expect(calls[0].args).toEqual([
      'fanbox',
      { creatorIds: ['creator-1'], skipExisting: true, concurrency: 2, includeKinds: ['image'] }
    ])
    expect((await call('download:start', ['nope', opts])).status).toBe(400)
    expect((await call('download:start', ['fanbox', { ...opts, concurrency: 100 }])).status).toBe(
      400
    )
  })

  it('reads and sets favorites, rejecting malformed keys', async () => {
    calls.length = 0
    const list = await call('favorites:list', [])
    expect(((await list.json()) as { result: string[] }).result).toEqual([
      'fanbox/creator-1/post-1'
    ])
    expect((await call('favorites:set', ['fanbox/creator-1/post-1', false])).status).toBe(200)
    expect(calls.at(-1)).toEqual({
      channel: 'favorites:set',
      args: ['fanbox/creator-1/post-1', false]
    })
    expect((await call('favorites:set', ['../x', true])).status).toBe(400)
    expect((await call('favorites:import', [['fanbox/creator-1/post-1']])).status).toBe(403)
  })

  it('reads and sets the download choices, rejecting malformed ones', async () => {
    calls.length = 0
    const got = await call('downloadPrefs:get', [])
    expect(((await got.json()) as { result: unknown }).result).toEqual(PREFS_STATE)
    const period = { mode: 'recent', days: 7, from: '', to: '' }
    expect((await call('downloadPrefs:set', [{ video: false, period }])).status).toBe(200)
    expect(calls.at(-1)).toEqual({ channel: 'downloadPrefs:set', args: [{ video: false, period }] })
    expect(
      (await call('downloadPrefs:setCreators', ['fanbox', ['creator-1', 'creator-1']])).status
    ).toBe(200)
    expect(calls.at(-1)).toEqual({
      channel: 'downloadPrefs:setCreators',
      args: ['fanbox', ['creator-1']]
    })
    const bad: unknown[][] = [
      [{ video: 'no' }],
      [{ unknownKey: true }],
      [{ period: { mode: 'recent', days: 0, from: '', to: '' } }],
      [{ period: { mode: 'range', days: 30, from: '2026/01/01', to: '' } }],
      [null]
    ]
    for (const args of bad) expect((await call('downloadPrefs:set', args)).status).toBe(400)
    expect((await call('downloadPrefs:setCreators', ['nope', []])).status).toBe(400)
    expect((await call('downloadPrefs:setCreators', ['fanbox', ['../x']])).status).toBe(400)
    expect((await call('downloadPrefs:setCreators', ['fanbox', null])).status).toBe(400)
    expect((await call('downloadPrefs:import', [{}, {}])).status).toBe(403)
  })

  it('hides internal error details', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const r = await call('viewer:tree', [])
    expect(r.status).toBe(500)
    expect(await r.text()).not.toContain('boom')
    vi.restoreAllMocks()
  })

  it('serves the download snapshot', async () => {
    const r = await fetch(`${url}/api/v1/download/snapshot`, { headers: auth() })
    expect(((await r.json()) as { queue: { active: string } }).queue.active).toBe('fanbox')
  })
})

describe('media', () => {
  async function mediaUrl(): Promise<string> {
    const r = await call('posts:files', [POST_REL])
    const { result } = (await r.json()) as { result: { url: string }[] }
    return `${url}${result[0].url}`
  }

  it('serves a signed file, with Range support', async () => {
    const u = await mediaUrl()
    const full = await fetch(u, { headers: { 'Tailscale-User-Login': LOGIN } })
    expect(full.status).toBe(200)
    expect(Buffer.from(await full.arrayBuffer()).equals(BYTES)).toBe(true)
    const part = await fetch(u, {
      headers: { 'Tailscale-User-Login': LOGIN, Range: 'bytes=10-19' }
    })
    expect(part.status).toBe(206)
    expect(part.headers.get('content-range')).toBe(`bytes 10-19/${BYTES.length}`)
    expect(Buffer.from(await part.arrayBuffer()).equals(BYTES.subarray(10, 20))).toBe(true)
    // The UI appends ?w=<width>; the signature in the path still holds.
    expect((await fetch(`${u}?w=200`, { headers: { 'Tailscale-User-Login': LOGIN } })).status).toBe(
      200
    )
  })

  it('requires the Tailscale login header and a valid signature', async () => {
    const u = await mediaUrl()
    expect((await fetch(u)).status).toBe(401)
    const tampered = u.replace(/a\.bin$/, 'b.bin')
    expect((await fetch(tampered, { headers: { 'Tailscale-User-Login': LOGIN } })).status).toBe(403)
  })

  it('refuses an expired URL', async () => {
    const u = await mediaUrl()
    clock += 11 * 60_000
    try {
      expect((await fetch(u, { headers: { 'Tailscale-User-Login': LOGIN } })).status).toBe(403)
    } finally {
      clock -= 11 * 60_000
    }
  })

  it('refuses a signed path that leaves the root through a link', async () => {
    const u = `${url}${signer.url('escape/secret.txt')}`
    expect((await fetch(u, { headers: { 'Tailscale-User-Login': LOGIN } })).status).toBe(404)
  })
})

describe('pairing', () => {
  const pair = (
    code: unknown,
    headers: Record<string, string> = { 'Tailscale-User-Login': LOGIN }
  ): Promise<Response> =>
    fetch(`${url}/api/v1/pair`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({ code })
    })

  it('exchanges a code once for a device token bound to the caller', async () => {
    const { code } = pairing.create('new-phone')
    const r = await pair(code)
    expect(r.status).toBe(200)
    const body = (await r.json()) as { token: string; device: string }
    expect(body.device).toBe('new-phone')
    const ping = await fetch(`${url}/api/v1/ping`, {
      headers: { Authorization: `Bearer ${body.token}`, 'Tailscale-User-Login': LOGIN }
    })
    expect(ping.status).toBe(200)
    // Bound at pairing: another login can't use it, even first.
    const other = await fetch(`${url}/api/v1/ping`, {
      headers: {
        Authorization: `Bearer ${body.token}`,
        'Tailscale-User-Login': 'other@example.invalid'
      }
    })
    expect(other.status).toBe(401)
    expect((await pair(code)).status).toBe(403)
  })

  it('needs the Tailscale login, POST and JSON', async () => {
    const { code } = pairing.create('x')
    expect((await pair(code, {})).status).toBe(401)
    expect(
      (await fetch(`${url}/api/v1/pair`, { headers: { 'Tailscale-User-Login': LOGIN } })).status
    ).toBe(405)
    expect((await pair(123)).status).toBe(403)
  })

  it('limits failed attempts', async () => {
    let last = 0
    for (let i = 0; i < 25; i++) last = (await pair('AAAA-AAAA-AAAA-AAAA')).status
    expect(last).toBe(429)
  })
})

describe('owner account only', () => {
  it('refuses every route to another Tailscale account once the owner is known', async () => {
    const files = (await (await call('posts:files', [POST_REL])).json()) as {
      result: { url: string }[]
    }
    const media = `${url}${files.result[0].url}`
    owner = 'owner@example.invalid'
    try {
      const ping = await fetch(`${url}/api/v1/ping`, { headers: auth() })
      expect(ping.status).toBe(403)
      expect(await ping.json()).toEqual({ error: 'account not allowed' })
      const { code } = pairing.create('x')
      const pair = await fetch(`${url}/api/v1/pair`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Tailscale-User-Login': LOGIN },
        body: JSON.stringify({ code })
      })
      expect(pair.status).toBe(403)
      expect((await fetch(media, { headers: { 'Tailscale-User-Login': LOGIN } })).status).toBe(403)
    } finally {
      owner = null
    }
  })

  it('lets the owner through, ignoring letter case', async () => {
    owner = LOGIN.toUpperCase()
    try {
      expect((await fetch(`${url}/api/v1/ping`, { headers: auth() })).status).toBe(200)
    } finally {
      owner = null
    }
  })
})
