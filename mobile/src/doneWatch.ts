/* "A download finished on the PC" detection for the phone's notification
 * (pure; unit-tested). The PC counts finished runs in its snapshot
 * (`doneCount`); a higher count than last seen means another run finished. */
import type { Dict } from '@renderer/design/types'
import type { DownloadSnapshot } from '@shared/remote'
import type { ServiceId } from '@shared/types'

export interface DoneNotice {
  service: ServiceId | null
  kind: 'complete' | 'incomplete' | 'notLoggedIn'
  completed: number
  failed: number
}

/**
 * Compare a fresh snapshot with the finished-run count seen last time.
 * `seen` null = first look (remember the count, announce nothing: runs that
 * finished before the app was opened aren't news). A lower count means the
 * PC app restarted. Runs the user stopped aren't announced.
 */
export function checkDone(
  seen: number | null,
  s: DownloadSnapshot
): { seen: number; notice: DoneNotice | null } {
  const count = s.doneCount
  if (seen === null || count <= seen || !s.done || s.done.canceled) {
    return { seen: count, notice: null }
  }
  const d = s.done
  return {
    seen: count,
    notice: {
      service: s.doneService,
      kind: d.notLoggedIn
        ? 'notLoggedIn'
        : d.failed > 0 || (!!d.rateLimited && d.postsCompleted < d.postsTotal)
          ? 'incomplete'
          : 'complete',
      completed: d.completed,
      failed: d.failed
    }
  }
}

/** Title and body for a notice, in the UI language. */
export function noticeText(
  n: DoneNotice,
  L: Dict,
  nameOf: (id: ServiceId) => string
): { title: string; body: string } {
  const service = n.service ? nameOf(n.service) : 'fc-downloader'
  if (n.kind === 'notLoggedIn') {
    return { title: L.downloadNotLoggedIn, body: `${service}: ${L.mLoggedOutHintShort}` }
  }
  return {
    title: n.kind === 'complete' ? L.downloadComplete : L.downloadIncomplete,
    body: L.mDoneBody
      .replace('{service}', () => service)
      .replace('{completed}', String(n.completed))
      .replace('{failed}', String(n.failed))
  }
}
