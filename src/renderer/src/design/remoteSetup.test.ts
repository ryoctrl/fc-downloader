import { describe, expect, it } from 'vitest'
import type { RemoteStatus, TailscaleState } from '@shared/remote'
import { remoteSetupSteps } from './remoteSetup'

const status = (running: boolean, state: TailscaleState): RemoteStatus => ({
  running,
  tailscale: { state }
})
const states = (enabled: boolean, s: RemoteStatus, devices: number): string[] =>
  remoteSetupSteps(enabled, s, devices).map((x) => `${x.key}:${x.state}`)

describe('remoteSetupSteps', () => {
  it('starts at turning remote access on', () => {
    expect(states(false, status(false, 'off'), 0)).toEqual([
      'enable:current',
      'approve:todo',
      'https:todo',
      'pair:todo'
    ])
  })

  it('moves to the browser approval, then HTTPS, then pairing', () => {
    expect(states(true, status(true, 'needsLogin'), 0)).toEqual([
      'enable:done',
      'approve:current',
      'https:todo',
      'pair:todo'
    ])
    expect(states(true, status(true, 'needsApproval'), 0)[1]).toBe('approve:current')
    expect(states(true, status(true, 'needsHttps'), 0)).toEqual([
      'enable:done',
      'approve:done',
      'https:current',
      'pair:todo'
    ])
    expect(states(true, status(true, 'running'), 0)).toEqual([
      'enable:done',
      'approve:done',
      'https:done',
      'pair:current'
    ])
    expect(states(true, status(true, 'running'), 1)).toEqual([
      'enable:done',
      'approve:done',
      'https:done',
      'pair:done'
    ])
  })

  it('keeps later steps waiting while an earlier one is not done', () => {
    // A paired phone doesn't count while remote access is off.
    expect(states(false, status(false, 'off'), 2)).toEqual([
      'enable:current',
      'approve:todo',
      'https:todo',
      'pair:todo'
    ])
    // Still starting the API: step 1 is the current one.
    expect(states(true, status(false, 'starting'), 0)[0]).toBe('enable:current')
  })
})
