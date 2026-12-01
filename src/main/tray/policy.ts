/**
 * Pure decisions behind "keep running in the tray" (no Electron imports, so
 * they're unit-testable). See tray.ts for the wiring.
 */
import type { TrayLabels } from '@shared/types'

/**
 * Whether closing the main window should hide it instead of letting the app
 * quit. Only when the setting is on, a real quit isn't under way (tray "Quit",
 * OS shutdown/log-off, auto-quit), AND the tray icon exists — hiding without a
 * tray would leave the user no way back to the window.
 */
export function shouldHideOnClose(state: {
  closeToTray: boolean
  quitting: boolean
  trayReady: boolean
}): boolean {
  return state.closeToTray && !state.quitting && state.trayReady
}

const MAX_LABEL = 80

/** Validate labels coming from the renderer: non-empty strings, trimmed and
 *  length-capped. Returns null when unusable (the tray then stays absent). */
export function sanitizeTrayLabels(input: unknown): TrayLabels | null {
  if (!input || typeof input !== 'object') return null
  const { open, quit } = input as Record<string, unknown>
  const clean = (v: unknown): string | null => {
    if (typeof v !== 'string') return null
    const s = v.trim().slice(0, MAX_LABEL)
    return s.length > 0 ? s : null
  }
  const o = clean(open)
  const q = clean(quit)
  return o && q ? { open: o, quit: q } : null
}
