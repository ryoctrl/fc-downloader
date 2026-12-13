/**
 * Typed IPC contract between the renderer and the main process.
 *
 * - `IpcApi` describes request/response (invoke/handle) channels.
 * - `IpcEvents` describes main -> renderer push events (download progress, etc).
 *
 * The preload script exposes a `window.api` object implementing `RendererApi`,
 * which is the renderer-facing shape derived from `IpcApi`.
 */
import type {
  AppSettings,
  Creator,
  DownloadItem,
  DownloadOptions,
  DownloadProgress,
  LibraryFile,
  LibraryPost,
  ServiceDescriptor,
  ServiceId,
  TrayLabels,
  UpdateInfo,
  ViewerNode
} from './types'
import type { DownloadPrefs, DownloadPrefsState } from './downloadPrefs'
import type { RemoteDeviceInfo, RemotePairing, RemoteStatus } from './remote'

/** Outcome of `creators:add`. `unsupported`: the service can't add creators;
 *  `notFound`: the page isn't a creator's (or the creator couldn't be read). */
export type AddCreatorResult =
  | { ok: true; creator: Creator }
  | { ok: false; reason: 'unsupported' | 'notFound' }

/** Channel name -> { args; result } for invoke/handle calls. */
export interface IpcApi {
  'services:list': { args: []; result: ServiceDescriptor[] }
  'services:openLogin': { args: [serviceId: ServiceId]; result: void }
  'services:checkAuth': { args: [serviceId: ServiceId]; result: boolean }
  'services:clearSession': { args: [serviceId: ServiceId]; result: void }
  /** Store the session cookie value the user copied from a normal browser
   *  (see @shared/sessionCookie), then verify it with the service's own
   *  `checkAuth`. The fallback for sign-in flows the embedded webview cannot
   *  finish (Patreon's Google SSO). */
  'services:importSessionCookie': {
    args: [serviceId: ServiceId, value: string]
    result: ImportSessionCookieResult
  }

  'creators:list': { args: [serviceId: ServiceId]; result: Creator[] }
  /** Creator ids that have a downloadable post newer than what's on disk (a
   * "new posts" indicator). Walks the service's recent feed; [] when the
   * service has no feed or nothing is new. */
  'creators:checkNew': { args: [serviceId: ServiceId]; result: string[] }
  /** Add the creator behind a web page of the service (a creator page or one of
   *  their posts) to its creator list, for creators the listing can't find. */
  'creators:add': { args: [serviceId: ServiceId, pageUrl: string]; result: AddCreatorResult }
  /** Remove a creator added with `creators:add`. */
  'creators:remove': { args: [serviceId: ServiceId, creatorId: string]; result: void }

  'download:start': { args: [serviceId: ServiceId, options: DownloadOptions]; result: void }
  'download:cancel': { args: []; result: void }
  'download:status': { args: []; result: DownloadItem[] }

  'settings:get': { args: []; result: AppSettings }
  'settings:update': { args: [patch: Partial<AppSettings>]; result: AppSettings }
  'settings:pickDownloadRoot': { args: []; result: string | null }

  'viewer:tree': { args: []; result: ViewerNode[] }
  'viewer:openPath': { args: [path: string]; result: void }
  /** Read a downloaded file's raw bytes (within the download root only), for the
   * PSD viewer to parse. Null if outside the root or unreadable. */
  'psd:read': { args: [dirPath: string, fileName: string]; result: Uint8Array | null }
  /** Save an exported image (e.g. a PSD layer composite) to disk via a save
   * dialog defaulted to `suggestedPath`. Returns the saved path, or null if the
   * user cancelled. */
  'psd:exportImage': {
    args: [suggestedPath: string, data: Uint8Array]
    result: string | null
  }
  /** Save a generated thumbnail (JPEG bytes) for a specific .psd as a sidecar in
   * its post folder (within the download root only). Returns the fcfile:// URL of
   * the saved thumbnail, or null if outside the root / on failure. */
  'psd:saveThumb': {
    args: [dirPath: string, psdFileName: string, data: Uint8Array]
    result: string | null
  }
  /** Open an http(s) URL in the user's default browser. */
  'shell:openExternal': { args: [url: string]; result: void }
  /** Extract a downloaded .zip (within the download root) into a sibling folder
   * and reveal it. Returns the folder path, or null on failure. */
  'archive:extract': {
    args: [dirPath: string, fileName: string, password?: string]
    result: ExtractResult
  }
  /** Whether a zip password is remembered for this post's folder. */
  'archive:hasZipPassword': { args: [dirPath: string]; result: boolean }
  /** Forget the zip password remembered for this post's folder. */
  'archive:clearZipPassword': { args: [dirPath: string]; result: void }
  /** Capture the window's current bounds before a service <webview> mounts, so
   * the main process can restore them if the attach un-snaps the window. */
  'window:pinBounds': { args: []; result: void }

