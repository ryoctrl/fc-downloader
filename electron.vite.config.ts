import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import { recordThirdParty } from './scripts/vite-third-party.mjs'

const pkgVersion = JSON.parse(readFileSync(resolve('package.json'), 'utf-8')).version as string

export default defineConfig({
  main: {
    plugins: [recordThirdParty('main')],
    resolve: {
      alias: {
        '@main': resolve('src/main'),
        '@shared': resolve('src/shared')
      }
    }
  },
  preload: {
    plugins: [recordThirdParty('preload')],
    resolve: {
      alias: {
        '@shared': resolve('src/shared')
      }
    }
  },
  renderer: {
    root: 'src/renderer',
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer/src'),
        '@shared': resolve('src/shared')
      }
    },
    plugins: [react(), recordThirdParty('renderer')],
    define: {
      __APP_VERSION__: JSON.stringify(pkgVersion)
    },
    build: {
      rolldownOptions: {
        input: {
          index: resolve('src/renderer/index.html')
        }
      }
    }
  }
})
