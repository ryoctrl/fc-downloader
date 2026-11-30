import { describe, expect, it } from 'vitest'
import { LANG } from '@renderer/design/i18n'
import type { DownloadSnapshot } from '@shared/remote'
import type { DownloadProgress } from '@shared/types'
import { checkDone, noticeText } from './doneWatch'

const progress = (p: Partial<DownloadProgress>): DownloadProgress => ({
  total: 3,
  completed: 3,
  skipped: 0,
  failed: 0,
  inFlight: 0,
  postsCompleted: 2,
  postsTotal: 2,
  bytesDownloaded: 30,
  bytesTotal: 30,
  ...p
})

const snap = (doneCount: number, done: DownloadProgress | null): DownloadSnapshot => ({
  queue: { active: null, queued: [] },
  progress: null,
  done,
  doneService: done ? 'fanbox' : null,
  doneCount,
  updatedAt: null
})

describe('checkDone', () => {
  it('announces nothing on the first look (runs finished before the app opened)', () => {
    expect(checkDone(null, snap(4, progress({})))).toEqual({ seen: 4, notice: null })
  })

  it('announces a run that finished since the last look', () => {
    expect(checkDone(4, snap(5, progress({})))).toEqual({
      seen: 5,
      notice: { service: 'fanbox', kind: 'complete', completed: 3, failed: 0 }
    })
    expect(checkDone(5, snap(5, progress({})))).toEqual({ seen: 5, notice: null })
  })

  it('tells failures, gaps and a lost login apart', () => {
    expect(checkDone(0, snap(1, progress({ failed: 1 }))).notice?.kind).toBe('incomplete')
    expect(
      checkDone(0, snap(1, progress({ rateLimited: true, postsCompleted: 1 }))).notice?.kind
    ).toBe('incomplete')
    expect(checkDone(0, snap(1, progress({ notLoggedIn: true }))).notice?.kind).toBe('notLoggedIn')
  })

  it('stays quiet for a run the user stopped, and after the PC app restarted', () => {
    expect(checkDone(0, snap(1, progress({ canceled: true })))).toEqual({ seen: 1, notice: null })
    expect(checkDone(7, snap(1, progress({})))).toEqual({ seen: 1, notice: null })
  })
})

describe('noticeText', () => {
  const L = LANG.ja
  const nameOf = (): string => 'pixiv FANBOX'

  it('names the service and the counts', () => {
    expect(
      noticeText({ service: 'fanbox', kind: 'complete', completed: 3, failed: 0 }, L, nameOf)
    ).toEqual({ title: L.downloadComplete, body: 'pixiv FANBOX: 完了 3 ・ 失敗 0' })
    expect(
      noticeText({ service: 'fanbox', kind: 'incomplete', completed: 2, failed: 1 }, L, nameOf)
        .title
    ).toBe(L.downloadIncomplete)
  })

  it('asks to log in again when the session expired', () => {
    expect(
      noticeText({ service: 'fanbox', kind: 'notLoggedIn', completed: 0, failed: 0 }, L, nameOf)
    ).toEqual({ title: L.downloadNotLoggedIn, body: `pixiv FANBOX: ${L.mLoggedOutHintShort}` })
  })
})
