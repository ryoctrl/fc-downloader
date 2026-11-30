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

const KEY = 'fc_remote_connection'

/**
 * The saved PC URL and device token.
 * VERIFY (iOS): this uses the WebView's localStorage (inside the app's sandbox).
 * When the Tauri shell is added on the Mac, move the token to the iOS Keychain
 * (docs/spec/mobile.md).
 */
export function loadConnection(): Connection | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Connection> | null
    return v && typeof v.baseUrl === 'string' && typeof v.token === 'string'
      ? { baseUrl: v.baseUrl, token: v.token }
      : null
  } catch {
    return null
  }
}

export function saveConnection(c: Connection): void {
  localStorage.setItem(KEY, JSON.stringify(c))
}

export function clearConnection(): void {
  localStorage.removeItem(KEY)
}

/** Whether this build can scan a QR code with the camera (the iOS app). */
export function canScan(): boolean {
  return inTauri()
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
