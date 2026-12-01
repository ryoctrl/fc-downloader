/**
 * Build the Tailscale sidecar (sidecar/tsnet, Go) for the current OS into
 * sidecar/tsnet/bin/, which electron-builder ships as resources/tsnet/.
 * macOS gets a universal binary (amd64 + arm64 via lipo) to match the
 * universal .dmg. Requires Go (see sidecar/tsnet/go.mod for the version).
 *
 * Run with: npm run build:sidecar
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'

const dir = resolve('sidecar/tsnet')
const out = join(dir, 'bin')
const exe = process.platform === 'win32' ? 'fc-tsnet.exe' : 'fc-tsnet'

try {
  rmSync(out, { recursive: true, force: true })
} catch (err) {
  // Windows refuses to delete a running executable (the dev app starts it).
  if (err.code === 'EPERM' || err.code === 'EBUSY') {
    console.error(
      `${exe} is in use (is the dev app running with remote access on?). Quit it and run again.`
    )
    process.exit(1)
  }
  throw err
}
mkdirSync(out, { recursive: true })

function build(target, goarch) {
  const env = { ...process.env, CGO_ENABLED: '0' }
  if (goarch) env.GOARCH = goarch
  execFileSync('go', ['build', '-trimpath', '-ldflags=-s -w', '-o', target, '.'], {
    cwd: dir,
    env,
    stdio: 'inherit'
  })
}

if (process.platform === 'darwin') {
  const amd = join(out, 'fc-tsnet-amd64')
  const arm = join(out, 'fc-tsnet-arm64')
  build(amd, 'amd64')
  build(arm, 'arm64')
  execFileSync('lipo', ['-create', '-output', join(out, exe), amd, arm], { stdio: 'inherit' })
  rmSync(amd)
  rmSync(arm)
} else {
  build(join(out, exe))
}
console.log(`built ${join(out, exe)}`)
