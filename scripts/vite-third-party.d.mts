import type { Plugin } from 'vite'

/** Record the node_modules packages a build bundles (out/third-party-<name>.json). */
export function recordThirdParty(name: string): Plugin
