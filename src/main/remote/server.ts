/**
 * The remote HTTP API, for the phone app over Tailscale. It listens on
 * 127.0.0.1 only; the tsnet sidecar (tailscale.ts, sidecar/tsnet) publishes it
 * to the user's tailnet over HTTPS and adds the caller's identity header (after
 * stripping any the client sent). Routes:
 *
 *   POST /api/v1/pair                  {"code"} from the QR -> {"token", "device"}
 *   GET  /api/v1/ping                  connection check
 *   GET  /api/v1/download/snapshot     latest download state (poll)
 *   POST /api/v1/call/<channel>        body {"args": [...]} -> {"result": ...}
 *   GET  /media/<expiry>/<sig>/<path>  a downloaded file (signed URL, Range, ?w=)
 *
 * /api requires a paired device's token (Authorization: Bearer) AND a matching
 * Tailscale login; /media requires a valid, unexpired signature handed out by
 * /api. Only REMOTE_CHANNELS are callable. No Electron imports (unit-tested).
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { IPC_CHANNELS } from '@shared/ipc'
import type { PairResult } from '@shared/remote'
import type { RemoteDeviceInfo } from './devices'
import { resolveRelative } from './paths'
import type { MediaSigner } from './sign'
import type { DownloadSnapshot } from './snapshot'
import {
  BadRequest,
  isRemoteChannel,
  prepareArgs,
  toRemoteResult,
  type RemoteApi
} from './translate'

export interface RemoteServerDeps {
  api: RemoteApi
  authenticate(token: string | undefined, login: string | undefined): RemoteDeviceInfo | null
  signer: MediaSigner
  getRoot(): string
  /** Serve a file already resolved under the root (see storage/serve-file.ts). */
  serveFile(absPath: string, range: string | null, thumbWidth: number): Promise<Response>
  snapshot(): DownloadSnapshot
  /** Exchange a pairing code (from the QR) for a new device token, bound to
   *  `login`. Null when the code is unknown, used or expired. */
  pair(code: string, login: string): PairResult | null
  /** Whether a Tailscale login may use the API at all (only the account that
   *  approved the app's Tailscale device). */
  isAllowedLogin(login: string): boolean
  version: string
  /** What this PC offers beyond the first API (`ping` lists them, so the
   *  phone uses a feature only when its PC has it). */
  features: readonly string[]
}

const MAX_BODY_BYTES = 256 * 1024
/** Failed pairing attempts allowed per minute (all callers together). */
const MAX_PAIR_FAILURES_PER_MIN = 20
const LOGIN_HEADER = 'tailscale-user-login'
/** Error for a Tailscale account other than the one that approved the device. */
export const ACCOUNT_NOT_ALLOWED = 'account not allowed'

/** Host names a legitimate request can carry: the loopback address it listens
 *  on, or the device's tailnet name when forwarded by the tsnet sidecar. */
export function isAllowedHost(host: string | undefined): boolean {
  if (!host) return false
  return (
    /^(127\.0\.0\.1|localhost|\[::1\])(:\d{1,5})?$/i.test(host) ||
    /^[a-z0-9-]+(\.[a-z0-9-]+)*\.ts\.net(:\d{1,5})?$/i.test(host)
  )
}

const BASE_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer'
}

function sendJson(
  res: ServerResponse,
  status: number,
  body: unknown,
  extra: Record<string, string> = {}
): void {
  const data = JSON.stringify(body)
  res.writeHead(status, {
    ...BASE_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': String(Buffer.byteLength(data)),
    'Cache-Control': 'no-store',
    ...extra
  })
  res.end(data)
}

function header(req: IncomingMessage, name: string): string | undefined {
  const v = req.headers[name]
  return typeof v === 'string' && v.length > 0 ? v : undefined
}

function bearer(req: IncomingMessage): string | undefined {
  const m = /^Bearer ([A-Za-z0-9_-]{16,128})$/.exec(header(req, 'authorization') ?? '')
  return m?.[1]
}

class TooLarge extends Error {}

