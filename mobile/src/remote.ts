/**
 * Client for the PC's remote API (docs/spec/remote-api.md). Every request
 * carries the paired device's token; the Tailscale identity is added by the
 * PC side (the tsnet sidecar). Results' root-relative media URLs are turned
 * into absolute ones on the PC so <img>/<video> can load them directly.
 */
import type { IpcApi } from '@shared/ipc'
import type { DownloadSnapshot, PairResult, RemoteChannel, RemotePing } from '@shared/remote'

export interface Connection {
  /** The PC's origin, e.g. https://fc-downloader.example.ts.net */
  baseUrl: string
  token: string
}

export type FetchFn = (input: string, init?: RequestInit) => Promise<Response>

/** Error the PC returns to a Tailscale account other than its own (server.ts). */
const ACCOUNT_NOT_ALLOWED = 'account not allowed'

/** unauthorized: wrong/unpaired token; accountNotAllowed: this phone is on a
 *  different Tailscale account than the PC's; badCode: a pairing code that is wrong,
 *  used or expired (or too many attempts); network: the PC is unreachable;
 *  badRequest: the app sent something the PC refused; server: anything else. */
export type RemoteErrorKind =
  | 'unauthorized'
  | 'accountNotAllowed'
  | 'badCode'
  | 'network'
  | 'badRequest'
  | 'server'

export class RemoteError extends Error {
  constructor(
    readonly kind: RemoteErrorKind,
    readonly status: number,
    message: string
  ) {
    super(message)
  }
}

/**
 * The PC URL as an origin (`https://host`), or null when unusable. A bare host
 * gets https://. Plain http is accepted only for localhost (development).
 */
export function normalizeBaseUrl(input: string): string | null {
  const raw = input.trim()
  if (!raw) return null
  let u: URL
  try {
    u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`)
  } catch {
    return null
  }
  const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1'
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && local)) return null
  if (u.username || u.password) return null
  return u.origin
}

/** Prefix the API's root-relative media URLs (`/media/...`) with the PC's origin. */
export function absolutizeMedia<T>(value: T, base: string): T {
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') return v.startsWith('/media/') ? base + v : v
    if (Array.isArray(v)) return v.map(walk)
    if (v && typeof v === 'object') {
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]))
    }
    return v
  }
  return walk(value) as T
}

export class RemoteClient {
  constructor(
    readonly connection: Connection,
    private readonly fetchFn: FetchFn
  ) {}

  private async request(path: string, init: RequestInit = {}): Promise<unknown> {
    let res: Response
    try {
      res = await this.fetchFn(this.connection.baseUrl + path, {
        ...init,
        headers: { Authorization: `Bearer ${this.connection.token}`, ...(init.headers ?? {}) }
      })
    } catch (err) {
      throw new RemoteError('network', 0, err instanceof Error ? err.message : String(err))
    }
    let body: unknown = null
    try {
      body = await res.json()
    } catch {
      /* not JSON (e.g. a proxy error page) */
    }
    if (!res.ok) {
      const message = (body as { error?: unknown } | null)?.error
      const kind: RemoteErrorKind =
        message === ACCOUNT_NOT_ALLOWED
          ? 'accountNotAllowed'
          : res.status === 401
            ? 'unauthorized'
            : res.status === 400
              ? 'badRequest'
              : 'server'
      throw new RemoteError(
        kind,
        res.status,
        typeof message === 'string' ? message : res.statusText
      )
    }
    return body
  }

  ping(): Promise<RemotePing> {
    return this.request('/api/v1/ping') as Promise<RemotePing>
  }

  snapshot(): Promise<DownloadSnapshot> {
    return this.request('/api/v1/download/snapshot') as Promise<DownloadSnapshot>
  }

  async call<C extends RemoteChannel>(
    channel: C,
    ...args: IpcApi[C]['args']
  ): Promise<IpcApi[C]['result']> {
    const body = (await this.request(`/api/v1/call/${channel}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ args })
    })) as { result: unknown }
    return absolutizeMedia(body.result, this.connection.baseUrl) as IpcApi[C]['result']
  }
}

/**
 * Exchange a pairing code (from the PC's QR) for this phone's device token:
 * POST /api/v1/pair. The PC binds the token to the Tailscale account of this
 * request.
 */
export async function pairWithCode(
  baseUrl: string,
  code: string,
  fetchFn: FetchFn
): Promise<PairResult> {
  let res: Response
  try {
    res = await fetchFn(`${baseUrl}/api/v1/pair`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: code.trim() })
    })
  } catch (err) {
    throw new RemoteError('network', 0, err instanceof Error ? err.message : String(err))
  }
  const body = (await res.json().catch(() => null)) as Partial<PairResult> & { error?: string }
  if (!res.ok || !body || typeof body.token !== 'string') {
    const kind: RemoteErrorKind =
      body?.error === ACCOUNT_NOT_ALLOWED
        ? 'accountNotAllowed'
        : res.status === 403 || res.status === 429
          ? 'badCode'
          : res.status === 401
            ? 'unauthorized'
            : 'server'
    throw new RemoteError(kind, res.status, body?.error ?? res.statusText)
  }
  return { token: body.token, device: typeof body.device === 'string' ? body.device : '' }
}
