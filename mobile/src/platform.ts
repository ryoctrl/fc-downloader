/**
 * What differs between the iOS app (Tauri) and a desktop browser (development):
 * how requests are sent and where the connection is kept.
 */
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
