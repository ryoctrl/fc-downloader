/**
 * Turns the tsnet sidecar's status lines (sidecar/tsnet/main.go, `statusMsg`)
 * into the app's TailscaleStatus. Pure (unit-tested); tailscale.ts runs the
 * process.
 */
import type { TailscaleStatus } from '@shared/remote'

/** One stdout line from the sidecar. */
export interface SidecarStatus {
  type: 'status'
  /** Tailscale backend state: NeedsLogin, NeedsMachineAuth, Starting, Running, … */
  state: string
  authURL?: string
  dnsName?: string
  magicDNS?: boolean
  https?: boolean
  serving?: boolean
  /** Login that approved this device. */
  owner?: string
  error?: string
}

/** Parse one stdout line; null for anything that isn't a status message. */
export function parseSidecarLine(line: string): SidecarStatus | null {
  try {
    const v = JSON.parse(line) as Partial<SidecarStatus>
    return v && v.type === 'status' && typeof v.state === 'string' ? (v as SidecarStatus) : null
  } catch {
    return null
  }
}

/** Only hand the UI a real Tailscale login page to open. */
function safeAuthURL(u: string | undefined): string | undefined {
  if (!u) return undefined
  try {
    const url = new URL(u)
    return url.protocol === 'https:' && /(^|\.)tailscale\.com$/i.test(url.hostname)
      ? url.toString()
      : undefined
  } catch {
    return undefined
  }
}

export function toTailscaleStatus(s: SidecarStatus): TailscaleStatus {
  const status = statusFor(s)
  if (s.owner && s.state === 'Running') status.owner = s.owner
  return status
}

function statusFor(s: SidecarStatus): TailscaleStatus {
  switch (s.state) {
    case 'Error':
      return { state: 'error', error: s.error }
    case 'NeedsLogin':
      return { state: 'needsLogin', authURL: safeAuthURL(s.authURL) }
    case 'NeedsMachineAuth':
      return { state: 'needsApproval', dnsName: s.dnsName || undefined }
    case 'Running':
      if (s.serving) return { state: 'running', dnsName: s.dnsName || undefined }
      if (s.magicDNS === false || s.https === false) {
        return { state: 'needsHttps', dnsName: s.dnsName || undefined }
      }
      return { state: 'starting', dnsName: s.dnsName || undefined }
    default:
      return { state: 'starting' }
  }
}
