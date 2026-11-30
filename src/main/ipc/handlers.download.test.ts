/* The download queue's done events (handlers.ts), with a fake engine. */
import { describe, expect, it, vi } from 'vitest'
import type { MainEvent } from './events'

vi.mock('electron', () => ({
  app: { getPath: () => '', isPackaged: false, getAppPath: () => '', quit: vi.fn() },
  clipboard: {},
  dialog: {},
  ipcMain: { handle: vi.fn() },
  shell: {},
  session: { fromPartition: () => ({}) },
  net: {},
  Menu: { buildFromTemplate: () => ({}) },
  Tray: class {},
  nativeImage: {}
}))

// A run that lasts until cancel() (or finish()) is called.
const engine = vi.hoisted(() => ({ finish: null as null | (() => void) }))
vi.mock('@main/download/engine', () => ({
  DownloadEngine: class {
    private running = false
    isRunning(): boolean {
      return this.running
    }
    cancel(): void {
      engine.finish?.()
    }
    run(): Promise<void> {
      this.running = true
      return new Promise<void>((resolve) => {
        engine.finish = () => {
          this.running = false
          engine.finish = null
          resolve()
        }
      })
    }
  }
}))
vi.mock('@main/storage/settings', () => ({
  getSettings: () => ({ downloadRoot: '/synthetic-root', defaultConcurrency: 3, lastSync: {} }),
  updateSettings: vi.fn()
}))

const { createMainApi } = await import('./handlers')
const { onMainEvent } = await import('./events')

const OPTIONS = { creatorIds: [], skipExisting: true, concurrency: 1, includeKinds: [] }

async function nextDone(events: MainEvent[]): Promise<MainEvent> {
  for (let i = 0; i < 50; i++) {
    const e = events.find((x) => x.event === 'download:done')
    if (e) return e
    await new Promise((r) => setTimeout(r, 5))
  }
  throw new Error('no download:done')
}

describe('download queue', () => {
  it('marks a run the user stopped as canceled, and a finished one not', async () => {
    const api = createMainApi(() => null)
    const events: MainEvent[] = []
    const off = onMainEvent((e) => events.push(e))
    try {
      await api['download:start']('fanbox', OPTIONS)
      engine.finish?.()
      const done = await nextDone(events)
      expect(done.event === 'download:done' && done.payload.canceled).toBeFalsy()

      events.length = 0
      await api['download:start']('fantia', OPTIONS)
      await api['download:cancel']()
      const stopped = await nextDone(events)
      expect(stopped.event === 'download:done' && stopped.payload.canceled).toBe(true)
    } finally {
      off()
    }
  })
})
