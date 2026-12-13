import { join } from 'node:path'
import { app, BrowserWindow, ipcMain, shell, webContents } from 'electron'
import { createMainApi, forwardEventsToWindow, registerIpcHandlers } from './ipc/handlers'
import { initDb, closeDb } from './storage/db'
import { getSettings, initSettings, updateSettings } from './storage/settings'
import { initFavorites } from './storage/favorites'
import { initDownloadPrefs } from './storage/downloadPrefs'
import { registerFcfileHandler, registerFcfileScheme } from './protocol/fcfile'
import { registerFciconHandler, registerFciconScheme } from './protocol/fcicon'
import { keepPopupInApp } from './webview/popup'
import { hideToTrayOnClose, initTray, markQuitting, showMainWindow } from './tray/tray'
import { initRemote, stopRemoteServer } from './remote'

// Privileged-scheme registration must happen before the app is ready.
registerFcfileScheme()
registerFciconScheme()

// One instance per userData directory. Two instances would race on the JSON
// ledger/settings writes, and with "keep running in the tray" a second launch
// (clicking the shortcut while the app sits in the tray) is easy to trigger —
// so it just brings the existing window forward and exits.
const gotSingleInstanceLock = app.requestSingleInstanceLock()
if (!gotSingleInstanceLock) app.quit()

let mainWindow: BrowserWindow | null = null

/**
 * Mouse side-button (X1/X2) history navigation, injected into a service
 * <webview>. Chromium hands these buttons to the *focused page* as a plain
 * mouseup (button 3/4) rather than a window-level WM_APPCOMMAND, and while the
 * user browses a support site the guest holds focus — so neither the host
 * window's `app-command` nor its own mouseup listener ever sees them. The guest
 * has no default back/forward behaviour of its own, so we add it here.
 * Re-applied on every navigation (each document gets a fresh window).
 */
const WEBVIEW_MOUSE_NAV = `(() => {
  if (window.__fcMouseNav) return
  window.__fcMouseNav = true
  window.addEventListener('mouseup', (e) => {
    if (e.button === 3) { e.preventDefault(); history.back() }
    else if (e.button === 4) { e.preventDefault(); history.forward() }
  }, true)
})()`

// Attaching a <webview> drops the window out of a Windows "snapped" (Aero Snap
// half-screen) state, resetting its size/position. When the renderer is about
// to mount a service <webview> it calls window:pinBounds; for a short window
// after that we restore the captured bounds instead of saving the un-snapped
// ones, so a snapped layout survives navigating to a service screen.
let pinnedBounds: { x: number; y: number; width: number; height: number } | null = null
let pinUntil = 0

