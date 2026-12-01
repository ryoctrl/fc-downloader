/**
 * Runs the tsnet sidecar (sidecar/tsnet → resources/tsnet/fc-tsnet[.exe]),
 * which joins the user's tailnet as the device "fc-downloader" and forwards
 * HTTPS from the tailnet to the remote API on 127.0.0.1:<port>. The first run
 * needs the user to approve the device in the browser (status.authURL); the
 * device keys live in <userData>/tailscale. No Electron imports: the binary
 * path and state dir are passed in.
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import type { TailscaleStatus } from '@shared/remote'
import { parseSidecarLine, toTailscaleStatus } from './tailscale-status'

export interface TailscaleNodeOptions {
  binPath: string
  stateDir: string
  hostname: string
  onChange(status: TailscaleStatus): void
}

/** Back-off before restarting a sidecar that exited on its own. */
const RESTART_DELAYS_MS = [2_000, 5_000, 15_000, 60_000]

export class TailscaleNode {
  private proc: ChildProcess | null = null
  private port: number | null = null
  private status: TailscaleStatus = { state: 'off' }
  private restartTimer: ReturnType<typeof setTimeout> | null = null
  private failures = 0

  constructor(private readonly opts: TailscaleNodeOptions) {}

  get(): TailscaleStatus {
    return { ...this.status }
  }

  /** Run the device, forwarding to the API on 127.0.0.1:<port>. */
  start(port: number): void {
    if (this.port === port && (this.proc || this.restartTimer)) return
    this.stop()
    this.port = port
    this.failures = 0
    this.spawnNow()
  }

  /** Leave the tailnet for now (the device stays registered for next time). */
  stop(): void {
    this.port = null
    if (this.restartTimer) clearTimeout(this.restartTimer)
    this.restartTimer = null
    const p = this.proc
    this.proc = null
    if (p) {
      p.stdin?.end() // the sidecar exits on stdin EOF
      setTimeout(() => {
        if (p.exitCode === null) p.kill()
      }, 3_000).unref()
    }
    this.set({ state: 'off' })
  }

  /** Ask for a fresh login URL (e.g. after the previous one expired). */
  requestLogin(): void {
    this.send({ cmd: 'login' })
  }

  /** Log the device out of the tailnet; using it again needs a new approval. */
  logout(): void {
    this.send({ cmd: 'logout' })
  }

  private send(msg: unknown): void {
    if (this.proc?.stdin?.writable) this.proc.stdin.write(JSON.stringify(msg) + '\n')
  }

  private set(next: TailscaleStatus): void {
    const changed = JSON.stringify(next) !== JSON.stringify(this.status)
    this.status = next
    if (changed) this.opts.onChange(this.get())
  }

  private spawnNow(): void {
    const port = this.port
    if (port === null) return
    if (!existsSync(this.opts.binPath)) {
      this.set({ state: 'unavailable' })
      return
    }
    this.set({ state: 'starting' })
    const child = spawn(
      this.opts.binPath,
      [
        '--dir',
        this.opts.stateDir,
        '--hostname',
        this.opts.hostname,
        '--backend',
        `127.0.0.1:${port}`
      ],
      { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true }
    )
    this.proc = child
    let buf = ''
    child.stdout?.setEncoding('utf8')
    child.stdout?.on('data', (chunk: string) => {
      buf += chunk
      let nl: number
      while ((nl = buf.indexOf('\n')) >= 0) {
        const msg = parseSidecarLine(buf.slice(0, nl))
        buf = buf.slice(nl + 1)
        if (msg && this.proc === child) {
          if (msg.state === 'Running') this.failures = 0
          this.set(toTailscaleStatus(msg))
        }
      }
    })
    child.stderr?.setEncoding('utf8')
    child.stderr?.on('data', (chunk: string) =>
      console.warn('[tailscale]', chunk.trim().slice(0, 500))
    )
    child.on('error', (err) => console.error('[tailscale] sidecar failed to start', err))
    child.on('exit', (code) => {
      if (this.proc !== child) return // stopped or replaced on purpose
      this.proc = null
      if (this.port === null) return
      const delay = RESTART_DELAYS_MS[Math.min(this.failures, RESTART_DELAYS_MS.length - 1)]
      this.failures++
      this.set({ state: 'error', error: `sidecar exited (${code ?? 'signal'})` })
      this.restartTimer = setTimeout(() => {
        this.restartTimer = null
        this.spawnNow()
      }, delay)
    })
  }
}
