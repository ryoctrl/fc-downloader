/*
 * Thin, typed wrapper over the preload `window.api`. All renderer ↔ main
 * communication should go through here so screens don't touch `window.api`
 * directly and so the UI degrades gracefully when the backend is absent
 * (e.g. the renderer opened in a plain browser preview, where `window.api`
 * is undefined and there is no preload bridge).
 */
import type {
  AddCreatorResult,
  ExtractResult,
  ImportSessionCookieResult,
  IpcEvents,
  RendererApi
} from '@shared/ipc'
import type {
  AppSettings,
  Creator,
  DownloadItem,
  DownloadOptions,
  LibraryFile,
  LibraryPost,
  ServiceId,
  TrayLabels,
  UpdateInfo,
  ViewerNode
} from '@shared/types'
import type { RemoteDeviceInfo, RemotePairing, RemoteStatus } from '@shared/remote'
import type { DownloadPrefs, DownloadPrefsState } from '@shared/downloadPrefs'

const api: RendererApi | undefined =
  typeof window !== 'undefined' ? (window as unknown as { api?: RendererApi }).api : undefined

/** True when running inside Electron with the preload bridge available. */
export const hasBackend = !!api

const noop = (): void => {}

export const bridge = {
  hasBackend,

  // settings
  getSettings: (): Promise<AppSettings | null> => api?.['settings:get']() ?? Promise.resolve(null),
  updateSettings: (patch: Partial<AppSettings>): Promise<AppSettings | null> =>
    api?.['settings:update'](patch) ?? Promise.resolve(null),
  pickDownloadRoot: (): Promise<string | null> =>
    api?.['settings:pickDownloadRoot']() ?? Promise.resolve(null),

  // services
  checkAuth: (id: ServiceId): Promise<boolean> =>
    api?.['services:checkAuth'](id) ?? Promise.resolve(false),
  clearSession: (id: ServiceId): Promise<void> =>
    api?.['services:clearSession'](id) ?? Promise.resolve(),
  importSessionCookie: (id: ServiceId, value: string): Promise<ImportSessionCookieResult> =>
    api?.['services:importSessionCookie'](id, value) ??
    Promise.resolve({ ok: false, reason: 'unsupported' } as ImportSessionCookieResult),
  listCreators: (id: ServiceId): Promise<Creator[]> =>
    api?.['creators:list'](id) ?? Promise.resolve([]),
  checkNewCreators: (id: ServiceId): Promise<string[]> =>
    api?.['creators:checkNew'](id) ?? Promise.resolve([]),
  addCreator: (id: ServiceId, pageUrl: string): Promise<AddCreatorResult> =>
    api?.['creators:add'](id, pageUrl) ??
    Promise.resolve({ ok: false, reason: 'unsupported' } as AddCreatorResult),
  removeCreator: (id: ServiceId, creatorId: string): Promise<void> =>
    api?.['creators:remove'](id, creatorId) ?? Promise.resolve(),
  onAuthChanged: (cb: (p: IpcEvents['services:authChanged']) => void): (() => void) =>
    api ? api.on('services:authChanged', cb) : noop,

  // downloads
  startDownload: (id: ServiceId, opts: DownloadOptions): Promise<void> =>
    api?.['download:start'](id, opts) ?? Promise.resolve(),
  cancelDownload: (): Promise<void> => api?.['download:cancel']() ?? Promise.resolve(),
  /** The current run's per-file results buffered in the main process, so the
   *  progress screen can restore the list after navigating away and back. */
  downloadStatus: (): Promise<DownloadItem[]> =>
    api?.['download:status']() ?? Promise.resolve([]),
  onDownloadProgress: (cb: (p: IpcEvents['download:progress']) => void): (() => void) =>
    api ? api.on('download:progress', cb) : noop,
  onDownloadItem: (cb: (p: IpcEvents['download:item']) => void): (() => void) =>
    api ? api.on('download:item', cb) : noop,
  onDownloadDone: (cb: (p: IpcEvents['download:done']) => void): (() => void) =>
    api ? api.on('download:done', cb) : noop,
  onDownloadQueue: (cb: (p: IpcEvents['download:queue']) => void): (() => void) =>
    api ? api.on('download:queue', cb) : noop,
  onCreatorsProgress: (cb: (p: IpcEvents['creators:progress']) => void): (() => void) =>
    api ? api.on('creators:progress', cb) : noop,

  // viewer / library
  viewerTree: (): Promise<ViewerNode[]> => api?.['viewer:tree']() ?? Promise.resolve([]),
  openPath: (path: string): Promise<void> => api?.['viewer:openPath'](path) ?? Promise.resolve(),
  readPsdBytes: (dirPath: string, fileName: string): Promise<Uint8Array | null> =>
    api?.['psd:read'](dirPath, fileName) ?? Promise.resolve(null),
  exportPsdImage: (suggestedPath: string, data: Uint8Array): Promise<string | null> =>
    api?.['psd:exportImage'](suggestedPath, data) ?? Promise.resolve(null),
  savePsdThumb: (dirPath: string, psdFileName: string, data: Uint8Array): Promise<string | null> =>
    api?.['psd:saveThumb'](dirPath, psdFileName, data) ?? Promise.resolve(null),
  openExternal: (url: string): Promise<void> =>
    api?.['shell:openExternal'](url) ?? Promise.resolve(),
  extractArchive: (dirPath: string, fileName: string, password?: string): Promise<ExtractResult> =>
    api?.['archive:extract'](dirPath, fileName, password) ??
    Promise.resolve({ ok: false, reason: 'failed' } as ExtractResult),
  hasZipPassword: (dirPath: string): Promise<boolean> =>
    api?.['archive:hasZipPassword'](dirPath) ?? Promise.resolve(false),
  clearZipPassword: (dirPath: string): Promise<void> =>
    api?.['archive:clearZipPassword'](dirPath) ?? Promise.resolve(),
  pinWindowBounds: (): Promise<void> => api?.['window:pinBounds']() ?? Promise.resolve(),
  listPosts: (): Promise<LibraryPost[]> => api?.['posts:list']() ?? Promise.resolve([]),
  listFiles: (dirPath: string): Promise<LibraryFile[]> =>
    api?.['posts:files'](dirPath) ?? Promise.resolve([]),
  // favorites (kept on the PC, shared with the phone). Null without a backend.
  listFavorites: (): Promise<string[] | null> =>
    api?.['favorites:list']() ?? Promise.resolve(null),
  setFavorite: (key: string, on: boolean): Promise<string[] | null> =>
    api?.['favorites:set'](key, on) ?? Promise.resolve(null),
  importFavorites: (keys: string[]): Promise<string[] | null> =>
    api?.['favorites:import'](keys) ?? Promise.resolve(null),
  onFavoritesChanged: (cb: (keys: string[]) => void): (() => void) =>
    api ? api.on('favorites:changed', cb) : noop,
  // the download form's choices (kept on the PC, shared with the phone). Null
  // without a backend.
  importDownloadPrefs: (prefs: unknown, creatorSel: unknown): Promise<DownloadPrefsState | null> =>
    api?.['downloadPrefs:import'](prefs, creatorSel) ?? Promise.resolve(null),
  setDownloadPrefs: (patch: Partial<DownloadPrefs>): Promise<DownloadPrefsState | null> =>
    api?.['downloadPrefs:set'](patch) ?? Promise.resolve(null),
  setCreatorSel: (serviceId: ServiceId, creatorIds: string[]): Promise<DownloadPrefsState | null> =>
    api?.['downloadPrefs:setCreators'](serviceId, creatorIds) ?? Promise.resolve(null),
  onDownloadPrefsChanged: (cb: (state: DownloadPrefsState) => void): (() => void) =>
    api ? api.on('downloadPrefs:changed', cb) : noop,
  deletePostFile: (dirPath: string, fileName: string): Promise<boolean> =>
    api?.['posts:deleteFile'](dirPath, fileName) ?? Promise.resolve(false),
  backfillAvatars: (): Promise<number> =>
    api?.['library:backfillAvatars']() ?? Promise.resolve(0),
  reconcileLibrary: (): Promise<{ removedPosts: number; updatedPosts: number; removedFiles: number }> =>
    api?.['library:reconcile']() ?? Promise.resolve({ removedPosts: 0, updatedPosts: 0, removedFiles: 0 }),
  checkUpdate: (): Promise<UpdateInfo | null> =>
    api?.['app:checkUpdate']() ?? Promise.resolve(null),
  getStartupEnabled: (): Promise<boolean> =>
    api?.['app:getStartupEnabled']() ?? Promise.resolve(false),
  setStartupEnabled: (enabled: boolean): Promise<boolean> =>
    api?.['app:setStartupEnabled'](enabled) ?? Promise.resolve(false),
  setTrayLabels: (labels: TrayLabels): Promise<void> =>
    api?.['app:setTrayLabels'](labels) ?? Promise.resolve(),
  copyText: (text: string): Promise<void> => api?.['app:copyText'](text) ?? Promise.resolve(),
  openThirdPartyNotices: (): Promise<boolean> =>
    api?.['app:openThirdPartyNotices']() ?? Promise.resolve(false),

  // remote API (phone app over Tailscale)
  remoteStatus: (): Promise<RemoteStatus> =>
    api?.['remote:status']() ?? Promise.resolve({ running: false, tailscale: { state: 'off' } }),
  listRemoteDevices: (): Promise<RemoteDeviceInfo[]> =>
    api?.['remote:listDevices']() ?? Promise.resolve([]),
  createPairing: (name: string): Promise<RemotePairing | null> =>
    api?.['remote:createPairing'](name) ?? Promise.resolve(null),
  cancelPairing: (code: string): Promise<void> =>
    api?.['remote:cancelPairing'](code) ?? Promise.resolve(),
  revokeRemoteDevice: (id: string): Promise<boolean> =>
    api?.['remote:revokeDevice'](id) ?? Promise.resolve(false),
  tailscaleLogin: (): Promise<boolean> => api?.['remote:tailscaleLogin']() ?? Promise.resolve(false),
  tailscaleLogout: (): Promise<void> => api?.['remote:tailscaleLogout']() ?? Promise.resolve(),
  onRemoteStatus: (cb: (s: RemoteStatus) => void): (() => void) =>
    api ? api.on('remote:status', cb) : noop
}
