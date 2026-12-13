/**
 * Shared domain types used by both the main process and the renderer.
 * Keep this file free of any Node/Electron/DOM-specific imports so it can be
 * consumed from either side.
 */
import type { PeriodRange } from './period'
import type { RemoteAccessSettings } from './remote'

/** Stable identifier for a supported support-site service. */
export type ServiceId = 'fantia' | 'fanbox' | 'patreon' | 'cien'

/** Static descriptor for a service, surfaced in the sidebar. */
export interface ServiceDescriptor {
  id: ServiceId
  /** Human-readable name shown in the UI. */
  name: string
  /** URL the embedded WebView opens for login / browsing. */
  homeUrl: string
  /** Whether the user currently appears to be logged in (best-effort). */
  loggedIn: boolean
}

/** A creator / author the user supports on a given service. */
export interface Creator {
  serviceId: ServiceId
  /** Service-native id of the creator (e.g. Fantia fanclub id). */
  creatorId: string
  name: string
  /** Optional avatar/thumbnail URL. */
  iconUrl?: string
  /**
   * Paid vs free relationship, when the service exposes it:
   *  - `true`   支援中 — an active (or grace-period) PAID plan; the user can see
   *             the creator's restricted posts.
   *  - `false`  フォロー中 — a free follow / ¥0 plan; only free/public posts.
   *  - `undefined`  unknown — the service can't cheaply tell the two apart.
   */
  supporting?: boolean
  /** The creator's web page, when the service id alone can't build one (e.g. a
   *  Patreon campaign id). Lets the UI open it in the embedded browser. */
  pageUrl?: string
  /** Added by the user from a creator page (`creators:add`) rather than found
   *  by the service's own listing; the UI lets the user remove it again. */
  added?: boolean
}

/** A single post (the unit of dedup and of a viewer folder). */
export interface Post {
  serviceId: ServiceId
  creatorId: string
  postId: string
  title: string
  /** ISO-8601 timestamp of when the post was published. */
  postedAt: string
  /** Derived from postedAt; used for the year/month folder layout. */
  year: number
  month: number
  /** Canonical web page for this post (for "open in browser"), if known. */
  url?: string
  /** Files attached to / embedded in this post. */
  files: PostFile[]
}

export type PostFileKind = 'image' | 'video' | 'audio' | 'file' | 'thumbnail'

/** A downloadable artifact belonging to a post. */
export interface PostFile {
  /** Stable id within the post (service-native or derived). */
  fileId: string
  kind: PostFileKind
  /** Original file name as offered by the service, if any. */
  name: string
  /** Remote URL to fetch. May require the service session cookies. */
  url: string
  /** Size in bytes if known ahead of time. */
  sizeBytes?: number
}

/**
 * Folder layout key. The on-disk path is:
 *   <root>/<serviceId>/<creatorId>/<year>/<month(2)>/<postId>/
 * This same tuple is the dedup key.
 */
export interface PostLocation {
  serviceId: ServiceId
  creatorId: string
  year: number
  month: number
  postId: string
}

export type DownloadStatus =
  | 'pending'
  | 'downloading'
  | 'completed'
  | 'skipped' // already on disk (dedup hit)
  | 'failed'
  | 'canceled'

/** One row in the download queue (per file). */
export interface DownloadItem {
  id: string
  serviceId: ServiceId
  creatorId: string
  /** Creator display name, for grouping the file list by post. */
  creatorName?: string
  postId: string
  /** Post title, for the per-post heading in the file list. */
  postTitle?: string
  /** Total in-scope files in this post (the "Total" in an "X / Total" badge). */
  postFileTotal?: number
  fileId: string
  fileName: string
  status: DownloadStatus
  bytesDownloaded: number
  bytesTotal?: number
  error?: string
}

/**
 * What the engine is doing right now, for a live activity line so a long
 * metadata walk (or a re-run that skips whole posts) reads as "progressing"
 * rather than "frozen".
 */
