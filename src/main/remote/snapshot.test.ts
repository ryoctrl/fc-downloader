import { afterEach, describe, expect, it } from 'vitest'
import { emitMainEvent } from '@main/ipc/events'
import type { DownloadProgress } from '@shared/types'
import { createDownloadSnapshot, type SnapshotSource } from './snapshot'

const progress = (p: Partial<DownloadProgress>): DownloadProgress => ({
  total: 2,
  completed: 2,
  skipped: 0,
  failed: 0,
  inFlight: 0,
  postsCompleted: 1,
  postsTotal: 1,
  bytesDownloaded: 10,
  bytesTotal: 10,
  ...p
})

let snap: SnapshotSource | null = null
afterEach(() => snap?.dispose())

describe('download snapshot', () => {
  it('counts finished runs and remembers which service finished', () => {
    snap = createDownloadSnapshot(() => new Date('2026-01-01T00:00:00Z'))
    expect(snap.get()).toMatchObject({ done: null, doneService: null, doneCount: 0 })

    emitMainEvent('download:queue', { active: 'fanbox', queued: ['fantia'] })
    emitMainEvent('download:progress', progress({ completed: 1 }))
    emitMainEvent('download:done', progress({}))
    expect(snap.get()).toMatchObject({ doneService: 'fanbox', doneCount: 1 })

    emitMainEvent('download:queue', { active: 'fantia', queued: [] })
    emitMainEvent('download:done', progress({ canceled: true }))
    emitMainEvent('download:queue', { active: null, queued: [] })
    const s = snap.get()
    expect(s).toMatchObject({
      queue: { active: null, queued: [] },
      doneService: 'fantia',
      doneCount: 2,
      updatedAt: '2026-01-01T00:00:00.000Z'
    })
    expect(s.done?.canceled).toBe(true)
  })

  it('hands out copies', () => {
    snap = createDownloadSnapshot()
    emitMainEvent('download:queue', { active: 'cien', queued: [] })
    snap.get().queue.queued.push('fanbox')
    expect(snap.get().queue.queued).toEqual([])
  })
})
