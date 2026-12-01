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

/** Whether the remote API is running, and why not when it should be. */
export interface RemoteStatus {
  running: boolean
  /** Port it listens on (or tried to). */
  port?: number
  /** Why it isn't running although enabled: `portInUse` or `failed`. */
  error?: 'portInUse' | 'failed'
}