export interface DownloadActivity {
  /** counting = up-front post count; scanning = walking posts (fetching detail /
   *  checking already-downloaded); downloading = fetching file(s); waiting =
   *  backing off before retrying a rate-limited / failed request. */
  phase: 'counting' | 'scanning' | 'downloading' | 'waiting'
  /** Creator currently being processed (display name, if known). */
  creatorName?: string
  /** Post currently being processed. */
  postId?: string
  postTitle?: string
  /** Files currently being fetched (in-flight downloads). */
  activeFiles?: string[]
  /** While counting: which creator of the run is being counted, and how far
   *  through its listing pages. `pagesTotal` is 0 when the service can't tell
   *  the page count up front (then only `pagesDone` is meaningful). */
  counting?: {
    creatorIndex: number
    creatorTotal: number
    pagesDone: number
    pagesTotal: number
  }
  /** Present while backing off before a retry (e.g. after an HTTP 429). Lets
   *  the UI show "rate-limited, retrying in Ns" instead of looking stuck. */
  retry?: {
    /** HTTP status that triggered the wait (e.g. 429), or undefined for a
     *  network error. */
    status?: number
    /** 1-based retry attempt about to be made. */
    attempt: number
    /** Milliseconds being waited before the retry. */
    waitMs: number
  }
}

/** Aggregate progress for a download run. */
export interface DownloadProgress {
  total: number
  completed: number
  skipped: number
  failed: number
  inFlight: number
  /** What the engine is doing right now (for the live activity line). */
  current?: DownloadActivity
  /** Posts fully processed so far (monotonic; the file total is discovered as
   * the run streams, so this is the stable per-post counter for the UI). */
  postsCompleted: number
  /** Total posts to process, counted up front. 0 when unknown (the service
   * can't be cheaply counted), in which case the UI shows an indeterminate bar. */
  postsTotal: number
  /** Bytes across the whole run. */
  bytesDownloaded: number
  bytesTotal: number
  /** True once any request hit a rate-limit/transient backoff during this run.
   *  Combined with postsCompleted < postsTotal, the UI flags an access-limited,
   *  possibly-incomplete run instead of a clean "complete". */
  rateLimited?: boolean
  /** True when the run stopped before listing anything because the service no
   *  longer accepts the session (e.g. an expired login). The UI reports it
   *  instead of a "complete" run that silently downloaded nothing. */
  notLoggedIn?: boolean
  /** Set on the final progress (`download:done`) of a run the user stopped. */
  canceled?: boolean
}

/** User-tunable settings for a download run. */
export interface DownloadOptions {
  /** Restrict to specific creators; empty = all the user supports. */
  creatorIds: string[]
  /** Skip posts already fully recorded in the metadata DB. */
  skipExisting: boolean
  /** Max concurrent file downloads. */
  concurrency: number
  /** Which file kinds to include. */
  includeKinds: PostFileKind[]
  /** Only posts published in this range (ISO; `from` inclusive, `to`
   *  exclusive, either end optional). Absent = all posts. */
  period?: PeriodRange
  /** Per creator: only posts since its last cleanly completed run (the ledger's
   *  sync mark); creators without one are walked in full. Overrides `period`. */
  sinceLastSync?: boolean
}

/** Persisted application-wide settings. */
export interface AppSettings {
  /** Root directory all downloads are written under. */
  downloadRoot: string
  defaultConcurrency: number
  /** Last window size/position, restored on launch. */
  windowBounds?: { width: number; height: number; x?: number; y?: number }
  /** ISO timestamp of the last completed download run, per service ("last
   *  synced"). Surfaced in the library so the user knows how fresh it is. */
  lastSync?: Partial<Record<ServiceId, string>>
  /** Zip passwords the user registered, keyed by the post's folder. Creators
   *  often reuse one, so every saved password is also tried as a candidate for
   *  other posts before asking again. */
  zipPasswords?: Record<string, string>
  /** Creator folder name pattern (`{creatorId}`, `{creatorName}`); absent or
   *  invalid = `{creatorId}`. See shared/folderPattern.ts. */
  creatorFolderPattern?: string
  /** Post folder pattern under the creator folder (`{year}` `{month}` `{day}`
   *  `{postId}` `{title}`, `/` nests); must contain `{postId}`. Absent or
   *  invalid = `{year}/{month}/{postId}`. */
  postFolderPattern?: string
  /** Creators the user added from a creator page, per service, for services
   *  whose listing can't find them all (Patreon free memberships). Merged into
   *  the service's creator list. */
  addedCreators?: Partial<Record<ServiceId, Creator[]>>
  /** Keep running in the system tray when the window is closed (hide instead
   *  of quitting; quit from the tray menu). Absent = off. */
  closeToTray?: boolean
  /** Remote API for the phone app over Tailscale (shared/remote.ts). Absent = off. */
  remoteAccess?: RemoteAccessSettings
}