  'posts:list': { args: []; result: LibraryPost[] }
  'posts:files': { args: [dirPath: string]; result: LibraryFile[] }
  /** Favorite post keys (`serviceId/creatorId/postId`), kept on the PC and
   *  shared with the phone app. */
  'favorites:list': { args: []; result: string[] }
  /** Add (`on`) or remove a favorite; returns the resulting list. */
  'favorites:set': { args: [key: string, on: boolean]; result: string[] }
  /** Add many at once (moving the desktop's old locally kept favorites over);
   *  returns the resulting list. */
  'favorites:import': { args: [keys: string[]]; result: string[] }
  /** The download form's choices (file kinds, skip, period, checked creators),
   *  kept on the PC and shared with the phone app. */
  'downloadPrefs:get': { args: []; result: DownloadPrefsState }
  /** Change some of the file kinds / skip / period; returns the result. */
  'downloadPrefs:set': { args: [patch: Partial<DownloadPrefs>]; result: DownloadPrefsState }
  /** Check exactly these creators of a service; returns the result. */
  'downloadPrefs:setCreators': {
    args: [serviceId: ServiceId, creatorIds: string[]]
    result: DownloadPrefsState
  }
  /** Move the window's old locally kept choices over (ignored once the PC has
   *  its own); returns the PC's choices. */
  'downloadPrefs:import': {
    args: [prefs: unknown, creatorSel: unknown]
    result: DownloadPrefsState
  }
  /** Delete a non-recorded file from a post's folder (within the download root) —
   * e.g. a PSD export the user saved. Refuses to delete recorded downloads.
   * Returns true if the file was removed. */
  'posts:deleteFile': { args: [dirPath: string, fileName: string]; result: boolean }
  /** Fetch avatars for already-downloaded creators that lack one. Returns the
   * number of creators updated (0 if none missing or not logged in). */
  'library:backfillAvatars': { args: []; result: number }
  /** Reconcile the ledger with disk: drop records for files deleted outside the
   * app, removing now-empty posts. Returns what changed. */
  'library:reconcile': {
    args: []
    result: { removedPosts: number; updatedPosts: number; removedFiles: number }
  }
  /** Check GitHub for a newer release. Null when the check fails. */
  'app:checkUpdate': { args: []; result: UpdateInfo | null }
  /** Whether the app is registered to launch at login (OS login item). */
  'app:getStartupEnabled': { args: []; result: boolean }
  /** Enable/disable launch-at-login; returns the resulting OS state. */
  'app:setStartupEnabled': { args: [enabled: boolean]; result: boolean }
  /** Hand the tray menu its labels in the current UI language. The tray (when
   *  `closeToTray` is on) is only created once labels have arrived. */
  'app:setTrayLabels': { args: [labels: TrayLabels]; result: void }
  /** Put text on the OS clipboard (e.g. the URL to enter on the phone, a device token). */
  'app:copyText': { args: [text: string]; result: void }
  /** Open THIRD_PARTY_NOTICES.txt (the licenses of the third-party software
   *  the app contains) in the OS's text viewer. False when it isn't there
   *  (a dev build before `npm run notices`). */
  'app:openThirdPartyNotices': { args: []; result: boolean }
  /** Remote API state, after any pending start/stop has finished. */
  'remote:status': { args: []; result: RemoteStatus }
  /** Paired devices (never their tokens). */
  'remote:listDevices': { args: []; result: RemoteDeviceInfo[] }
  /** Start pairing a phone (QR): a one-time code for a device called `name`.
   *  Null when the remote API isn't set up. */
  'remote:createPairing': { args: [name: string]; result: RemotePairing | null }
  /** Withdraw an unused pairing code. */
  'remote:cancelPairing': { args: [code: string]; result: void }
  /** Revoke a paired device. Returns whether it existed. */
  'remote:revokeDevice': { args: [id: string]; result: boolean }
  /** Open the Tailscale approval page in the browser. False when no login URL
   *  is available yet (a fresh one is requested; `remote:status` brings it). */
  'remote:tailscaleLogin': { args: []; result: boolean }
  /** Log the app's Tailscale device out of the tailnet. */
  'remote:tailscaleLogout': { args: []; result: void }
}

