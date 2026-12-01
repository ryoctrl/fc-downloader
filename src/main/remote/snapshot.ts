/**
 * The latest download state, kept from the push-event bus so a remote client
 * can poll it (`GET /api/v1/download/snapshot`) instead of holding a live
 * connection — phones suspend apps in the background anyway. No Electron.
 */
import type { DownloadSnapshot } from '@shared/remote'
import { onMainEvent } from '@main/ipc/events'

export type { DownloadSnapshot }

export interface SnapshotSource {
  get(): DownloadSnapshot
  dispose(): void
}

export function createDownloadSnapshot(now: () => Date = () => new Date()): SnapshotSource {
  const state: DownloadSnapshot = {
    queue: { active: null, queued: [] },
    progress: null,
    done: null,
    updatedAt: null
  }
  const off = onMainEvent((e) => {
    switch (e.event) {
      case 'download:queue':
        state.queue = e.payload
        break
      case 'download:progress':
        state.progress = e.payload
        break
      case 'download:done':
        state.done = e.payload
        break
      default:
        return
    }
    state.updatedAt = now().toISOString()
  })
  return {
    get: () => structuredClone(state),
    dispose: off
  }
}
