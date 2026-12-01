/**
 * Paired devices for the remote API. Each device gets a random token shown to
 * the user once; only its SHA-256 hash is stored. A request is accepted when
 * its token matches a device AND the Tailscale login (the `Tailscale-User-Login`
 * header set by the tsnet sidecar from WhoIs) matches the one bound to that device —
 * bound on the device's first use, and shown in Settings so the user can check
 * it. Persisted as JSON next to settings.json. No Electron imports.
 */
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import type { RemoteDeviceInfo, RemoteDevicePairing } from '@shared/remote'

export type { RemoteDeviceInfo }

interface StoredDevice extends RemoteDeviceInfo {
  tokenHash: string
}

const MAX_NAME = 60
/** Persist `lastUsedAt` at most this often per device (not on every request). */
const LAST_USED_WRITE_MS = 60_000

function hashToken(token: string): Buffer {
  return createHash('sha256').update(token, 'utf8').digest()
}

function info(d: StoredDevice): RemoteDeviceInfo {
  const out: RemoteDeviceInfo = { id: d.id, name: d.name, createdAt: d.createdAt }
  if (d.login !== undefined) out.login = d.login
  if (d.lastUsedAt !== undefined) out.lastUsedAt = d.lastUsedAt
  return out
}

export class DeviceStore {
  private devices: StoredDevice[] = []

  constructor(
    private readonly filePath: string,
    private readonly now: () => Date = () => new Date()
  ) {
    if (existsSync(filePath)) {
      try {
        const parsed = JSON.parse(readFileSync(filePath, 'utf-8')) as { devices?: StoredDevice[] }
        this.devices = Array.isArray(parsed.devices) ? parsed.devices.filter(isStoredDevice) : []
      } catch {
        this.devices = []
      }
    }
  }

  list(): RemoteDeviceInfo[] {
    return this.devices.map(info)
  }

  /** Pair a new device. The returned token is the only copy (handed to the
   *  phone by POST /api/v1/pair; never shown). `login` binds it right away. */
  create(name: string, login?: string): RemoteDevicePairing {
    const clean = name.trim().slice(0, MAX_NAME) || 'device'
    const token = randomBytes(32).toString('base64url')
    const device: StoredDevice = {
      id: randomUUID(),
      name: clean,
      createdAt: this.now().toISOString(),
      tokenHash: hashToken(token).toString('hex')
    }
    // Paired through a QR code: bind the Tailscale login of that request now.
    if (login) device.login = login
    this.devices.push(device)
    this.persist()
    return { device: info(device), token }
  }

  /** Revoke (delete) a paired device. Returns whether it existed. */
  revoke(id: string): boolean {
    const before = this.devices.length
    this.devices = this.devices.filter((d) => d.id !== id)
    if (this.devices.length === before) return false
    this.persist()
    return true
  }

  /**
   * The device a request belongs to, or null. Requires both a known token and
   * a Tailscale login; the first successful use binds the login to the device
   * and later uses must present the same login.
   */
  authenticate(token: string | undefined, login: string | undefined): RemoteDeviceInfo | null {
    if (!token || !login) return null
    const presented = hashToken(token)
    let match: StoredDevice | null = null
    // Compare against every device (constant time per comparison).
    for (const d of this.devices) {
      const stored = Buffer.from(d.tokenHash, 'hex')
      if (stored.length === presented.length && timingSafeEqual(stored, presented)) match = d
    }
    if (!match) return null
    if (match.login && match.login !== login) return null
    const now = this.now()
    let dirty = false
    if (!match.login) {
      match.login = login
      dirty = true
    }
    const last = match.lastUsedAt ? Date.parse(match.lastUsedAt) : 0
    if (now.getTime() - last >= LAST_USED_WRITE_MS) {
      match.lastUsedAt = now.toISOString()
      dirty = true
    }
    if (dirty) this.persist()
    return info(match)
  }

  private persist(): void {
    writeFileSync(this.filePath, JSON.stringify({ devices: this.devices }, null, 2), 'utf-8')
  }
}

function isStoredDevice(v: unknown): v is StoredDevice {
  if (!v || typeof v !== 'object') return false
  const d = v as Record<string, unknown>
  return (
    typeof d.id === 'string' &&
    typeof d.name === 'string' &&
    typeof d.createdAt === 'string' &&
    typeof d.tokenHash === 'string' &&
    /^[0-9a-f]{64}$/.test(d.tokenHash) &&
    (d.login === undefined || typeof d.login === 'string')
  )
}