async function readBody(req: IncomingMessage): Promise<string> {
  const declared = Number(req.headers['content-length'] ?? 0)
  if (declared > MAX_BODY_BYTES) throw new TooLarge()
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    size += (chunk as Buffer).length
    if (size > MAX_BODY_BYTES) throw new TooLarge()
    chunks.push(chunk as Buffer)
  }
  return Buffer.concat(chunks).toString('utf8')
}

async function pipeResponse(res: ServerResponse, r: Response, headOnly: boolean): Promise<void> {
  const headers: Record<string, string> = { ...BASE_HEADERS }
  r.headers.forEach((v, k) => {
    headers[k] = v
  })
  res.writeHead(r.status, headers)
  if (headOnly || !r.body) {
    res.end()
    await r.body?.cancel().catch(() => undefined)
    return
  }
  // A client that stops reading mid-video (seek, close) aborts the pipe; fine.
  await pipeline(Readable.fromWeb(r.body as Parameters<typeof Readable.fromWeb>[0]), res).catch(
    () => undefined
  )
}

async function handleMedia(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
  deps: RemoteServerDeps
): Promise<void> {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendJson(res, 405, { error: 'method not allowed' }, { Allow: 'GET, HEAD' })
    return
  }
  // Every legitimate request arrives through the tsnet sidecar, which adds this.
  const login = header(req, LOGIN_HEADER)
  if (!login) {
    sendJson(res, 401, { error: 'unauthorized' })
    return
  }
  if (!deps.isAllowedLogin(login)) {
    sendJson(res, 403, { error: ACCOUNT_NOT_ALLOWED })
    return
  }
  const parts = url.pathname.slice('/media/'.length).split('/')
  const rel =
    parts.length >= 3 ? deps.signer.verify(parts[0], parts[1], parts.slice(2).join('/')) : null
  if (rel === null) {
    sendJson(res, 403, { error: 'forbidden' })
    return
  }
  const abs = await resolveRelative(deps.getRoot(), rel)
  if (!abs) {
    sendJson(res, 404, { error: 'not found' })
    return
  }
  const w = parseInt(url.searchParams.get('w') ?? '', 10)
  const r = await deps.serveFile(
    abs,
    header(req, 'range') ?? null,
    Number.isFinite(w) && w > 0 ? Math.min(w, 4096) : 0
  )
  await pipeResponse(res, r, req.method === 'HEAD')
}

/** POST /api/v1/pair {"code"}: the only /api route without a device token. */
async function handlePair(
  req: IncomingMessage,
  res: ServerResponse,
  deps: RemoteServerDeps,
  failures: number[]
): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'method not allowed' }, { Allow: 'POST' })
    return
  }
  const login = header(req, LOGIN_HEADER)
  if (!login) {
    sendJson(res, 401, { error: 'unauthorized' })
    return
  }
  if (!deps.isAllowedLogin(login)) {
    sendJson(res, 403, { error: ACCOUNT_NOT_ALLOWED })
    return
  }
  const now = Date.now()
  while (failures.length && failures[0] < now - 60_000) failures.shift()
  if (failures.length >= MAX_PAIR_FAILURES_PER_MIN) {
    sendJson(res, 429, { error: 'too many attempts' }, { 'Retry-After': '60' })
    return
  }
  if (!/^application\/json\b/i.test(header(req, 'content-type') ?? '')) {
    sendJson(res, 415, { error: 'expected application/json' })
    return
  }
  let code: unknown
  try {
    code = (JSON.parse(await readBody(req)) as { code?: unknown }).code
  } catch (err) {
    sendJson(res, err instanceof TooLarge ? 413 : 400, { error: 'invalid request' })
    return
  }
  const result = typeof code === 'string' && code.length <= 64 ? deps.pair(code, login) : null
  if (!result) {
    failures.push(now)
    sendJson(res, 403, { error: 'invalid or expired code' })
    return
  }
  sendJson(res, 200, result)
}

