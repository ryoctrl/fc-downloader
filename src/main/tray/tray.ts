/**
 * "Keep running in the tray when the window is closed" (opt-in setting
 * `closeToTray`). While it's on, a tray icon is shown and closing the main
 * window only hides it, so running downloads and the daily schedule (which
 * lives in the renderer — the window is hidden, not destroyed) keep going. The
 * tray menu reopens the window or quits for real.
 *
 * Menu labels come from the renderer (`app:setTrayLabels`) so every UI string
 * stays in the renderer's i18n tables. Until they arrive there is no tray, and
 * closing the window quits as before (see shouldHideOnClose).
 */
import { join } from 'node:path'
import { app, Menu, nativeImage, Tray, type BrowserWindow, type NativeImage } from 'electron'
import type { TrayLabels } from '@shared/types'
import { getSettings } from '@main/storage/settings'
import { sanitizeTrayLabels, shouldHideOnClose } from './policy'

let tray: Tray | null = null
let labels: TrayLabels | null = null
let quitting = false
/** The window is hidden because we closed it to the tray (not, e.g., before
 *  its first `ready-to-show`). */
let hiddenToTray = false
let getWindow: () => BrowserWindow | null = () => null

/** Wire the tray to the main window. Call once, after settings are loaded. */
export function initTray(windowGetter: () => BrowserWindow | null): void {
  getWindow = windowGetter
  syncTray()
}

/** A real quit is under way: closing the window must no longer just hide it. */
export function markQuitting(): void {
  quitting = true
}

/**
 * Window `close` handler: when the setting is on and the tray is up, hide the
 * window instead of closing it. Returns whether it did (the caller then
 * cancels the close).
 */
export function hideToTrayOnClose(win: BrowserWindow): boolean {
  const hide = shouldHideOnClose({
    closeToTray: !!getSettings().closeToTray,
    quitting,
    trayReady: tray !== null
  })
  if (hide) {
    hiddenToTray = true
    win.hide()
  }
  return hide
}

/** Bring the (possibly hidden or minimized) main window to the front. */
export function showMainWindow(): void {
  const win = getWindow()
  if (!win) return
  hiddenToTray = false
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}

/** Store the renderer's labels and (re)build the tray with them. */
export function setTrayLabels(input: unknown): void {
  const next = sanitizeTrayLabels(input)
  if (!next) return
  labels = next
  syncTray()
}

/** Create/update/remove the tray icon to match the setting and the labels. */
export function syncTray(): void {
  const want = !!getSettings().closeToTray && labels !== null
  if (!want || !labels) {
    if (tray) {
      tray.destroy()
      tray = null
    }
    // Never leave the window hidden with no tray to bring it back.
    if (hiddenToTray) showMainWindow()
    return
  }
  if (!tray) {
    tray = new Tray(trayImage())
    tray.setToolTip('fc-downloader')
    tray.on('click', showMainWindow)
  }
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: labels.open, click: showMainWindow },
      { type: 'separator' },
      {
        label: labels.quit,
        click: () => {
          markQuitting()
          app.quit()
        }
      }
    ])
  )
}

/**
 * The app icon at tray size. Packaged builds ship copies under
 * resources/tray/ (electron-builder `extraResources`, real files outside the
 * asar); in dev they're read from build/. Windows gets the multi-size .ico (the
 * OS picks the size for the current DPI); elsewhere the PNG is scaled down.
 */
function trayImage(): NativeImage | string {
  const dir = app.isPackaged ? join(process.resourcesPath, 'tray') : join(app.getAppPath(), 'build')
  if (process.platform === 'win32') return join(dir, 'icon.ico')
  return nativeImage
    .createFromPath(join(dir, 'icon.png'))
    .resize({ width: 16, height: 16, quality: 'best' })
}
