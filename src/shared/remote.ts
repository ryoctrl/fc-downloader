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

/** The command the user runs once on the PC to publish the API to their tailnet. */
export function tailscaleServeCommand(port: number): string {
  return `tailscale serve --bg --https=443 http://127.0.0.1:${port}`
}

/** Whether the remote API is running, and why not when it should be. */
export interface RemoteStatus {
  running: boolean
  /** Port it listens on (or tried to). */
  port?: number
  /** Why it isn't running although enabled: `portInUse` or `failed`. */
  error?: 'portInUse' | 'failed'
}
