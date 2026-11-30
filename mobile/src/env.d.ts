/// <reference types="vite/client" />

declare global {
  /** App version, injected from package.json at build time (mobile/vite.config.ts). */
  const __APP_VERSION__: string
}

export {}
