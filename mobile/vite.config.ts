/**
 * The phone app (Tauri 2 on iOS, see docs/spec/mobile.md). This builds its web
 * UI. `npm run mobile:dev` also serves it in a desktop browser, proxying /api
 * and /media to the PC's remote API so it can be tried without a phone:
 *   FC_REMOTE_TARGET  the API address (default http://127.0.0.1:47823)
 *   FC_DEV_LOGIN      the Tailscale login the tsnet sidecar would add
 *                     (default dev@example.invalid)
 * `tauri ios dev` (src-tauri/) runs it too, setting TAURI_DEV_HOST to this
 * computer's address so the iPhone can load the UI and its live reload.
 */
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

const here = dirname(fileURLToPath(import.meta.url))
const pkg = JSON.parse(readFileSync(resolve(here, '../package.json'), 'utf-8')) as {
  version: string
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'FC_')
  const devHost = process.env.TAURI_DEV_HOST
  const proxy = {
    target: env.FC_REMOTE_TARGET || 'http://127.0.0.1:47823',
    changeOrigin: false,
    headers: { 'Tailscale-User-Login': env.FC_DEV_LOGIN || 'dev@example.invalid' }
  }
  return {
    root: here,
    base: './',
    resolve: {
      alias: {
        '@shared': resolve(here, '../src/shared'),
        '@renderer': resolve(here, '../src/renderer/src')
      }
    },
    plugins: [react()],
    define: { __APP_VERSION__: JSON.stringify(pkg.version) },
    server: {
      port: 5174,
      strictPort: true,
      host: devHost || false,
      hmr: devHost ? { protocol: 'ws', host: devHost, port: 5175 } : undefined,
      proxy: { '/api': proxy, '/media': proxy },
      // The Rust shell and its build output aren't part of the UI.
      watch: { ignored: ['**/src-tauri/**'] }
    },
    // Leave the Tauri CLI's (Rust build) messages on screen.
    clearScreen: false,
    build: { outDir: resolve(here, 'dist'), emptyOutDir: true }
  }
})
