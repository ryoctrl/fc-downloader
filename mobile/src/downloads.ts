/* Download control logic for the phone (pure; unit-tested). Mirrors the
 * desktop's option building (App.tsx buildDownloadOptions). */
import type { DownloadSnapshot } from '@shared/remote'
import type { DownloadActivity, DownloadOptions, PostFileKind, ServiceId } from '@shared/types'

export interface MobileDownloadPrefs {
  image: boolean
  video: boolean
  /** Other files and audio, like the desktop's "file" toggle. */
  file: boolean
  /** Skip posts already fully downloaded. */
  skipDup: boolean
  /** Only posts since each creator's last clean run. */
  sinceLastSync: boolean
}

export const DEFAULT_PREFS: MobileDownloadPrefs = {
  image: true,
  video: true,
  file: true,
  skipDup: true,
  sinceLastSync: false
}

/** Same as the desktop's default parallel downloads. */
export const DEFAULT_CONCURRENCY = 3

/**
 * Options for `download:start`, or null when nothing would download (no file
 * kind, or an explicitly empty creator selection). `creatorIds` null = all.
 */
export function buildOptions(
  prefs: MobileDownloadPrefs,
  creatorIds: string[] | null
): DownloadOptions | null {
  const includeKinds: PostFileKind[] = []
  if (prefs.image) includeKinds.push('image')
  if (prefs.video) includeKinds.push('video')
  if (prefs.file) includeKinds.push('file', 'audio')
  if (includeKinds.length === 0) return null
  if (creatorIds && creatorIds.length === 0) return null
  const options: DownloadOptions = {
    creatorIds: creatorIds ?? [],
    skipExisting: prefs.skipDup,
    concurrency: DEFAULT_CONCURRENCY,
    includeKinds
  }
  if (prefs.sinceLastSync) options.sinceLastSync = true
  return options
}

export interface ProgressView {
  /** A run is going (`active`), or nothing is. */
  running: boolean
  active: ServiceId | null
  queued: ServiceId[]
  /** 0..1 by posts, or null when the post total isn't known (yet). */
  ratio: number | null
  postsDone: number
  postsTotal: number
  completed: number
  skipped: number
  failed: number
  bytes: number
  activity?: DownloadActivity
  rateLimited: boolean
  /** The last finished run (when idle). */
  last?: { completed: number; failed: number; incomplete: boolean; notLoggedIn: boolean }
}

export function progressView(s: DownloadSnapshot): ProgressView {
  const running = s.queue.active !== null
  const p = running ? s.progress : null
  const view: ProgressView = {
    running,
    active: s.queue.active,
    queued: s.queue.queued,
    ratio: p && p.postsTotal > 0 ? Math.min(1, p.postsCompleted / p.postsTotal) : null,
    postsDone: p?.postsCompleted ?? 0,
    postsTotal: p?.postsTotal ?? 0,
    completed: p?.completed ?? 0,
    skipped: p?.skipped ?? 0,
    failed: p?.failed ?? 0,
    bytes: p?.bytesDownloaded ?? 0,
    activity: p?.current,
    rateLimited: !!p?.rateLimited
  }
  if (!running && s.done) {
    const d = s.done
    view.last = {
      completed: d.completed,
      failed: d.failed,
      incomplete: d.failed > 0 || (!!d.rateLimited && d.postsCompleted < d.postsTotal),
      notLoggedIn: !!d.notLoggedIn
    }
  }
  return view
}
