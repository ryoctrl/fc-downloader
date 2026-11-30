/**
 * What differs between the iOS app (Tauri) and a desktop browser (development):
 * how requests are sent and where the connection is kept.
 */
import { parsePairLink } from '@shared/remote'
import type { Connection, FetchFn } from './remote'

/** Running inside the Tauri app (as opposed to a browser during development). */
export function inTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

/**
 * fetch for the remote API. In the app, Tauri's HTTP plugin sends requests from
 * the native side (so the WebView's cross-origin rules don't apply); in a
 * browser, the dev server proxies /api to the PC.
 */
export async function getFetch(): Promise<FetchFn> {
  if (inTauri()) {
    const { fetch } = await import('@tauri-apps/plugin-http')
    return (input, init) => fetch(input, init)
  }
  return (input, init) => window.fetch(input, init)
}

/** In a browser during development, the dev server itself is the "PC". */
export function defaultBaseUrl(): string {
  return inTauri() ? '' : window.location.origin
}

/** Where a browser during development (and older app builds) kept the connection. */
const KEY = 'fc_remote_connection'

function parseConnection(raw: string | null | undefined): Connection | null {
  try {
    const v = JSON.parse(raw ?? 'null') as Partial<Connection> | null
    return v && typeof v.baseUrl === 'string' && typeof v.token === 'string'
      ? { baseUrl: v.baseUrl, token: v.token }
      : null
  } catch {
    return null
  }
}

/** The connection, read once at startup (initConnectionStore). */
let current: Connection | null = null

async function invokeCommand<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core')
  return invoke<T>(cmd, args)
}

/**
 * Load the saved PC URL and device token before the UI starts. In the app it
 * lives in the iOS Keychain (src-tauri/src/connection.rs); one left in the web
 * view's storage is moved there. In a browser during development, localStorage.
 * VERIFY (iOS): Keychain read / write on a device.
 */
export async function initConnectionStore(): Promise<void> {
  const local = parseConnection(localStorage.getItem(KEY))
  if (!inTauri()) {
    current = local
    return
  }
  try {
    current = parseConnection(await invokeCommand<string | null>('connection_load'))
    if (!current && local) {
      await invokeCommand('connection_save', { value: JSON.stringify(local) })
      current = local
    }
    localStorage.removeItem(KEY)
  } catch (err) {
    // No Keychain (unexpected): keep working from the local copy.
    console.error('[connection] keychain unavailable', err)
    current = local
  }
}

/** The saved PC URL and device token (see initConnectionStore). */
export function loadConnection(): Connection | null {
  return current
}

export function saveConnection(c: Connection): void {
  current = c
  if (!inTauri()) {
    localStorage.setItem(KEY, JSON.stringify(c))
    return
  }
  invokeCommand('connection_save', { value: JSON.stringify(c) }).catch((err) => {
    console.error('[connection] keychain save failed', err)
    localStorage.setItem(KEY, JSON.stringify(c))
  })
}

export function clearConnection(): void {
  current = null
  localStorage.removeItem(KEY)
  if (inTauri()) {
    invokeCommand('connection_clear').catch((err) =>
      console.error('[connection] keychain clear failed', err)
    )
  }
}

/** Whether this build can scan a QR code with the camera: the app on a phone
 *  (the scanner plugin exists only there, not in a desktop build of the shell). */
export function canScan(): boolean {
  return inTauri() && /iPhone|iPad|iPod|Android/i.test(navigator.userAgent)
}

/**
 * Scan a QR code with the camera (Tauri barcode scanner); the text, or null
 * when the user cancelled or camera access was refused.
 */
export async function scanQr(): Promise<string | null> {
  if (!inTauri()) return null
  const { scan, Format, checkPermissions, requestPermissions } =
    await import('@tauri-apps/plugin-barcode-scanner')
  let permission = await checkPermissions()
  if (permission !== 'granted') permission = await requestPermissions()
  if (permission !== 'granted') return null
  try {
    return (await scan({ windowed: false, formats: [Format.QRCode] })).content
  } catch {
    return null
  }
}

/**
 * Call `handler` with each pairing link the app is opened with
 * (`fcdl://pair?...` from the iPhone camera, via Tauri's deep-link plugin). In a
 * browser during development, a `?pair=<link>` query parameter does the same.
 * Returns a function that stops listening.
 */
export function listenPairLinks(
  handler: (link: { baseUrl: string; code: string }) => void
): () => void {
  const take = (urls: string[] | null | undefined): void => {
    for (const u of urls ?? []) {
      const link = parsePairLink(u)
      if (link) {
        handler(link)
        return
      }
    }
  }
  if (!inTauri()) {
    const params = new URLSearchParams(window.location.search)
    take([params.get('pair') ?? ''])
    return () => undefined
  }
  let stop: (() => void) | null = null
  let stopped = false
  void import('@tauri-apps/plugin-deep-link').then(async ({ getCurrent, onOpenUrl }) => {
    take(await getCurrent())
    const unlisten = await onOpenUrl(take)
    if (stopped) unlisten()
    else stop = unlisten
  })
  return () => {
    stopped = true
    stop?.()
  }
}
