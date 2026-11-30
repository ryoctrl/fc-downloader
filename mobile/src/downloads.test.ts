import { describe, expect, it } from 'vitest'
import type { DownloadSnapshot } from '@shared/remote'
import type { DownloadProgress } from '@shared/types'
import { buildOptions, DEFAULT_PREFS, progressView } from './downloads'

const progress = (over: Partial<DownloadProgress>): DownloadProgress => ({
  total: 10,
  completed: 4,
  skipped: 2,
  failed: 0,
  inFlight: 1,
  postsCompleted: 3,
  postsTotal: 6,
  bytesDownloaded: 2048,
  bytesTotal: 0,
  ...over
})

describe('buildOptions', () => {
  it('matches the desktop defaults (all kinds, skip existing, 3 at a time, all creators)', () => {
    expect(buildOptions(DEFAULT_PREFS, null)).toEqual({
      creatorIds: [],
      skipExisting: true,
      concurrency: 3,
      includeKinds: ['image', 'video', 'file', 'audio']
    })
  })

  it('passes chosen creators and "since last run"', () => {
    expect(
      buildOptions({ ...DEFAULT_PREFS, video: false, file: false, sinceLastSync: true }, ['c1'])
    ).toEqual({
      creatorIds: ['c1'],
      skipExisting: true,
      concurrency: 3,
      includeKinds: ['image'],
      sinceLastSync: true
    })
  })

  it('refuses a run that would download nothing', () => {
    expect(
      buildOptions({ ...DEFAULT_PREFS, image: false, video: false, file: false }, null)
    ).toBeNull()
    expect(buildOptions(DEFAULT_PREFS, [])).toBeNull()
  })
})

describe('progressView', () => {
  const idle: DownloadSnapshot = {
    queue: { active: null, queued: [] },
    progress: null,
    done: null,
    doneService: null,
    doneCount: 0,
    updatedAt: null
  }

  it('is idle with nothing to report before any run', () => {
    const v = progressView(idle)
    expect(v.running).toBe(false)
    expect(v.last).toBeUndefined()
  })

  it('reports a running run by posts', () => {
    const v = progressView({
      ...idle,
      queue: { active: 'fanbox', queued: ['fantia'] },
      progress: progress({})
    })
    expect(v).toMatchObject({
      running: true,
      active: 'fanbox',
      queued: ['fantia'],
      ratio: 0.5,
      postsDone: 3,
      completed: 4
    })
  })

  it('has no ratio while the post total is unknown', () => {
    expect(
      progressView({
        ...idle,
        queue: { active: 'cien', queued: [] },
        progress: progress({ postsTotal: 0 })
      }).ratio
    ).toBeNull()
  })

  it('summarizes the last finished run when idle', () => {
    expect(progressView({ ...idle, done: progress({ failed: 1 }) }).last).toEqual({
      completed: 4,
      failed: 1,
      incomplete: true,
      notLoggedIn: false
    })
    expect(
      progressView({ ...idle, done: progress({ notLoggedIn: true, completed: 0 }) }).last
        ?.notLoggedIn
    ).toBe(true)
  })
})
