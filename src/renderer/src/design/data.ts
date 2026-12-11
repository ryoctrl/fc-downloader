/*
 * fc-downloader — static design metadata for the supported services.
 *
 * The post/creator content is no longer mocked here — the library reads real
 * downloaded posts via posts:list (see design/library.ts). Only the per-service
 * branding (hue / monogram / host) and small utilities remain.
 */
import type { DesignService, ServiceId } from './types'

const SERVICES: DesignService[] = [
  { id: 'fantia', name: 'Fantia', mark: 'ƒ', hue: 348, note: 'fantia.jp' },
  { id: 'fanbox', name: 'pixiv FANBOX', mark: 'B', hue: 205, note: 'fanbox.cc' },
  { id: 'patreon', name: 'Patreon', mark: 'P', hue: 14, note: 'patreon.com' },
  { id: 'cien', name: 'ci-en', mark: 'C', hue: 150, note: 'ci-en.net' }
]

/* Binary units, with the decimals each one shows. */
const SIZE_UNITS: [unit: string, digits: number][] = [
  ['KB', 0],
  ['MB', 0],
  ['GB', 1],
  ['TB', 2]
]

/**
 * Human-readable size from MB: "205 KB", "29 MB", "48.5 GB", "1.23 TB".
 * A unit is used only while its rounded value stays below 1024, so 1023.6 MB
 * reads "1.0 GB" rather than "1024 MB".
 */
export function fmtSize(mb: number): string {
  if (!(mb > 0)) return '0 MB'
  let v = mb * 1024
  for (let i = 0; ; i++) {
    const [unit, digits] = SIZE_UNITS[i]
    const s = v.toFixed(digits)
    if (Number(s) < 1024 || i === SIZE_UNITS.length - 1) return `${s} ${unit}`
    v /= 1024
  }
}

/** Count with thousands separators: 17854 -> "17,854". */
export const fmtCount = (n: number): string => n.toLocaleString('en-US')

export const FC = {
  SERVICES,
  fmtSize,
  serviceById: (id: ServiceId): DesignService => SERVICES.find((s) => s.id === id) ?? SERVICES[0]
}