export type IpcChannel = keyof IpcApi

/**
 * Every invoke channel, as a runtime list (the preload exposes exactly these,
 * and the main process checks it implements them all). Adding a channel to
 * `IpcApi` without listing it here fails the typecheck (see below).
 */
export const IPC_CHANNELS = [
  'services:list',
  'services:openLogin',
  'services:checkAuth',
  'services:clearSession',
  'services:importSessionCookie',
  'creators:list',
  'creators:checkNew',
  'creators:add',
  'creators:remove',
  'download:start',
  'download:cancel',
  'download:status',
  'settings:get',
  'settings:update',
  'settings:pickDownloadRoot',
  'viewer:tree',
  'viewer:openPath',
  'psd:read',
  'psd:exportImage',
  'psd:saveThumb',
  'shell:openExternal',
  'archive:extract',
  'archive:hasZipPassword',
  'archive:clearZipPassword',
  'window:pinBounds',
  'posts:list',
  'posts:files',
  'posts:deleteFile',
  'favorites:list',
  'favorites:set',
  'favorites:import',
  'downloadPrefs:get',
  'downloadPrefs:set',
  'downloadPrefs:setCreators',
  'downloadPrefs:import',
  'library:backfillAvatars',
  'library:reconcile',
  'app:checkUpdate',
  'app:getStartupEnabled',
  'app:setStartupEnabled',
  'app:setTrayLabels',
  'app:copyText',
  'app:openThirdPartyNotices',
  'remote:status',
  'remote:listDevices',
  'remote:createPairing',
  'remote:cancelPairing',
  'remote:revokeDevice',
  'remote:tailscaleLogin',
  'remote:tailscaleLogout'
] as const satisfies readonly IpcChannel[]

type AssertTrue<T extends true> = T
/** Compile-time check: no `IpcApi` channel is missing from `IPC_CHANNELS`. */
export type IpcChannelsComplete = AssertTrue<
  [Exclude<IpcChannel, (typeof IPC_CHANNELS)[number]>] extends [never] ? true : false
>

/** Outcome of `services:importSessionCookie`. `unsupported`: the service has
 *  no importable session cookie; `invalid`: the input isn't a cookie value;
 *  `failed`: the cookie couldn't be stored. When stored, `loggedIn` is the
 *  service's own verdict, so the UI can tell a stale value from a good one. */
export type ImportSessionCookieResult =
  | { ok: true; loggedIn: boolean }
  | { ok: false; reason: 'unsupported' | 'invalid' | 'failed' }

/** Outcome of an extraction, so the UI can ask for a password or report why it
 *  failed instead of silently doing nothing. */
export type ExtractResult =
  | { ok: true; dir: string }
  | { ok: false; reason: 'password-required' | 'password-wrong' | 'unsupported' | 'failed' }

/** Main -> renderer push events. */
export interface IpcEvents {
  'download:progress': DownloadProgress
  'download:item': DownloadItem
  /** Emitted once when a download run finishes (completed, failed, or canceled). */
  'download:done': DownloadProgress
  /** Current download queue state (active run + pending services). */
  'download:queue': { active: ServiceId | null; queued: ServiceId[] }
  'services:authChanged': { serviceId: ServiceId; loggedIn: boolean }
  /** Progress while enumerating a service's creator list. `total` is 0 until the
   *  count is known (indeterminate). Emitted during `creators:list`. */
  'creators:progress': { serviceId: ServiceId; done: number; total: number }
  /** The favorites changed (from this window or the phone): the full list. */
  'favorites:changed': string[]
  /** The download form's choices changed (from this window or the phone). */
  'downloadPrefs:changed': DownloadPrefsState
  /** Remote API / Tailscale device state changed (settings screen). */
  'remote:status': RemoteStatus
}

export type IpcEventChannel = keyof IpcEvents

/** Shape exposed on `window.api` in the renderer (see preload). */
export type RendererApi = {
  [K in IpcChannel]: (...args: IpcApi[K]['args']) => Promise<IpcApi[K]['result']>
} & {
  /** Subscribe to a push event; returns an unsubscribe function. */
  on<E extends IpcEventChannel>(event: E, listener: (payload: IpcEvents[E]) => void): () => void
}
