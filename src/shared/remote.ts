/**
 * Remote access (phone app over Tailscale) settings shared by main and UI.
 * No Node/Electron/DOM imports.
 */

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
