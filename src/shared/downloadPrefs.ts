/**
 * The download form's choices: which file kinds, whether to skip downloaded
 * posts, the publish-date period, and which creators are checked per service.
 * Kept on the PC (storage/downloadPrefs.ts) so the desktop window and the
 * phone app share them; the desktop's scheduled runs use them too.
 * No Node/Electron/DOM imports.
 */
import { isSafeCreatorId } from './creatorUrl'
import { MAX_PERIOD_DAYS, type PeriodPref } from './period'
import type { ServiceId } from './types'

/** Cross-service download-form selections. */
export interface DownloadPrefs {
  image: boolean
  video: boolean
  file: boolean
  /** Skip posts already fully downloaded (dedup). */
  skipDup: boolean
  /** Publish-date period (absent in prefs saved before it existed = all). */
  period?: PeriodPref
}

export const DEFAULT_DOWNLOAD_PREFS: DownloadPrefs = {
  image: true,
  video: true,
  file: true,
  skipDup: true
}

/** Checked creators per service. No entry = every creator (new ones
 *  included); an entry is exactly those ids (ones no longer listed are
 *  ignored, new creators are left unchecked). */
export type CreatorSelection = Partial<Record<ServiceId, string[]>>

/** What `downloadPrefs:get` returns and `downloadPrefs:changed` carries. */
export interface DownloadPrefsState {
  prefs: DownloadPrefs
  creatorSel: CreatorSelection
}

/** Most creators kept checked per service (remote input is untrusted). */
export const MAX_SELECTED_CREATORS = 5000

const SERVICE_IDS: readonly ServiceId[] = ['fantia', 'fanbox', 'patreon', 'cien']
const DATE = /^\d{4}-\d{2}-\d{2}$/
const FLAGS = ['image', 'video', 'file', 'skipDup'] as const

function isDateOrEmpty(v: unknown): v is string {
  return typeof v === 'string' && (v === '' || DATE.test(v))
}

/** A period from untrusted input, or null when anything is malformed. */
export function parsePeriodPref(v: unknown): PeriodPref | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const o = v as Record<string, unknown>
  if (o.mode !== 'all' && o.mode !== 'recent' && o.mode !== 'range' && o.mode !== 'sinceSync') {
    return null
  }
  const days = o.days
  if (typeof days !== 'number' || !Number.isInteger(days) || days < 1 || days > MAX_PERIOD_DAYS) {
    return null
  }
  if (!isDateOrEmpty(o.from) || !isDateOrEmpty(o.to)) return null
  return { mode: o.mode, days, from: o.from, to: o.to }
}

/** A change to the prefs from untrusted input: only known keys, each well
 *  formed. Null when anything is off (an unknown key, a wrong type). */
export function parsePrefsPatch(v: unknown): Partial<DownloadPrefs> | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const out: Partial<DownloadPrefs> = {}
  for (const [k, value] of Object.entries(v as Record<string, unknown>)) {
    if ((FLAGS as readonly string[]).includes(k)) {
      if (typeof value !== 'boolean') return null
      out[k as (typeof FLAGS)[number]] = value
    } else if (k === 'period') {
      const period = parsePeriodPref(value)
      if (!period) return null
      out.period = period
    } else {
      return null
    }
  }
  return out
}

/** A service's checked creator ids from untrusted input (duplicates
 *  dropped), or null when malformed. */
export function parseCreatorIds(v: unknown): string[] | null {
  if (!Array.isArray(v) || v.length > MAX_SELECTED_CREATORS) return null
  if (!v.every(isSafeCreatorId)) return null
  return [...new Set(v)]
}

export function isServiceId(v: unknown): v is ServiceId {
  return typeof v === 'string' && (SERVICE_IDS as readonly string[]).includes(v)
}

/**
 * Read stored or legacy choices leniently: each well-formed part is kept and
 * anything else falls back to the default (a bad period means "all posts", a
 * bad selection means "every creator").
 */
export function readDownloadPrefsState(prefs: unknown, creatorSel: unknown): DownloadPrefsState {
  const out: DownloadPrefsState = { prefs: { ...DEFAULT_DOWNLOAD_PREFS }, creatorSel: {} }
  if (prefs && typeof prefs === 'object' && !Array.isArray(prefs)) {
    const o = prefs as Record<string, unknown>
    for (const k of FLAGS) if (typeof o[k] === 'boolean') out.prefs[k] = o[k] as boolean
    const period = parsePeriodPref(o.period)
    if (period) out.prefs.period = period
  }
  if (creatorSel && typeof creatorSel === 'object' && !Array.isArray(creatorSel)) {
    for (const [k, ids] of Object.entries(creatorSel as Record<string, unknown>)) {
      if (!isServiceId(k) || !Array.isArray(ids)) continue
      out.creatorSel[k] = [...new Set(ids.filter(isSafeCreatorId))].slice(0, MAX_SELECTED_CREATORS)
    }
  }
  return out
}
