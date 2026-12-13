/**
 * Remote access (phone app over Tailscale): settings, status and the remote
 * API's contract, shared by main, the desktop UI and the phone app.
 * No Node/Electron/DOM imports.
 */
import type { IpcEvents } from './ipc'
import type { DownloadProgress, ServiceId } from './types'

/** Persisted under `AppSettings.remoteAccess`. Absent = off. */
export interface RemoteAccessSettings {
  enabled: boolean
  /** Local port the API listens on (127.0.0.1 only). */
  port: number
}

export const DEFAULT_REMOTE_PORT = 47823

/** Unprivileged TCP port. */
export function isValidRemotePort(port: unknown): port is number {
  return typeof port === 'number' && Number.isInteger(port) && port >= 1024 && port <= 65535
}

/** A paired device as shown to the user (never includes its token). */
export interface RemoteDeviceInfo {
  id: string
  name: string
  createdAt: string
  /** Tailscale login bound on the device's first use; absent until then. */
  login?: string
  lastUsedAt?: string
}

/** Result of pairing a device: the token is shown to the user exactly once. */
export interface RemoteDevicePairing {
  device: RemoteDeviceInfo
  token: string
}

/** The device name the app joins the tailnet with (Tailscale may add a suffix
 *  if it's taken). Generic on purpose: it ends up in public certificate logs. */
export const TAILSCALE_HOSTNAME = 'fc-downloader'

/** Where to turn on MagicDNS and HTTPS certificates for the tailnet. */
export const TAILSCALE_ADMIN_DNS_URL = 'https://login.tailscale.com/admin/dns'

/**
 * State of the app's own Tailscale device (the tsnet sidecar):
 * - off: remote access disabled
 * - unavailable: the sidecar binary is missing from this build
 * - starting: connecting / bringing up HTTPS
 * - needsLogin: approve the device in the browser (`authURL`)
 * - needsApproval: a tailnet admin must approve the device (device approval on)
 * - needsHttps: MagicDNS / HTTPS certificates are off in the tailnet
 * - running: reachable at https://<dnsName> from the tailnet
 * - error: the sidecar keeps failing (`error`)
 */
export type TailscaleState =
  | 'off'
  | 'unavailable'
  | 'starting'
  | 'needsLogin'
  | 'needsApproval'
  | 'needsHttps'
  | 'running'
  | 'error'

export interface TailscaleStatus {
  state: TailscaleState
  /** Browser URL that approves this device (needsLogin). */
  authURL?: string
  /** This device's MagicDNS name, e.g. fc-downloader.example.ts.net. */
  dnsName?: string
  /** The Tailscale login that approved this device: only that account's
   *  devices may use the remote API. */
  owner?: string
  error?: string
}

/** Whether the remote API is running, and why not when it should be. */
export interface RemoteStatus {
  running: boolean
  /** Port it listens on (or tried to). */
  port?: number
  /** Why it isn't running although enabled: `portInUse` or `failed`. */
  error?: 'portInUse' | 'failed'
  /** The app's Tailscale device. */
  tailscale: TailscaleStatus
}

/**
 * Channels callable through the remote API (POST /api/v1/call/<channel>):
 * browsing the library, marking favorites, the download form's choices (file
 * kinds, skip, period, checked creators: the same ones the desktop's download
 * panel saves), and starting / stopping / watching downloads. Nothing that
 * deletes files, extracts, changes other settings or the creators themselves,
 * opens OS dialogs or shells, or returns secrets (`settings:get` carries zip
 * passwords) is listed. See docs/spec/remote-api.md.
 */
export const REMOTE_CHANNELS = [
  'services:list',
  'services:checkAuth',
  'creators:list',
  'creators:checkNew',
  'posts:list',
  'posts:files',
  'viewer:tree',
  'favorites:list',
  'favorites:set',
  'downloadPrefs:get',
  'downloadPrefs:set',
  'downloadPrefs:setCreators',
  'download:start',
  'download:cancel',
  'download:status'
] as const

export type RemoteChannel = (typeof REMOTE_CHANNELS)[number]

/** GET /api/v1/download/snapshot: the latest download state (polled). */
export interface DownloadSnapshot {
  /** Running service and the ones waiting after it. */
  queue: IpcEvents['download:queue']
  /** Progress of the running (or last) run. */
  progress: DownloadProgress | null
  /** Final progress of the last finished run (`canceled` when stopped). */
  done: DownloadProgress | null
  /** The service of the last finished run. */
  doneService: ServiceId | null
  /** How many runs have finished since the PC app started: a change tells the
   *  phone that another run finished (its "finished" notification). */
  doneCount: number
  /** When any of the above last changed (ISO), null before the first event. */
  updatedAt: string | null
}

/** GET /api/v1/ping. */
export interface RemotePing {
  app: 'fc-downloader'
  version: string
  /** Name of the paired device the token belongs to. */
  device: string
}

/** How long a pairing code (shown as a QR on the PC) stays valid. */
export const PAIRING_TTL_MS = 5 * 60_000

/**
 * The pairing link a QR carries: `fcdl://pair?u=<PC URL>&c=<pairing code>`.
 * The phone app opens it from its own scanner or from the iPhone camera (the
 * app registers the `fcdl` scheme) and exchanges the code for a device token
 * (POST /api/v1/pair).
 */
export function buildPairLink(baseUrl: string, code: string): string {
  return `fcdl://pair?u=${encodeURIComponent(baseUrl)}&c=${encodeURIComponent(code)}`
}

/** The PC URL and pairing code in a pairing link, or null if it isn't one. */
export function parsePairLink(link: string): { baseUrl: string; code: string } | null {
  let url: URL
  try {
    url = new URL(link.trim())
  } catch {
    return null
  }
  if (url.protocol !== 'fcdl:' || url.hostname !== 'pair') return null
  const baseUrl = url.searchParams.get('u') ?? ''
  const code = url.searchParams.get('c') ?? ''
  return baseUrl && code ? { baseUrl, code } : null
}

/** A pairing started on the PC (settings screen). */
export interface RemotePairing {
  /** The code to type when the QR can't be used (e.g. ABCD-EFGH-JKLM-NPQR). */
  code: string
  expiresAt: string
  /** The QR payload; null until the app's Tailscale device is connected (no URL yet). */
  link: string | null
}

/** POST /api/v1/pair response. */
export interface PairResult {
  /** The paired device's token (the phone keeps it; never shown to the user). */
  token: string
  /** The device name chosen on the PC. */
  device: string
}
