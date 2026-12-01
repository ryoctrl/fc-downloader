import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { isFavoriteKey, MAX_FAVORITE_KEY_LENGTH } from '@shared/favorites'
import { FavoritesStore } from './favorites'

let dir: string
let file: string

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'fc-favs-'))
  file = join(dir, 'favorites.json')
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe('isFavoriteKey', () => {
  it('accepts post keys', () => {
    expect(isFavoriteKey('fanbox/creator-1/1001')).toBe(true)
    expect(isFavoriteKey('cien/creator-2/2002/extra')).toBe(true)
  })

  it('rejects malformed keys', () => {
    for (const v of [
      '',
      'fanbox/creator-1',
      'fanbox//1001',
      '/creator-1/1001',
      'fanbox/creator-1/1001' + String.fromCharCode(0),
      'a/b/' + 'c'.repeat(MAX_FAVORITE_KEY_LENGTH),
      42,
      null
    ]) {
      expect(isFavoriteKey(v)).toBe(false)
    }
  })
})

describe('FavoritesStore', () => {
  it('starts empty and persists changes', () => {
    const s = new FavoritesStore(file)
    expect(s.list()).toEqual([])
    expect(s.set('fanbox/creator-1/1001', true)).toEqual(['fanbox/creator-1/1001'])
    expect(s.set('cien/creator-2/2002', true)).toEqual([
      'fanbox/creator-1/1001',
      'cien/creator-2/2002'
    ])
    expect(s.set('fanbox/creator-1/1001', false)).toEqual(['cien/creator-2/2002'])
    expect(new FavoritesStore(file).list()).toEqual(['cien/creator-2/2002'])
  })

  it('ignores repeated adds and removing what is not there', () => {
    const s = new FavoritesStore(file)
    s.set('fanbox/creator-1/1001', true)
    expect(s.set('fanbox/creator-1/1001', true)).toEqual(['fanbox/creator-1/1001'])
    expect(s.set('cien/creator-2/2002', false)).toEqual(['fanbox/creator-1/1001'])
  })

  it('refuses malformed keys', () => {
    expect(() => new FavoritesStore(file).set('nope', true)).toThrow()
  })

  it('merges keys, skipping malformed ones and duplicates', () => {
    const s = new FavoritesStore(file)
    s.set('fanbox/creator-1/1001', true)
    expect(
      s.merge([
        'fanbox/creator-1/1001',
        'bad',
        7,
        'patreon/creator-3/3003',
        'patreon/creator-3/3003'
      ])
    ).toEqual(['fanbox/creator-1/1001', 'patreon/creator-3/3003'])
    expect(new FavoritesStore(file).list()).toEqual([
      'fanbox/creator-1/1001',
      'patreon/creator-3/3003'
    ])
  })

  it('treats a broken or foreign file as empty and keeps only valid keys', () => {
    writeFileSync(file, '{not json', 'utf-8')
    expect(new FavoritesStore(file).list()).toEqual([])
    writeFileSync(file, JSON.stringify({ version: 1, keys: ['fanbox/creator-1/1001', 'x', 3] }))
    expect(new FavoritesStore(file).list()).toEqual(['fanbox/creator-1/1001'])
  })

  it('writes a versioned file', () => {
    new FavoritesStore(file).set('fanbox/creator-1/1001', true)
    expect(JSON.parse(readFileSync(file, 'utf-8'))).toEqual({
      version: 1,
      keys: ['fanbox/creator-1/1001']
    })
  })
})