function createWindow(): void {
  // Restore the last window size/position so it never reverts to a default size.
  const saved = getSettings().windowBounds
  mainWindow = new BrowserWindow({
    width: saved?.width ?? 1280,
    height: saved?.height ?? 800,
    x: saved?.x,
    y: saved?.y,
    minWidth: 640,
    minHeight: 480,
    show: false,
    autoHideMenuBar: true,
    // Dev: show the app icon on the window/taskbar (packaged builds use the exe
    // icon from electron-builder, where build/ isn't bundled).
    icon: process.env.ELECTRON_RENDERER_URL ? join(__dirname, '../../build/icon.png') : undefined,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false,
      // Required so the renderer can embed <webview> tags for service logins.
      webviewTag: true
    }
  })

  mainWindow.on('ready-to-show', () => mainWindow?.show())

  // "Keep running in the tray": closing hides the window instead (the renderer
  // keeps running, so downloads and the daily schedule continue).
  const win = mainWindow
  win.on('close', (e) => {
    if (hideToTrayOnClose(win)) e.preventDefault()
  })
  // OS shutdown / restart / log-off (Windows) must really close, not hide.
  win.on('query-session-end', markQuitting)
  win.on('session-end', markQuitting)
  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null
  })

  // Persist size/position (debounced) so it's restored on the next launch.
  let saveTimer: ReturnType<typeof setTimeout> | null = null
  const saveBounds = (): void => {
    if (!mainWindow || mainWindow.isMinimized() || mainWindow.isMaximized()) return
    const b = mainWindow.getBounds()
    updateSettings({ windowBounds: { width: b.width, height: b.height, x: b.x, y: b.y } })
  }
  const scheduleSaveBounds = (): void => {
    if (saveTimer) clearTimeout(saveTimer)
    saveTimer = setTimeout(saveBounds, 500)
  }
  const onBoundsChanged = (): void => {
    if (!mainWindow) return
    // During the post-navigation pin window, a bounds change is the webview
    // attach un-snapping us — restore the pinned bounds instead of saving.
    if (pinnedBounds && Date.now() < pinUntil) {
      const b = mainWindow.getBounds()
      if (
        b.x !== pinnedBounds.x ||
        b.y !== pinnedBounds.y ||
        b.width !== pinnedBounds.width ||
        b.height !== pinnedBounds.height
      ) {
        mainWindow.setBounds(pinnedBounds)
      }
      return
    }
    scheduleSaveBounds()
  }
  mainWindow.on('resize', onBoundsChanged)
  mainWindow.on('move', onBoundsChanged)
  mainWindow.on('close', saveBounds)

  // Open target=_blank links in the system browser, not new Electron windows.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url)
    return { action: 'deny' }
  })

  // Same for links inside the embedded service <webview>s (e.g. a creator's
  // X / social link). A target=_blank / window.open there otherwise does
  // nothing — the popup is swallowed — so route it to the system browser.
  // Exception: sign-in popups (e.g. Patreon's "Continue with Google") and
  // same-site scripted popup windows open in-app on the guest's session, so the
  // login lands in the service's cookie jar and can report back to its opener
  // (see keepPopupInApp). Regular in-webview navigation is left untouched.
  mainWindow.webContents.on('did-attach-webview', (_event, guest) => {
    routeGuestPopups(guest)
    // Give the guest page mouse back/forward (see WEBVIEW_MOUSE_NAV).
    guest.on('dom-ready', () => {
      void guest.executeJavaScript(WEBVIEW_MOUSE_NAV, true).catch(() => {
        /* best-effort: the page may be navigating away */
      })
    })
  })

  // Some mice/drivers send the side buttons as WM_APPCOMMAND instead, which
  // surfaces here rather than as a page mouse event. Kept alongside the guest
  // injection above so both input paths work.
  mainWindow.on('app-command', (_e, command) => {
    if (command !== 'browser-backward' && command !== 'browser-forward') return
    const wc = webContents.getFocusedWebContents()
    if (!wc || wc.getType() !== 'webview') return
    if (command === 'browser-backward' && wc.canGoBack()) wc.goBack()
    else if (command === 'browser-forward' && wc.canGoForward()) wc.goForward()
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

/**
 * Window-open policy for a service guest (and for in-app popups it opens):
 * sign-in popups (and same-site scripted popup windows) open in-app on the
 * opener's session; anything else http(s) goes to the system browser.
 */
function routeGuestPopups(contents: Electron.WebContents): void {
  contents.setWindowOpenHandler(({ url, disposition }) => {
    if (keepPopupInApp(contents.getURL(), url, disposition)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 520,
          height: 720,
          autoHideMenuBar: true,
          webPreferences: {
            session: contents.session,
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true
          }
        }
      }
    }
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  contents.on('did-create-window', (win) => routeGuestPopups(win.webContents))
}

app.on('second-instance', () => {
  if (mainWindow) showMainWindow()
  else if (app.isReady()) createWindow()
})

// Any real quit (tray "Quit", Cmd+Q, app.quit()) lets the window close.
app.on('before-quit', markQuitting)

app.whenReady().then(() => {
  if (!gotSingleInstanceLock) return
  const userData = app.getPath('userData')
  // Default under Documents (not the noisy Downloads folder).
  const defaultDownloadRoot = join(app.getPath('documents'), 'fc-downloader')
  initDb(userData)
  initSettings(userData, defaultDownloadRoot)
  initFavorites(userData)
  initDownloadPrefs(userData)
  registerFcfileHandler() // after settings: the handler reads the download root
  registerFciconHandler()
  const api = createMainApi(() => mainWindow)
  registerIpcHandlers(api)
  forwardEventsToWindow(() => mainWindow)
  initRemote(api) // phone app over Tailscale; listens only when enabled

  // Capture the current (possibly snapped) bounds just before the renderer
  // mounts a service <webview>, so onBoundsChanged can restore them if the
  // attach un-snaps the window.
  ipcMain.handle('window:pinBounds', () => {
    if (!mainWindow || mainWindow.isMaximized() || mainWindow.isMinimized()) return
    pinnedBounds = mainWindow.getBounds()
    pinUntil = Date.now() + 1500
  })

  initTray(() => mainWindow)
  createWindow()

  app.on('activate', () => {
    if (mainWindow) showMainWindow()
    else if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('will-quit', () => {
  stopRemoteServer()
  closeDb()
})
