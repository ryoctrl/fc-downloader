/**
 * Phone notifications for finished downloads, only while the app is open (the
 * app doesn't run in the background, and nothing goes through an outside push
 * server). In the iOS app: Tauri's notification plugin. In a browser during
 * development: the Web Notification API.
 * VERIFY (iOS): whether iOS shows the banner while the app is in front; the
 * app also shows its own banner (Home), so the notice isn't lost either way.
 */
import { inTauri } from './platform'

const PREF_KEY = 'fc_notify_done'

/** The "tell me when a download finishes" setting (on unless turned off). */
export function loadNotifyPref(): boolean {
  try {
    return localStorage.getItem(PREF_KEY) !== 'off'
  } catch {
    return true
  }
}

export function saveNotifyPref(on: boolean): void {
  try {
    localStorage.setItem(PREF_KEY, on ? 'on' : 'off')
  } catch {
    /* ignore */
  }
}

export type NotifyPermission = 'granted' | 'denied' | 'default' | 'unsupported'

function webSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window
}

/** The current permission, without asking. */
export async function notifyPermission(): Promise<NotifyPermission> {
  if (inTauri()) {
    const { isPermissionGranted } = await import('@tauri-apps/plugin-notification')
    // The plugin only tells granted or not; "not yet asked" reads as default.
    return (await isPermissionGranted()) ? 'granted' : 'default'
  }
  return webSupported() ? Notification.permission : 'unsupported'
}

/** Ask for permission when it hasn't been answered yet; true when granted. */
export async function requestNotifyPermission(): Promise<boolean> {
  try {
    if (inTauri()) {
      const { isPermissionGranted, requestPermission } =
        await import('@tauri-apps/plugin-notification')
      if (await isPermissionGranted()) return true
      return (await requestPermission()) === 'granted'
    }
    if (!webSupported()) return false
    if (Notification.permission === 'default') await Notification.requestPermission()
    return Notification.permission === 'granted'
  } catch {
    return false
  }
}

/** Show a notification when permitted (silently nothing otherwise). */
export async function showNotification(title: string, body: string): Promise<void> {
  try {
    if (inTauri()) {
      const { isPermissionGranted, sendNotification } =
        await import('@tauri-apps/plugin-notification')
      if (await isPermissionGranted()) sendNotification({ title, body })
      return
    }
    if (webSupported() && Notification.permission === 'granted') new Notification(title, { body })
  } catch {
    /* a notification that can't be shown isn't worth an error */
  }
}
