/**
 * One-time pairing codes for adding a phone (QR on the settings screen).
 * A code is valid for PAIRING_TTL_MS, can be used once, and lives only in
 * memory (an app restart voids it). Only its SHA-256 is kept. The phone sends
 * it to POST /api/v1/pair and gets its own device token back. No Electron.
 */
import { createHash, randomInt, timingSafeEqual } from 'node:crypto'
import { PAIRING_TTL_MS } from '@shared/remote'

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // no I/O/0/1 (easy to mistype)
/** 16 symbols from 32 = 80 bits; with the TTL, one use and the API's attempt
 *  limit, guessing is out of reach. */
const LENGTH = 16
/** Unused codes kept at once (older ones are dropped). */
const MAX_ACTIVE = 5

/** Uppercase and drop separators / spaces, keeping only code symbols. */
export function normalizePairingCode(input: string): string {
  return input
    .toUpperCase()
    .split('')
    .filter((ch) => ALPHABET.includes(ch))
    .join('')
}

/** ABCD-EFGH-JKLM-NPQR, for reading and typing. */
export function formatPairingCode(code: string): string {
  return normalizePairingCode(code).replace(/(.{4})(?=.)/g, '$1-')
}

function hash(code: string): Buffer {
  return createHash('sha256').update(normalizePairingCode(code), 'utf8').digest()
}

interface Pending {
  hash: Buffer
  name: string
  expiresAt: number
}

export class PairingCodes {
  private pending: Pending[] = []

  constructor(
    private readonly now: () => number = Date.now,
    private readonly ttlMs: number = PAIRING_TTL_MS
  ) {}

  /** A new code for a device to be called `name`. */
  create(name: string): { code: string; expiresAt: number } {
    this.prune()
    // randomInt draws each symbol uniformly (no modulo on random bytes).
    const code = Array.from({ length: LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')
    const expiresAt = this.now() + this.ttlMs
    this.pending.push({ hash: hash(code), name, expiresAt })
    while (this.pending.length > MAX_ACTIVE) this.pending.shift()
    return { code: formatPairingCode(code), expiresAt }
  }

  /** Withdraw a code (the settings panel was closed). */
  cancel(code: string): void {
    const h = hash(code)
    this.pending = this.pending.filter((p) => !p.hash.equals(h))
  }

  /** Use a code: the device name it was issued for, or null (unknown, used, expired). */
  consume(code: string): string | null {
    this.prune()
    if (normalizePairingCode(code).length !== LENGTH) return null
    const h = hash(code)
    const found = this.pending.find((p) => p.hash.length === h.length && timingSafeEqual(p.hash, h))
    if (!found) return null
    this.pending = this.pending.filter((p) => p !== found)
    return found.name
  }

  private prune(): void {
    const now = this.now()
    this.pending = this.pending.filter((p) => p.expiresAt > now)
  }
}