async function handleApi(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
  deps: RemoteServerDeps,
  pairFailures: number[]
): Promise<void> {
  if (url.pathname === '/api/v1/pair') return handlePair(req, res, deps, pairFailures)
  const login = header(req, LOGIN_HEADER)
  if (login && !deps.isAllowedLogin(login)) {
    sendJson(res, 403, { error: ACCOUNT_NOT_ALLOWED })
    return
  }
  const device = deps.authenticate(bearer(req), login)
  if (!device) {
    sendJson(res, 401, { error: 'unauthorized' }, { 'WWW-Authenticate': 'Bearer' })
    return
  }
  const route = url.pathname.slice('/api/v1/'.length)

  if (route === 'ping' || route === 'download/snapshot') {
    if (req.method !== 'GET') {
      sendJson(res, 405, { error: 'method not allowed' }, { Allow: 'GET' })
      return
    }
    if (route === 'ping')
      sendJson(res, 200, {
        app: 'fc-downloader',
        version: deps.version,
        device: device.name,
        features: deps.features
      })
    else sendJson(res, 200, deps.snapshot())
    return
  }

  if (route.startsWith('call/')) {
    let channel: string
    try {
      channel = decodeURIComponent(route.slice('call/'.length))
    } catch {
      sendJson(res, 404, { error: 'not found' })
      return
    }
    if (!isRemoteChannel(channel)) {
      const known = (IPC_CHANNELS as readonly string[]).includes(channel)
      sendJson(res, known ? 403 : 404, { error: known ? 'not allowed remotely' : 'not found' })
      return
    }
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'method not allowed' }, { Allow: 'POST' })
      return
    }
    if (!/^application\/json\b/i.test(header(req, 'content-type') ?? '')) {
      sendJson(res, 415, { error: 'expected application/json' })
      return
    }
    let args: unknown[]
    try {
      const raw = await readBody(req)
      const parsed = raw ? (JSON.parse(raw) as { args?: unknown }) : {}
      const a = parsed && typeof parsed === 'object' ? (parsed.args ?? []) : null
      if (!Array.isArray(a)) throw new BadRequest('args must be an array')
      args = a
    } catch (err) {
      if (err instanceof TooLarge) sendJson(res, 413, { error: 'request too large' })
      else sendJson(res, 400, { error: err instanceof BadRequest ? err.message : 'invalid JSON' })
      return
    }
    const root = deps.getRoot()
    let prepared: unknown[]
    try {
      prepared = await prepareArgs(channel, args, root)
    } catch (err) {
      if (err instanceof BadRequest) {
        sendJson(res, 400, { error: err.message })
        return
      }
      throw err
    }
    const fn = deps.api[channel] as (...a: unknown[]) => Promise<unknown>
    const result = await fn(...prepared)
    sendJson(res, 200, { result: toRemoteResult(result, root, deps.signer) ?? null })
    return
  }

  sendJson(res, 404, { error: 'not found' })
}

async function handle(
  req: IncomingMessage,
  res: ServerResponse,
  deps: RemoteServerDeps,
  pairFailures: number[]
): Promise<void> {
  if (!isAllowedHost(header(req, 'host'))) {
    sendJson(res, 421, { error: 'misdirected request' })
    return
  }
  let url: URL
  try {
    url = new URL(req.url ?? '/', 'http://remote.invalid')
  } catch {
    sendJson(res, 400, { error: 'bad request' })
    return
  }
  if (url.pathname.startsWith('/media/')) return handleMedia(req, res, url, deps)
  if (url.pathname.startsWith('/api/v1/')) return handleApi(req, res, url, deps, pairFailures)
  sendJson(res, 404, { error: 'not found' })
}

export function createRemoteServer(deps: RemoteServerDeps): Server {
  const pairFailures: number[] = []
  const server = createServer((req, res) => {
    handle(req, res, deps, pairFailures).catch((err) => {
      console.error('[remote] request failed', err)
      if (!res.headersSent) sendJson(res, 500, { error: 'internal error' })
      else res.destroy()
    })
  })
  server.headersTimeout = 15_000
  server.requestTimeout = 30_000
  return server
}
