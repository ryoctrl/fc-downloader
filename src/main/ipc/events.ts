/**
 * In-process bus for main -> UI push events (download progress, auth changes,
 * …). Handlers publish here instead of writing to a window directly, so more
 * than one consumer can listen: today the app window (forwardEventsToWindow in
 * handlers.ts), later the remote HTTP API. No Electron imports (unit-tested).
 */
import type { IpcEventChannel, IpcEvents } from '@shared/ipc'

/** One push event: its channel name and that channel's payload. */
export type MainEvent = {
  [E in IpcEventChannel]: { event: E; payload: IpcEvents[E] }
}[IpcEventChannel]

export type MainEventListener = (e: MainEvent) => void

const listeners = new Set<MainEventListener>()

/** Subscribe to every push event. Returns an unsubscribe function. */
export function onMainEvent(listener: MainEventListener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Publish a push event to every subscriber. A throwing subscriber is logged
 *  and skipped so it can't starve the others (or break the caller). */
export function emitMainEvent<E extends IpcEventChannel>(event: E, payload: IpcEvents[E]): void {
  const e = { event, payload } as MainEvent
  for (const listener of [...listeners]) {
    try {
      listener(e)
    } catch (err) {
      console.error(`[events] listener failed for ${event}`, err)
    }
  }
}
