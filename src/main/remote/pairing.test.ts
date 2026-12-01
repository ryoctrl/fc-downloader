import { describe, expect, it } from 'vitest'
import { formatPairingCode, normalizePairingCode, PairingCodes } from './pairing'

describe('pairing codes', () => {
  it('issues readable 16-symbol codes and accepts them typed loosely', () => {
    const codes = new PairingCodes()
    const { code } = codes.create('iPhone')
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{4}(-[A-HJ-NP-Z2-9]{4}){3}$/)
    expect(codes.consume(` ${code.toLowerCase().replace(/-/g, ' ')} `)).toBe('iPhone')
  })

  it('works once only', () => {
    const codes = new PairingCodes()
    const { code } = codes.create('iPhone')
    expect(codes.consume(code)).toBe('iPhone')
    expect(codes.consume(code)).toBeNull()
  })

  it('expires after the TTL', () => {
    let now = 1_000
    const codes = new PairingCodes(() => now, 60_000)
    const { code, expiresAt } = codes.create('iPhone')
    expect(expiresAt).toBe(61_000)
    now = 61_000
    expect(codes.consume(code)).toBeNull()
  })

  it('can be withdrawn, and unknown codes are refused', () => {
    const codes = new PairingCodes()
    const { code } = codes.create('iPhone')
    codes.cancel(code)
    expect(codes.consume(code)).toBeNull()
    expect(codes.consume('AAAA-AAAA-AAAA-AAAA')).toBeNull()
    expect(codes.consume('short')).toBeNull()
  })

  it('keeps only the newest few unused codes', () => {
    const codes = new PairingCodes()
    const first = codes.create('a').code
    for (let i = 0; i < 5; i++) codes.create(`n${i}`)
    expect(codes.consume(first)).toBeNull()
  })

  it('normalizes and formats', () => {
    expect(normalizePairingCode('ab-cd 2345?')).toBe('ABCD2345')
    expect(formatPairingCode('ABCDEFGHJKLMNPQR')).toBe('ABCD-EFGH-JKLM-NPQR')
  })
})
