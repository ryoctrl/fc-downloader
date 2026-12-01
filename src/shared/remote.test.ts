import { describe, expect, it } from 'vitest'
import { buildPairLink, parsePairLink } from './remote'

describe('pairing link', () => {
  it('round-trips the PC URL and the code', () => {
    const link = buildPairLink('https://fc-downloader.example.ts.net', 'ABCD-EFGH-JKLM-NPQR')
    expect(link).toBe(
      'fcdl://pair?u=https%3A%2F%2Ffc-downloader.example.ts.net&c=ABCD-EFGH-JKLM-NPQR'
    )
    expect(parsePairLink(link)).toEqual({
      baseUrl: 'https://fc-downloader.example.ts.net',
      code: 'ABCD-EFGH-JKLM-NPQR'
    })
  })

  it('rejects other schemes, other actions and missing parts', () => {
    for (const bad of [
      'https://pair?u=x&c=y',
      'fcdl://open?u=x&c=y',
      'fcdl://pair?u=https%3A%2F%2Fx',
      'fcdl://pair?c=abc',
      'not a url'
    ]) {
      expect(parsePairLink(bad)).toBeNull()
    }
  })
})
