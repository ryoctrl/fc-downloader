/**
 * Electron-side wiring of the remote API: owns the paired-device store, the
 * media signer and the download snapshot, and starts/stops the HTTP server to
 * match `AppSettings.remoteAccess` (127.0.0.1:<port> only). See server.ts.
 */
import type { Server } from 'node:http'
import { join } from 'node:path'
import { app } from 'electron'
import type { MainApi } from '@main/ipc/handlers'
import { getSettings } from '@main/storage/settings'
import { serveDownloadedFile } from '@main/storage/serve-file'
import { getThumbnail } from '@main/storage/thumbnails'
import { isValidRemotePort, type RemoteStatus } from '@shared/remote'
import { DeviceStore } from './devices'
import { createRemoteServer } from './server'
import { createMediaSigner } from './sign'
import { createDownloadSnapshot } from './snapshot'

interface Context {
  api: MainApi
  devices: DeviceStore
  server: Server | null
  status: RemoteStatus
}

let ctx: Context | null = null
/** Serializes start/stop so quick settings toggles can't race. */
let chain: Promise<unknown> = Promise.resolve()

/** Set up the remote API (after settings are loaded) and start it if enabled. */
export function initRemote(api: MainApi): void {
  const devices = new DeviceStore(join(app.getPath('userData'), 'remote-devices.json'))
  ctx = { api, devices, server: null, status: { running: false } }
  void syncRemoteServer()
}

export function getRemoteStatus(): RemoteStatus {
  return ctx ? { ...ctx.status } : { running: false }
}

/** The paired-device store (for the settings screen). */
export function getDeviceStore(): DeviceStore | null {
  return ctx?.devices ?? null
}

function listen(server: Server, port: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const onError = (err: Error): void => {
      server.off('listening', onListening)
      reject(err)
    }
    const onListening = (): void => {
      server.off('error', onError)
      resolve()
    }
    server.once('error', onError)
    server.once('listening', onListening)
    server.listen(port, '127.0.0.1')
  })
}

function close(server: Server): Promise<void> {
  return new Promise((resolve) => {
    server.close(() => resolve())
    server.closeAllConnections()
  })
}

/** Start, stop or move the server to match the current settings. */
export function syncRemoteServer(): Promise<RemoteStatus> {
  const run = async (): Promise<RemoteStatus> => {
    if (!ctx) return { running: false }
    const c = ctx
    const cfg = getSettings().remoteAccess
    const want = cfg?.enabled && isValidRemotePort(cfg.port) ? cfg.port : null
    if (c.server && c.status.port !== want) {
      await close(c.server)
      c.server = null
      c.status = { running: false }
    }
    if (want === null) c.status = { running: false }
    if (want !== null && !c.server) {
      const snapshot = createDownloadSnapshot()
      const server = createRemoteServer({
        api: c.api,
        authenticate: (token, login) => c.devices.authenticate(token, login),
        signer: createMediaSigner(),
        getRoot: () => getSettings().downloadRoot,
        serveFile: (abs, range, w) => serveDownloadedFile(abs, range, w, getThumbnail),
        snapshot: () => snapshot.get(),
        version: app.getVersion()
      })
      server.on('close', () => snapshot.dispose())
      try {
        await listen(server, want)
        c.server = server
        c.status = { running: true, port: want }
      } catch (err) {
        snapshot.dispose()
        const code = (err as NodeJS.ErrnoException).code
        console.error('[remote] could not listen', err)
        c.status = {
          running: false,
          port: want,
          error: code === 'EADDRINUSE' ? 'portInUse' : 'failed'
        }
      }
    }
    return { ...c.status }
  }
  const next = chain.then(run, run)
  chain = next.catch(() => undefined)
  return next
}

/** Stop the server (app quit). */
export function stopRemoteServer(): void {
  if (ctx?.server) {
    ctx.server.close()
    ctx.server.closeAllConnections()
    ctx.server = null
    ctx.status = { running: false }
  }
}
