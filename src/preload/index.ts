import { contextBridge, ipcRenderer } from 'electron'
import type { IpcChannel, IpcEventChannel, IpcEvents, RendererApi } from '@shared/ipc'

const invokeChannels: IpcChannel[] = [
  'services:list',
  'services:openLogin',
  'services:checkAuth',
  'services:clearSession',
  'services:importSessionCookie',
  'creators:list',
  'creators:checkNew',
  'creators:add',
  'creators:remove',
  'download:start',
  'download:cancel',
  'download:status',
  'settings:get',
  'settings:update',
  'settings:pickDownloadRoot',
  'viewer:tree',
  'viewer:openPath',
  'psd:read',
  'psd:exportImage',
  'psd:saveThumb',
  'shell:openExternal',
  'archive:extract',
  'archive:hasZipPassword',
  'archive:clearZipPassword',
  'window:pinBounds',
  'posts:list',
  'posts:files',
  'posts:deleteFile',
  'library:backfillAvatars',
  'library:reconcile',
  'app:checkUpdate',
  'app:getStartupEnabled',
  'app:setStartupEnabled',
  'app:setTrayLabels'
]

const api = {
  on<E extends IpcEventChannel>(event: E, listener: (payload: IpcEvents[E]) => void): () => void {
    const handler = (_e: unknown, payload: IpcEvents[E]): void => listener(payload)
    ipcRenderer.on(event, handler)
    return () => ipcRenderer.removeListener(event, handler)
  }
} as Record<string, unknown>

for (const channel of invokeChannels) {
  api[channel] = (...args: unknown[]) => ipcRenderer.invoke(channel, ...args)
}

contextBridge.exposeInMainWorld('api', api as unknown as RendererApi)
