import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  DEFAULT_DOWNLOAD_PREFS,
  MAX_SELECTED_CREATORS,
  parseCreatorIds,
  parsePeriodPref,
  parsePrefsPatch,
  readDownloadPrefsState
} from '@shared/downloadPrefs'
import { DownloadPrefsStore } from './downloadPrefs'

let dir: string
let file: string

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'fc-dlprefs-'))
  file = join(dir, 'download-prefs.json')
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe('parsePeriodPref', () => {
  it('accepts each mode as the desktop saves it', () => {
    for (const p of [
      { mode: 'all', days: 30, from: '', to: '' },
      { mode: 'recent', days: 7, from: '', to: '' },
      { mode: 'range', days: 30, from: '2026-01-01', to: '' },
      { mode: 'sinceSync', days: 30, from: '', to: '2026-12-31' }
    ]) {
      expect(parsePeriodPref(p)).toEqual(p)
    }
  })

  it('rejects malformed periods', () => {
    for (const p of [
      null,
      [],
      { mode: 'later', days: 30, from: '', to: '' },
      { mode: 'recent', days: 0, from: '', to: '' },
      { mode: 'recent', days: 1.5, from: '', to: '' },
      { mode: 'recent', days: 3651, from: '', to: '' },
      { mode: 'range', days: 30, from: '2026/01/01', to: '' },
      { mode: 'range', days: 30, from: '', to: 5 },
      { mode: 'all', from: '', to: '' }
    ]) {
      expect(parsePeriodPref(p)).toBeNull()
    }
  })
})

describe('parsePrefsPatch', () => {
  it('keeps known, well-formed keys', () => {
    expect(parsePrefsPatch({})).toEqual({})
    expect(parsePrefsPatch({ video: false, skipDup: true })).toEqual({
      video: false,
      skipDup: true
    })
    const period = { mode: 'recent', days: 14, from: '', to: '' }
    expect(parsePrefsPatch({ period })).toEqual({ period })
  })

  it('rejects unknown keys, wrong types and bad periods', () => {
    for (const v of [
      null,
      [],
      'image',
      { image: 'yes' },
      { concurrency: 3 },
      { period: { mode: 'recent', days: -1, from: '', to: '' } }
    ]) {
      expect(parsePrefsPatch(v)).toBeNull()
    }
  })
})

describe('parseCreatorIds', () => {
  it('accepts safe ids, dropping duplicates', () => {
    expect(parseCreatorIds([])).toEqual([])
    expect(parseCreatorIds(['creator-1', 'creator_2', 'creator-1'])).toEqual([
      'creator-1',
      'creator_2'
    ])
  })

  it('rejects unsafe ids and oversize lists', () => {
    expect(parseCreatorIds(null)).toBeNull()
    expect(parseCreatorIds(['../x'])).toBeNull()
    expect(parseCreatorIds([1])).toBeNull()
    expect(
      parseCreatorIds(Array.from({ length: MAX_SELECTED_CREATORS + 1 }, (_, i) => `c${i}`))
    ).toBeNull()
  })
})

describe('readDownloadPrefsState', () => {
  it('keeps the well-formed parts and defaults the rest', () => {
    expect(readDownloadPrefsState(null, null)).toEqual({
      prefs: DEFAULT_DOWNLOAD_PREFS,
      creatorSel: {}
    })
    expect(
      readDownloadPrefsState(
        { image: false, video: 'no', skipDup: false, period: { mode: 'bogus' } },
        { fanbox: ['creator-1', '../x', 'creator-1'], nope: ['creator-2'], cien: 'creator-3' }
      )
    ).toEqual({
      prefs: { image: false, video: true, file: true, skipDup: false },
      creatorSel: { fanbox: ['creator-1'] }
    })
  })
})

describe('DownloadPrefsStore', () => {
  it('starts from the defaults and persists changes', () => {
    const store = new DownloadPrefsStore(file)
    expect(store.get()).toEqual({ prefs: DEFAULT_DOWNLOAD_PREFS, creatorSel: {} })
    const period = { mode: 'range' as const, days: 30, from: '2026-01-01', to: '2026-01-31' }
    store.setPrefs({ video: false, period })
    store.setCreators('fanbox', ['creator-1', 'creator-2'])
    const again = new DownloadPrefsStore(file)
    expect(again.get()).toEqual({
      prefs: { ...DEFAULT_DOWNLOAD_PREFS, video: false, period },
      creatorSel: { fanbox: ['creator-1', 'creator-2'] }
    })
    expect(existsSync(`${file}.tmp`)).toBe(false)
  })

  it('hands out copies', () => {
    const store = new DownloadPrefsStore(file)
    store.get().prefs.image = false
    expect(store.get().prefs.image).toBe(true)
  })

  it('moves the window’s old local copy over only once', () => {
    const store = new DownloadPrefsStore(file)
    const first = store.importLegacy({ file: false }, { cien: ['creator-3'] })
    expect(first.imported).toBe(true)
    expect(first.state).toEqual({
      prefs: { ...DEFAULT_DOWNLOAD_PREFS, file: false },
      creatorSel: { cien: ['creator-3'] }
    })
    const second = new DownloadPrefsStore(file).importLegacy({ file: true }, {})
    expect(second.imported).toBe(false)
    expect(second.state.prefs.file).toBe(false)
  })

  it('does not take the old copy once something was saved here', () => {
    const store = new DownloadPrefsStore(file)
    store.setPrefs({ image: false })
    expect(store.importLegacy({ image: true }, null).imported).toBe(false)
    expect(store.get().prefs.image).toBe(false)
  })

  it('reads a damaged file as the defaults', () => {
    writeFileSync(file, '{not json', 'utf-8')
    const store = new DownloadPrefsStore(file)
    expect(store.get()).toEqual({ prefs: DEFAULT_DOWNLOAD_PREFS, creatorSel: {} })
    // It counts as saved: the old local copy is not moved over it.
    expect(store.importLegacy({ image: false }, null).imported).toBe(false)
    store.setCreators('patreon', [])
    expect(JSON.parse(readFileSync(file, 'utf-8')).creatorSel).toEqual({ patreon: [] })
  })
})
