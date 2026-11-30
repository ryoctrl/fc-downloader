/**
 * What the remote API may call, and the translation between remote callers and
 * the main API: argument validation (remote input is untrusted), root-relative
 * paths in and out, and `fcfile://` URLs swapped for signed `/media/...` URLs.
 * No Electron imports.
 */
import type { MainApi } from '@main/ipc/handlers'
import { isSafeCreatorId } from '@shared/creatorUrl'
import type { DownloadOptions, PostFileKind, ServiceId } from '@shared/types'
import { resolveRelative, toRelative } from './paths'
import type { MediaSigner } from './sign'

/**
 * Channels callable remotely: browsing the library and starting / stopping /
 * watching downloads. Nothing that deletes, extracts, changes settings or
 * creators, opens OS dialogs/shells, or returns secrets (`settings:get` carries
 * zip passwords) is listed.
 */
export const REMOTE_CHANNELS = [
  'services:list',
  'services:checkAuth',
  'creators:list',
  'creators:checkNew',
  'posts:list',
  'posts:files',
  'viewer:tree',
  'download:start',
  'download:cancel',
  'download:status'
] as const

export type RemoteChannel = (typeof REMOTE_CHANNELS)[number]
export type RemoteApi = Pick<MainApi, RemoteChannel>

export function isRemoteChannel(channel: string): channel is RemoteChannel {
  return (REMOTE_CHANNELS as readonly string[]).includes(channel)
}

/** Invalid remote input; reported as HTTP 400 with this message. */
export class BadRequest extends Error {}

const SERVICE_IDS = ['fantia', 'fanbox', 'patreon', 'cien'] as const satisfies readonly ServiceId[]
type AssertTrue<T extends true> = T
/** Compile-time check: every ServiceId is accepted remotely. */
export type RemoteServiceIdsComplete = AssertTrue<
  [Exclude<ServiceId, (typeof SERVICE_IDS)[number]>] extends [never] ? true : false
>

const KINDS: readonly PostFileKind[] = ['image', 'video', 'audio', 'file', 'thumbnail']
const MAX_CONCURRENCY = 8
const MAX_CREATORS = 5000

function serviceId(v: unknown): ServiceId {
  if (typeof v === 'string' && (SERVICE_IDS as readonly string[]).includes(v)) return v as ServiceId
  throw new BadRequest('unknown service')
}

function isoDate(v: unknown): string | undefined {
  if (v === undefined) return undefined
  if (typeof v === 'string' && v.length <= 40 && !Number.isNaN(Date.parse(v))) return v
  throw new BadRequest('invalid period')
}

/** Rebuild DownloadOptions from known fields only, each validated. */
export function sanitizeDownloadOptions(v: unknown): DownloadOptions {
  if (!v || typeof v !== 'object') throw new BadRequest('invalid options')
  const o = v as Record<string, unknown>
  if (
    !Array.isArray(o.creatorIds) ||
    o.creatorIds.length > MAX_CREATORS ||
    !o.creatorIds.every(isSafeCreatorId)
  ) {
    throw new BadRequest('invalid creatorIds')
  }
  if (typeof o.skipExisting !== 'boolean') throw new BadRequest('invalid skipExisting')
  if (
    typeof o.concurrency !== 'number' ||
    !Number.isInteger(o.concurrency) ||
    o.concurrency < 1 ||
    o.concurrency > MAX_CONCURRENCY
  ) {
    throw new BadRequest('invalid concurrency')
  }
  if (
    !Array.isArray(o.includeKinds) ||
    !o.includeKinds.every((k) => KINDS.includes(k as PostFileKind))
  ) {
    throw new BadRequest('invalid includeKinds')
  }
  if (o.sinceLastSync !== undefined && typeof o.sinceLastSync !== 'boolean') {
    throw new BadRequest('invalid sinceLastSync')
  }
  const out: DownloadOptions = {
    creatorIds: [...(o.creatorIds as string[])],
    skipExisting: o.skipExisting,
    concurrency: o.concurrency,
    includeKinds: [...new Set(o.includeKinds as PostFileKind[])]
  }
  if (o.period !== undefined) {
    if (!o.period || typeof o.period !== 'object') throw new BadRequest('invalid period')
    const p = o.period as Record<string, unknown>
    const from = isoDate(p.from)
    const to = isoDate(p.to)
    out.period = {}
    if (from) out.period.from = from
    if (to) out.period.to = to
  }
  if (o.sinceLastSync !== undefined) out.sinceLastSync = o.sinceLastSync
  return out
}

function arity(args: unknown[], n: number): void {
  if (args.length !== n) throw new BadRequest(`expected ${n} argument(s)`)
}

/** Validate remote arguments and convert them to what the main API expects
 *  (root-relative paths become absolute ones under the root). */
export async function prepareArgs(
  channel: RemoteChannel,
  args: unknown[],
  root: string
): Promise<unknown[]> {
  switch (channel) {
    case 'services:list':
    case 'posts:list':
    case 'viewer:tree':
    case 'download:cancel':
    case 'download:status':
      arity(args, 0)
      return []
    case 'services:checkAuth':
    case 'creators:list':
    case 'creators:checkNew':
      arity(args, 1)
      return [serviceId(args[0])]
    case 'posts:files': {
      arity(args, 1)
      const dir = await resolveRelative(root, args[0])
      if (!dir) throw new BadRequest('invalid path')
      return [dir]
    }
    case 'download:start':
      arity(args, 2)
      return [serviceId(args[0]), sanitizeDownloadOptions(args[1])]
  }
}

/** Keys whose string values are absolute paths on this PC. */
const PATH_KEYS = new Set(['dirPath', 'path', 'extractedDir'])
const FCFILE_PREFIX = 'fcfile://fc/'

/**
 * Make a result safe and usable remotely: absolute paths become root-relative
 * (dropped when outside the root) and `fcfile://` URLs become signed media
 * URLs (root-relative URL paths; the client prefixes its PC's base URL).
 */
export function toRemoteResult(value: unknown, root: string, signer: MediaSigner): unknown {
  if (typeof value === 'string') {
    if (!value.startsWith(FCFILE_PREFIX)) return value
    try {
      const rel = value
        .slice(FCFILE_PREFIX.length)
        .split(/[?#]/)[0]
        .split('/')
        .filter(Boolean)
        .map(decodeURIComponent)
        .join('/')
      return signer.url(rel)
    } catch {
      return undefined
    }
  }
  if (Array.isArray(value)) return value.map((v) => toRemoteResult(v, root, signer))
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value)) {
      if (PATH_KEYS.has(k) && typeof v === 'string') {
        const rel = toRelative(root, v)
        if (rel !== null) out[k] = rel
        continue
      }
      const t = toRemoteResult(v, root, signer)
      if (t !== undefined) out[k] = t
    }
    return out
  }
  return value
}