/** Tray menu labels in the current UI language, sent by the renderer so every
 *  UI string stays in the renderer's i18n tables. */
export interface TrayLabels {
  open: string
  quit: string
}

/**
 * A downloaded post as recorded in the metadata ledger, enriched for the
 * library viewer. This is the real-data replacement for the mock post shape.
 */
export interface LibraryPost {
  serviceId: ServiceId
  creatorId: string
  /** Display name (falls back to creatorId if unknown). */
  creatorName: string
  /** fcfile:// URL of the creator's avatar saved on disk, if any. */
  creatorIconUrl?: string
  /** Canonical web page for this post (for "open in browser"), if known. */
  postUrl?: string
  postId: string
  title: string
  /** ISO-8601 publish timestamp. */
  postedAt: string
  year: number
  month: number
  /** Absolute directory on disk. */
  dirPath: string
  /** Number of files recorded on disk for this post. */
  fileCount: number
  /** Sum of known file sizes, in bytes. */
  sizeBytes: number
  /** Dominant file kind (for icons / filtering). */
  type: PostFileKind
  /** fcfile:// URL of the post's first image on disk, for a real thumbnail. */
  coverUrl?: string
  /**
   * File name of a .psd to generate a cover from, set only when the post has no
   * image of its own and no thumbnail has been generated yet. The renderer
   * renders the PSD's composite to a thumbnail and saves it (see `psd:saveThumb`),
   * after which `coverUrl` is populated on subsequent listings.
   */
  psdCoverSource?: string
  /** fcfile:// URL of the post's first video, set only when it has no cover
   *  image. Request it with `?w=` for a still (the phone app's cover, where
   *  the PC's OS can make one); never load it as an image without `?w=`. */
  videoCoverUrl?: string
  /** Whether the post's in-scope files are all downloaded. */
  completed: boolean
}

/** A real file inside a downloaded post's folder, for the media viewer. */
export interface LibraryFile {
  name: string
  /** A fcfile:// URL the renderer can load in <img>/<video>/<audio>. */
  url: string
  kind: PostFileKind
  sizeBytes: number
  /** fcfile:// URL of a generated preview thumbnail (for a .psd), if one exists. */
  thumbUrl?: string
  /** For a .zip: absolute path of the folder it was extracted into, when that
   *  folder exists — so the viewer can reopen it after the first reveal. */
  extractedDir?: string
  /** True when this file is not a recorded download (e.g. a PSD export the user
   *  saved) and so may be deleted from the app. Downloaded content is never
   *  deletable here. */
  deletable?: boolean
}

/** Result of checking GitHub for a newer release. */
export interface UpdateInfo {
  /** True when the latest published release is newer than the running version. */
  available: boolean
  /** Running app version (e.g. "1.0.1"). */
  current: string
  /** Latest published release version (tag without the leading "v"). */
  latest: string
  /** Release page URL to open. */
  url: string
}

/** A node in the viewer tree (service -> creator -> year -> month -> post). */
export interface ViewerNode {
  key: string
  label: string
  kind: 'service' | 'creator' | 'year' | 'month' | 'post'
  /** Absolute path on disk for leaf (post) nodes. */
  path?: string
  children?: ViewerNode[]
  /** For post nodes: file count on disk. */
  fileCount?: number
}
