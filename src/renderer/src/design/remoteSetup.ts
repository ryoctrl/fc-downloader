/* The phone setup steps shown in Settings ("use from your phone"), in order:
 * turn remote access on → approve the device in the browser → HTTPS in the
 * tailnet → pair a phone. Pure (unit-tested). */
import type { RemoteStatus } from '@shared/remote'

export type SetupStepKey = 'enable' | 'approve' | 'https' | 'pair'
export type SetupStepState = 'done' | 'current' | 'todo'

export interface SetupStep {
  key: SetupStepKey
  state: SetupStepState
}

/** Each step's state: done ones, then the first one not done (current), then todo. */
export function remoteSetupSteps(
  enabled: boolean,
  status: RemoteStatus,
  deviceCount: number
): SetupStep[] {
  const ts = status.tailscale.state
  const done: Record<SetupStepKey, boolean> = {
    enable: enabled && status.running,
    // Past the browser approval (and any admin approval of the device).
    approve: enabled && (ts === 'needsHttps' || ts === 'running'),
    https: enabled && ts === 'running',
    pair: deviceCount > 0
  }
  const order: SetupStepKey[] = ['enable', 'approve', 'https', 'pair']
  let currentSeen = false
  return order.map((key) => {
    if (done[key] && !currentSeen) return { key, state: 'done' }
    if (!currentSeen) {
      currentSeen = true
      return { key, state: 'current' }
    }
    return { key, state: 'todo' }
  })
}
