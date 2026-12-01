import { describe, expect, it } from 'vitest'
import { parseSidecarLine, toTailscaleStatus, type SidecarStatus } from './tailscale-status'

const base: SidecarStatus = {
  type: 'status',
  state: 'Running',
  magicDNS: true,
  https: true,
  serving: false
}

describe('parseSidecarLine', () => {
  it('reads status lines and ignores anything else', () => {
    expect(parseSidecarLine('{"type":"status","state":"NeedsLogin"}')?.state).toBe('NeedsLogin')
    expect(parseSidecarLine('{"type":"log","message":"x"}')).toBeNull()
    expect(parseSidecarLine('not json')).toBeNull()
    expect(parseSidecarLine('{"type":"status"}')).toBeNull()
  })
})

describe('toTailscaleStatus', () => {
  it('asks for browser approval with the login URL', () => {
    expect(
      toTailscaleStatus({
        ...base,
        state: 'NeedsLogin',
        authURL: 'https://login.tailscale.com/a/abc123'
      })
    ).toEqual({ state: 'needsLogin', authURL: 'https://login.tailscale.com/a/abc123' })
  })

  it('never hands the UI a login URL outside tailscale.com over https', () => {
    for (const authURL of [
      'http://login.tailscale.com/a/x',
      'https://evil.example/a/x',
      'https://tailscale.com.evil.example/a',
      'javascript:alert(1)'
    ]) {
      expect(toTailscaleStatus({ ...base, state: 'NeedsLogin', authURL }).authURL).toBeUndefined()
    }
  })

  it('is running only once the HTTPS listener serves', () => {
    expect(
      toTailscaleStatus({ ...base, serving: true, dnsName: 'fc-downloader.example.ts.net' })
    ).toEqual({
      state: 'running',
      dnsName: 'fc-downloader.example.ts.net'
    })
    expect(toTailscaleStatus({ ...base, serving: false }).state).toBe('starting')
  })

  it('points out MagicDNS / HTTPS certificates that are off in the tailnet', () => {
    expect(toTailscaleStatus({ ...base, https: false }).state).toBe('needsHttps')
    expect(toTailscaleStatus({ ...base, magicDNS: false }).state).toBe('needsHttps')
  })

  it('maps admin approval, errors, and transitional states', () => {
    expect(toTailscaleStatus({ ...base, state: 'NeedsMachineAuth' }).state).toBe('needsApproval')
    expect(toTailscaleStatus({ ...base, state: 'Error', error: 'boom' })).toEqual({
      state: 'error',
      error: 'boom'
    })
    expect(toTailscaleStatus({ ...base, state: 'Starting' }).state).toBe('starting')
    expect(toTailscaleStatus({ ...base, state: 'NoState' }).state).toBe('starting')
  })

  it('passes on the owner login while running', () => {
    expect(
      toTailscaleStatus({
        ...base,
        serving: true,
        dnsName: 'fc.example.ts.net',
        owner: 'o@example.invalid'
      })
    ).toEqual({ state: 'running', dnsName: 'fc.example.ts.net', owner: 'o@example.invalid' })
    expect(
      toTailscaleStatus({ ...base, state: 'NeedsLogin', owner: 'o@example.invalid' }).owner
    ).toBeUndefined()
  })
})
