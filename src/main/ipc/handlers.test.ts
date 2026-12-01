import { describe, expect, it, vi } from 'vitest'
import { IPC_CHANNELS } from '@shared/ipc'

const handled = vi.hoisted(() => [] as string[])

vi.mock('electron', () => ({
  app: { getPath: () => '', isPackaged: false, getAppPath: () => '', quit: vi.fn() },
  clipboard: {},
  dialog: {},
  ipcMain: { handle: (channel: string) => handled.push(channel) },
  shell: {},
  session: { fromPartition: () => ({}) },
  net: {},
  Menu: { buildFromTemplate: () => ({}) },
  Tray: class {},
  nativeImage: {}
}))

const { createMainApi, registerIpcHandlers } = await import('./handlers')

const shared = IPC_CHANNELS.filter((c) => c !== 'window:pinBounds')

describe('main API table', () => {
  it('implements every invoke channel except the window-bound window:pinBounds', () => {
    const api = createMainApi(() => null)
    expect(Object.keys(api).sort()).toEqual([...shared].sort())
    for (const channel of shared) expect(typeof api[channel]).toBe('function')
  })

  it('registers exactly those channels with ipcMain', () => {
    handled.length = 0
    registerIpcHandlers(createMainApi(() => null))
    expect([...handled].sort()).toEqual([...shared].sort())
  })

  it('refuses to start with a channel missing from the table', () => {
    const api = createMainApi(() => null) as Partial<ReturnType<typeof createMainApi>>
    delete api['posts:list']
    expect(() => registerIpcHandlers(api as ReturnType<typeof createMainApi>)).toThrow(/posts:list/)
  })
})
