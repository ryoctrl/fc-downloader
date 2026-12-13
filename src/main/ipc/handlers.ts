/**
 * The main-process API (one table of handlers, createMainApi), its IPC
 * registration for the app window, and forwarding of push events (download
 * progress, auth changes, …) from the event bus to that window.
 */
import { join, normalize, relative } from 'node:path'
import { readFile, unlink, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { app, clipboard, dialog, ipcMain, shell, type BrowserWindow } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc'
import type { IpcApi, IpcChannel } from '@shared/ipc'
import { emitMainEvent, onMainEvent } from './events'
import type {
  DownloadItem,
  DownloadOptions,
  DownloadProgress,
  ServiceDescriptor,
  ServiceId
} from '@shared/types'
import { listServices } from '@main/services/registry'
import { createServiceContext } from '@main/services/context'
import { findNewCreators } from '@main/services/newposts'
import { isSafeCreatorId } from '@shared/creatorUrl'
import {
  listCreatorsWithAdded,
  removeAddedCreator,
  saveAddedCreator
} from '@main/services/creators'
import { clearSession, importSessionCookie, removeSessionCookie } from '@main/session/manager'
import { normalizeSessionValue, sessionCookieSpec } from '@shared/sessionCookie'
import { getSettings, updateSettings } from '@main/storage/settings'
import { buildViewerTree } from '@main/storage/viewer'
import { getFavorites } from '@main/storage/favorites'
import { getDownloadPrefs } from '@main/storage/downloadPrefs'
import { isServiceId, parseCreatorIds, parsePrefsPatch } from '@shared/downloadPrefs'
import {
  creatorsMissingIcon,
  listPosts,
  recordedFileNames,
  reconcileWithDisk,
  setCreatorIcon
} from '@main/storage/db'
import { fcfileUrl, isWithinRoot, listPostFiles } from '@main/storage/files'
import { creatorDir, psdThumbName } from '@main/storage/layout'
import { DownloadEngine } from '@main/download/engine'
import { ExtractError, extractZip } from '@main/archive/extract'
import { checkForUpdate } from '@main/update/check'
import { isStartupEnabled, setStartupEnabled } from '@main/startup/login-item'
import { setTrayLabels, syncTray } from '@main/tray/tray'
import {
  cancelPairing,
  createPairing,
  getDeviceStore,
  logoutTailscale,
  openTailscaleLogin,
  syncRemoteServer
} from '@main/remote'
import { ensureCreatorAvatar } from '@main/download/avatar'

const engine = new DownloadEngine()
let recentItems: DownloadItem[] = []

/** Channels served by the shared main-process API: every invoke channel except
 *  the window-bound `window:pinBounds`, which index.ts handles itself. */
export type MainApiChannel = Exclude<IpcChannel, 'window:pinBounds'>

/**
 * The main process's request/response API as a table, channel name ->
 * implementation. One table serves the app window over IPC
 * (registerIpcHandlers) and can be served to other callers (the remote HTTP
 * API) without duplicating any handler. Push events go through the event bus
 * (ipc/events.ts), not to a window directly.
 */
export type MainApi = {
  [C in MainApiChannel]: (...args: IpcApi[C]['args']) => Promise<IpcApi[C]['result']>
}

/** Expose every MainApi channel to the renderer via ipcMain.handle. Throws at
 *  startup if the table lacks a channel (a bug, not a runtime condition). */
export function registerIpcHandlers(api: MainApi): void {
  for (const channel of IPC_CHANNELS) {
    if (channel === 'window:pinBounds') continue
    const fn = api[channel] as ((...args: unknown[]) => Promise<unknown>) | undefined
    if (typeof fn !== 'function') throw new Error(`[ipc] no handler for ${channel}`)
    ipcMain.handle(channel, (_e, ...args) => fn(...args))
  }
}

/** Forward every push event to the app window (when it exists). Returns an
 *  unsubscribe function. */
export function forwardEventsToWindow(getWindow: () => BrowserWindow | null): () => void {
  return onMainEvent(({ event, payload }) => {
    const win = getWindow()
    if (win && !win.isDestroyed()) win.webContents.send(event, payload)
  })
}

/** Build the main-process API table. `getWindow` is only used to parent the
 *  native dialogs (folder picker, save dialog). */
export function createMainApi(getWindow: () => BrowserWindow | null): MainApi {
  const api = {} as MainApi
  /** Type-safe registration into the table. */
  function handle<C extends MainApiChannel>(channel: C, fn: MainApi[C]): void {
    api[channel] = fn
  }

  handle('services:list', async (): Promise<ServiceDescriptor[]> => {
    const result: ServiceDescriptor[] = []
    for (const svc of listServices()) {
      result.push({ id: svc.id, name: svc.name, homeUrl: svc.homeUrl, loggedIn: false })
    }
    return result
  })

  handle('services:openLogin', async (_serviceId) => {
    // Login happens in the renderer's <webview>; nothing to do in main. Kept in
    // the contract so the UI can signal intent / main can react in the future.
  })

  handle('services:checkAuth', async (serviceId) => {
    const svc = listServices().find((s) => s.id === serviceId)
    if (!svc) return false
    const ac = new AbortController()
    const ctx = createServiceContext(serviceId, ac.signal)
    const ok = await svc.checkAuth(ctx)
    emitMainEvent('services:authChanged', { serviceId, loggedIn: ok })
    return ok
  })

  handle('services:clearSession', async (serviceId) => {
    await clearSession(serviceId)
    emitMainEvent('services:authChanged', { serviceId, loggedIn: false })
  })

  handle('services:importSessionCookie', async (serviceId, raw) => {
    const svc = listServices().find((s) => s.id === serviceId)
    const spec = sessionCookieSpec(serviceId)
    if (!svc || !spec) return { ok: false, reason: 'unsupported' }
    const value = normalizeSessionValue(spec, typeof raw === 'string' ? raw : '')
    if (!value) return { ok: false, reason: 'invalid' }
    if (!(await importSessionCookie(serviceId, value))) return { ok: false, reason: 'failed' }
    // Storing a cookie proves nothing: ask the service itself, so a stale or
    // mistyped value is reported instead of failing later with 401s.
    const ac = new AbortController()
    const loggedIn = await svc.checkAuth(createServiceContext(serviceId, ac.signal)).catch(() => false)
    // A rejected value is dropped so it can't shadow a later webview login.
    if (!loggedIn) await removeSessionCookie(serviceId)
    emitMainEvent('services:authChanged', { serviceId, loggedIn })
    return { ok: true, loggedIn }
  })

  handle('creators:list', async (serviceId) => {
    const svc = listServices().find((s) => s.id === serviceId)
    if (!svc) return []
    const ac = new AbortController()
    // Forward enumeration progress to the renderer, throttled to avoid flooding
    // (only when the count changes and at most ~every 120ms).
    let lastDone = -1
    let lastAt = 0
    const ctx = createServiceContext(serviceId, ac.signal, {
      onProgress: (done, total) => {
        const now = Date.now()
        if (done !== lastDone && (now - lastAt > 120 || done === total)) {
          lastDone = done
          lastAt = now
          emitMainEvent('creators:progress', { serviceId, done, total })
        }
      }
    })
    return listCreatorsWithAdded(svc, ctx)
  })

  handle('creators:add', async (serviceId, pageUrl) => {
    const svc = listServices().find((s) => s.id === serviceId)
    if (!svc?.resolveCreator) return { ok: false, reason: 'unsupported' }
    const ac = new AbortController()
    const ctx = createServiceContext(serviceId, ac.signal)
    const creator = await svc.resolveCreator(ctx, pageUrl).catch((err) => {
      ctx.log('warn', 'resolveCreator failed', err)
      return null
    })
    if (!creator || !isSafeCreatorId(creator.creatorId)) return { ok: false, reason: 'notFound' }
    saveAddedCreator(creator)
    return { ok: true, creator: { ...creator, added: true } }
  })

  handle('creators:remove', async (serviceId, creatorId) => {
    removeAddedCreator(serviceId, creatorId)
  })

  handle('creators:checkNew', async (serviceId) => {
    const ac = new AbortController()
    return findNewCreators(serviceId, ac.signal)
  })

  // Sequential download queue: one service runs at a time; starting another
  // while one is active enqueues it (so the running download is never cut off).
  const queue: { serviceId: ServiceId; options: DownloadOptions }[] = []
  let active: ServiceId | null = null
  /** The user stopped the running run (reported on its `download:done`). */
  let cancelRequested = false

  const emitQueue = (): void => {
    emitMainEvent('download:queue', { active, queued: queue.map((q) => q.serviceId) })
  }

  const blankProgress = (): DownloadProgress => ({
    total: 0,
    completed: 0,
    skipped: 0,
    failed: 0,
    inFlight: 0,
    postsCompleted: 0,
    postsTotal: 0,
    bytesDownloaded: 0,
    bytesTotal: 0
  })

  const processNext = (): void => {
    const item = queue.shift()
    if (!item) {
      active = null
      emitQueue()
      return
    }
    active = item.serviceId
    cancelRequested = false
    emitQueue()
    recentItems = []
    let lastProgress = blankProgress()
    void engine
      .run(item.serviceId, getSettings().downloadRoot, item.options, {
        onProgress: (progress) => {
          lastProgress = progress
          emitMainEvent('download:progress', progress)
        },
        onItem: (it) => {
          const dlItem: DownloadItem = {
            id: `${it.postId}:${it.fileId}`,
            serviceId: it.serviceId,
            creatorId: it.creatorId,
            creatorName: it.creatorName,
            postId: it.postId,
            postTitle: it.postTitle,
            postFileTotal: it.postFileTotal,
            fileId: it.fileId,
            fileName: it.fileName,
            status: it.status,
            bytesDownloaded: 0,
            error: it.error
          }
          recentItems.push(dlItem)
          // Bound the buffer (and the download:status payload) for huge runs.
          if (recentItems.length > 600) recentItems.shift()
          emitMainEvent('download:item', dlItem)
        }
      }, {
        creatorFolderPattern: getSettings().creatorFolderPattern,
        postFolderPattern: getSettings().postFolderPattern
      })
      .catch((err) => console.error('[download] run failed', err))
      .finally(() => {
        if (lastProgress.notLoggedIn) {
          // Nothing was synced: keep the last real sync time, and tell the UI
          // the service is logged out so it shows that state.
          emitMainEvent('services:authChanged', { serviceId: item.serviceId, loggedIn: false })
        } else {
          // Record when this service was last synced (before signalling done,
          // so a renderer re-fetch of settings sees the new value).
          updateSettings({
            lastSync: { ...getSettings().lastSync, [item.serviceId]: new Date().toISOString() }
          })
        }
        emitMainEvent(
          'download:done',
          cancelRequested ? { ...lastProgress, canceled: true } : lastProgress
        )
        processNext()
      })
  }

  handle('download:start', async (serviceId, options) => {
    queue.push({ serviceId, options })
    emitQueue()
    if (!active) processNext()
  })

  handle('download:cancel', async () => {
    queue.length = 0
    if (engine.isRunning()) {
      cancelRequested = true
      engine.cancel()
    } else {
      active = null
      emitQueue()
    }
  })

  handle('download:status', async () => recentItems)

  handle('settings:get', async () => getSettings())
  handle('settings:update', async (patch) => {
    const next = updateSettings(patch)
    if ('closeToTray' in patch) syncTray()
    if ('remoteAccess' in patch) void syncRemoteServer()
    return next
  })
  handle('settings:pickDownloadRoot', async () => {
    const win = getWindow()
    const res = await dialog.showOpenDialog(win ?? undefined!, {
      properties: ['openDirectory', 'createDirectory']
    })
    if (res.canceled || res.filePaths.length === 0) return null
    return res.filePaths[0]
  })

  handle('viewer:tree', async () => buildViewerTree(getSettings().downloadRoot))
  handle('viewer:openPath', async (path) => {
    await shell.openPath(path)
  })
  handle('psd:read', async (dirPath, fileName) => {
    const full = normalize(join(dirPath, fileName))
    if (!isWithinRoot(getSettings().downloadRoot, full)) return null
    try {
      return new Uint8Array(await readFile(full))
    } catch {
      return null
    }
  })
  handle('psd:exportImage', async (suggestedPath, data) => {
    const win = getWindow()
    const res = await dialog.showSaveDialog(win ?? undefined!, {
      defaultPath: suggestedPath,
      filters: [
        { name: 'PNG', extensions: ['png'] },
        { name: 'JPEG', extensions: ['jpg', 'jpeg'] }
      ]
    })
    if (res.canceled || !res.filePath) return null
    await writeFile(res.filePath, Buffer.from(data))
    return res.filePath
  })
  handle('psd:saveThumb', async (dirPath, psdFileName, data) => {
    const root = getSettings().downloadRoot
    const dir = normalize(dirPath)
    // Only ever write inside the download root (the sidecar lives in the post dir).
    if (!isWithinRoot(root, dir)) return null
    const full = join(dir, psdThumbName(psdFileName))
    try {
      await writeFile(full, Buffer.from(data))
      return fcfileUrl(relative(root, full))
    } catch (err) {
      console.error('[psd] saveThumb failed', err)
      return null
    }
  })
  handle('shell:openExternal', async (url) => {
    // Only open web URLs in the external browser — never file:// or other schemes.
    if (/^https?:\/\//i.test(url)) await shell.openExternal(url)
  })
  handle('archive:hasZipPassword', async (dirPath) => !!getSettings().zipPasswords?.[dirPath])

  handle('archive:clearZipPassword', async (dirPath) => {
    const saved = { ...(getSettings().zipPasswords ?? {}) }
    if (!(dirPath in saved)) return
    delete saved[dirPath]
    updateSettings({ zipPasswords: saved })
  })

  handle('archive:extract', async (dirPath, fileName, password) => {
    const zipPath = normalize(join(dirPath, fileName))
    // Only extract zips that live inside the download root.
    if (!isWithinRoot(getSettings().downloadRoot, zipPath) || !/\.zip$/i.test(zipPath)) {
      return { ok: false, reason: 'failed' }
    }
    // Try, in order: what the user just typed, this post's saved password, then
    // every other saved one (creators tend to reuse a password across posts).
    const saved = getSettings().zipPasswords ?? {}
    const candidates = [...new Set([password, saved[dirPath], ...Object.values(saved)].filter(Boolean))]
    try {
      const out = await extractZip(zipPath, candidates as string[])
      if (out.usedPassword && saved[dirPath] !== out.usedPassword) {
        updateSettings({ zipPasswords: { ...saved, [dirPath]: out.usedPassword } })
      }
      await shell.openPath(out.dir)
      return { ok: true, dir: out.dir }
    } catch (err) {
      const reason = err instanceof ExtractError ? err.reason : 'failed'
      console.error(`[archive] extract failed (${reason})`, err)
      return { ok: false, reason }
    }
  })

  handle('posts:list', async () => listPosts())
  handle('posts:files', async (dirPath) => {
    const files = await listPostFiles(dirPath)
    // Mark files the user added (not recorded downloads) as deletable.
    const recorded = recordedFileNames(dirPath)
    return files.map((f) => ({ ...f, deletable: !recorded.has(f.name) }))
  })
  handle('posts:deleteFile', async (dirPath, fileName) => {
    const root = getSettings().downloadRoot
    const full = normalize(join(dirPath, fileName))
    if (!isWithinRoot(root, full)) return false
    // Never delete a recorded download through this path — only user-added files.
    if (recordedFileNames(dirPath).has(fileName)) return false
    try {
      await unlink(full)
      return true
    } catch (err) {
      console.error('[posts] deleteFile failed', err)
      return false
    }
  })

  // Favorites live on the PC so the phone shares them. Each change is pushed as
  // an event, so one made on the phone shows up in the window right away.
  handle('favorites:list', async () => getFavorites().list())
  handle('favorites:set', async (key, on) => {
    const keys = getFavorites().set(key, on)
    emitMainEvent('favorites:changed', keys)
    return keys
  })
  handle('favorites:import', async (keys) => {
    const before = getFavorites().list().length
    const after = getFavorites().merge(Array.isArray(keys) ? keys : [])
    if (after.length !== before) emitMainEvent('favorites:changed', after)
    return after
  })

  // The download form's choices live on the PC too, for the same reason.
  handle('downloadPrefs:get', async () => getDownloadPrefs().get())
  handle('downloadPrefs:set', async (patch) => {
    const valid = parsePrefsPatch(patch)
    if (!valid) throw new Error('invalid download prefs')
    const state = getDownloadPrefs().setPrefs(valid)
    emitMainEvent('downloadPrefs:changed', state)
    return state
  })
  handle('downloadPrefs:setCreators', async (serviceId, creatorIds) => {
    const ids = parseCreatorIds(creatorIds)
    if (!isServiceId(serviceId) || !ids) throw new Error('invalid creator selection')
    const state = getDownloadPrefs().setCreators(serviceId, ids)
    emitMainEvent('downloadPrefs:changed', state)
    return state
  })
  handle('downloadPrefs:import', async (prefs, creatorSel) => {
    const { imported, state } = getDownloadPrefs().importLegacy(prefs, creatorSel)
    if (imported) emitMainEvent('downloadPrefs:changed', state)
    return state
  })

  handle('library:reconcile', async () => reconcileWithDisk())

  handle('app:checkUpdate', async () => checkForUpdate())

  handle('app:getStartupEnabled', async () => isStartupEnabled())
  handle('app:setStartupEnabled', async (enabled) => setStartupEnabled(enabled))
  handle('app:setTrayLabels', async (labels) => setTrayLabels(labels))
  handle('app:copyText', async (text) => {
    if (typeof text === 'string') clipboard.writeText(text.slice(0, 10_000))
  })
  handle('app:openThirdPartyNotices', async () => {
    // Shipped by electron-builder (extraResources); in development, the file
    // `npm run notices` writes.
    const file = app.isPackaged
      ? join(process.resourcesPath, 'THIRD_PARTY_NOTICES.txt')
      : join(app.getAppPath(), 'out', 'THIRD_PARTY_NOTICES.txt')
    if (!existsSync(file)) return false
    return (await shell.openPath(file)) === ''
  })

  // Remote API (phone app over Tailscale). Pairing/revoking is only possible
  // from this window — none of these are remote channels.
  handle('remote:status', async () => syncRemoteServer())
  handle('remote:listDevices', async () => getDeviceStore()?.list() ?? [])
  handle('remote:createPairing', async (name) => createPairing(typeof name === 'string' ? name : ''))
  handle('remote:cancelPairing', async (code) => cancelPairing(String(code)))
  handle('remote:revokeDevice', async (id) => getDeviceStore()?.revoke(String(id)) ?? false)
  handle('remote:tailscaleLogin', async () => openTailscaleLogin())
  handle('remote:tailscaleLogout', async () => logoutTailscale())

  handle('library:backfillAvatars', async () => {
    const missing = creatorsMissingIcon()
    if (missing.length === 0) return 0
    const root = getSettings().downloadRoot
    // Group missing creators by service so listCreators is fetched once each.
    const byService = new Map<ServiceId, Set<string>>()
    for (const m of missing) {
      const set = byService.get(m.serviceId) ?? new Set()
      set.add(m.creatorId)
      byService.set(m.serviceId, set)
    }
    let updated = 0
    for (const [serviceId, creatorIds] of byService) {
      const svc = listServices().find((s) => s.id === serviceId)
      if (!svc) continue
      const ac = new AbortController()
      const ctx = createServiceContext(serviceId, ac.signal)
      // Resolve live icon URLs (needs login; returns [] otherwise — best effort).
      const creators = await listCreatorsWithAdded(svc, ctx).catch(() => [])
      const iconById = new Map(creators.map((c) => [c.creatorId, c.iconUrl]))
      const nameById = new Map(creators.map((c) => [c.creatorId, c.name]))
      for (const creatorId of creatorIds) {
        const iconUrl = iconById.get(creatorId)
        if (!iconUrl) continue
        try {
          const url = await ensureCreatorAvatar(
            serviceId,
            root,
            creatorDir(root, serviceId, getSettings(), {
              creatorId,
              creatorName: nameById.get(creatorId)
            }),
            iconUrl,
            svc.downloadHeaders,
            ac.signal
          )
          if (url) {
            setCreatorIcon(serviceId, creatorId, url)
            updated++
          }
        } catch (err) {
          console.warn(`[avatar] backfill failed for ${serviceId}/${creatorId}`, err)
        }
      }
    }
    return updated
  })

  return api
}
