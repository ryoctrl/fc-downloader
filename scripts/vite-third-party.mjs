/**
 * Vite plugin: record which packages from node_modules each build bundles,
 * as out/third-party-<name>.json, for scripts/third-party-notices.mjs.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

export function recordThirdParty(name) {
  return {
    name: 'record-third-party',
    apply: 'build',
    generateBundle(_options, bundle) {
      const ids = new Set()
      for (const output of Object.values(bundle)) {
        for (const id of output.moduleIds ?? []) {
          if (/[\\/]node_modules[\\/]/.test(id)) ids.add(id)
        }
      }
      for (const id of this.getModuleIds?.() ?? []) {
        if (/[\\/]node_modules[\\/]/.test(id)) ids.add(id)
      }
      mkdirSync(resolve('out'), { recursive: true })
      writeFileSync(
        resolve('out', `third-party-${name}.json`),
        JSON.stringify([...ids].sort(), null, 2)
      )
    }
  }
}
