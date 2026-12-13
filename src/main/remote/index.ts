/**
 * Electron-side wiring of the remote API: owns the paired-device store, the
 * media signer and the download snapshot, starts/stops the HTTP server
 * (127.0.0.1:<port> only, see server.ts) to match `AppSettings.remoteAccess`,
 * and runs the app's own Tailscale device (tailscale.ts) that publishes it to
 * the user's tailnet. Status changes are pushed as the `remote:status` event.
 */
import type { Server } from 'node:http'
import { join } from 'node:path'
import { app, shell } from 'electron'
import { emitMainEvent } from '@main/ipc/events'
import type { MainApi } from '@main/ipc/handlers'
import { getSettings } from '@main/storage/settings'
import { serveDownloadedFile } from '@main/storage/serve-file'
import { getThumbnail, VIDEO_THUMBNAILS } from '@main/storage/thumbnails'
import {
  buildPairLink,
  isValidRemotePort,
  TAILSCALE_HOSTNAME,
  type RemotePairing,
  type RemoteStatus
} from '@shared/remote'
import { DeviceStore } from './devices'
import { PairingCodes } from './pairing'
import { createRemoteServer } from './server'
import { createMediaSigner } from './sign'
import { createDownloadSnapshot } from './snapshot'
import { TailscaleNode } from './tailscale'

type LocalStatus = Omit<RemoteStatus, 'tailscale'>

interface Context {
  api: MainApi
  devices: DeviceStore
  pairing: PairingCodes
  tailscale: TailscaleNode
  server: Server | null
  local: LocalStatus
}

let ctx: Context | null = null
/** Serializes start/stop so quick settings toggles can't race. */
let chain: Promise<unknown> = Promise.resolve()

function sidecarPath(): string {
  const exe = process.platform === 'win32' ? 'fc-tsnet.exe' : 'fc-tsnet'
  // Packaged: electron-builder extraResources; dev: npm run build:sidecar.
  return app.isPackaged
    ? join(process.resourcesPath, 'tsnet', exe)
    : join(app.getAppPath(), 'sidecar', 'tsnet', 'bin', exe)
}

/** Set up the remote API (after settings are loaded) and start it if enabled. */
export function initRemote(api: MainApi): void {
  const userData = app.getPath('userData')
  const tailscale = new TailscaleNode({
    binPath: sidecarPath(),
    stateDir: join(userData, 'tailscale'),
    hostname: TAILSCALE_HOSTNAME,
    onChange: () => emitMainEvent('remote:status', getRemoteStatus())
  })
  const devices = new DeviceStore(join(userData, 'remote-devices.json'))
  ctx = {
    api,
    devices,
    pairing: new PairingCodes(),
    tailscale,
    server: null,
    local: { running: false }
  }
  void syncRemoteServer()
}

export function getRemoteStatus(): RemoteStatus {
  if (!ctx) return { running: false, tailscale: { state: 'off' } }
  return { ...ctx.local, tailscale: ctx.tailscale.get() }
}

/** The paired-device store (for the settings screen). */
export function getDeviceStore(): DeviceStore | null {
  return ctx?.devices ?? null
}

/**
 * Start pairing a phone: a one-time code (valid PAIRING_TTL_MS) and, once the
 * app's Tailscale device is connected, the QR link carrying it with the URL.
 */
export function createPairing(name: string): RemotePairing | null {
  if (!ctx) return null
  const { code, expiresAt } = ctx.pairing.create(name)
  const ts = ctx.tailscale.get()
  const link =
    ts.state === 'running' && ts.dnsName ? buildPairLink(`https://${ts.dnsName}`, code) : null
  return { code, expiresAt: new Date(expiresAt).toISOString(), link }
}

/** Withdraw an unused pairing code (the settings panel was closed). */
export function cancelPairing(code: string): void {
  ctx?.pairing.cancel(code)
}

/** Open the Tailscale approval page in the browser. Returns false when there
 *  is no login URL right now (a fresh one is requested; the status event
 *  brings it). */
export async function openTailscaleLogin(): Promise<boolean> {
  const ts = ctx?.tailscale.get()
  if (ts?.state === 'needsLogin' && ts.authURL) {
    await shell.openExternal(ts.authURL)
    return true
  }
  ctx?.tailscale.requestLogin()
  return false
}

/** Log the app's device out of the tailnet. */
export function logoutTailscale(): void {
  ctx?.tailscale.logout()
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

/** Start, stop or move the server (and the Tailscale device) to match the
 *  current settings. */
export function syncRemoteServer(): Promise<RemoteStatus> {
  const run = async (): Promise<RemoteStatus> => {
    if (!ctx) return getRemoteStatus()
    const c = ctx
    const cfg = getSettings().remoteAccess
    const want = cfg?.enabled && isValidRemotePort(cfg.port) ? cfg.port : null
    if (c.server && c.local.port !== want) {
      c.tailscale.stop()
      await close(c.server)
      c.server = null
      c.local = { running: false }
    }
    if (want === null) {
      c.tailscale.stop()
      c.local = { running: false }
    }
    if (want !== null && !c.server) {
      const snapshot = createDownloadSnapshot()
      const server = createRemoteServer({
        api: c.api,
        authenticate: (token, login) => c.devices.authenticate(token, login),
        signer: createMediaSigner(),
        getRoot: () => getSettings().downloadRoot,
        serveFile: (abs, range, w) => serveDownloadedFile(abs, range, w, getThumbnail),
        snapshot: () => snapshot.get(),
        pair: (code, login) => {
          const name = c.pairing.consume(code)
          if (name === null) return null
          const { device, token } = c.devices.create(name, login)
          return { token, device: device.name }
        },
        // Only the account that approved the app's Tailscale device. While the
        // owner isn't known (the device isn't connected), requests can only
        // come from this PC itself, so the device token alone decides.
        isAllowedLogin: (login) => {
          const owner = c.tailscale.get().owner
          return !owner || owner.toLowerCase() === login.toLowerCase()
        },
        version: app.getVersion(),
        features: ['downloadPrefs', ...(VIDEO_THUMBNAILS ? ['videoThumbnails'] : [])]
      })
      server.on('close', () => snapshot.dispose())
      try {
        await listen(server, want)
        c.server = server
        c.local = { running: true, port: want }
        c.tailscale.start(want)
      } catch (err) {
        snapshot.dispose()
        c.tailscale.stop()
        const code = (err as NodeJS.ErrnoException).code
        console.error('[remote] could not listen', err)
        c.local = {
          running: false,
          port: want,
          error: code === 'EADDRINUSE' ? 'portInUse' : 'failed'
        }
      }
    }
    const status = getRemoteStatus()
    emitMainEvent('remote:status', status)
    return status
  }
  const next = chain.then(run, run)
  chain = next.catch(() => undefined)
  return next
}

/** Stop the server and the Tailscale device (app quit). */
export function stopRemoteServer(): void {
  if (!ctx) return
  ctx.tailscale.stop()
  if (ctx.server) {
    ctx.server.close()
    ctx.server.closeAllConnections()
    ctx.server = null
  }
  ctx.local = { running: false }
}
