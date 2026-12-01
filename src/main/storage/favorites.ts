/**
 * Favorite posts on the PC (`favorites.json` in userData), shared by the
 * desktop window and the phone app. Keys are post keys (@shared/favorites).
 * No Electron imports (unit-tested).
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { isFavoriteKey, MAX_FAVORITES } from '@shared/favorites'

interface FavoritesFile {
  version: 1
  keys: string[]
}

export class FavoritesStore {
  private keys: Set<string>

  constructor(private readonly file: string) {
    this.keys = new Set(this.read())
  }

  private read(): string[] {
    if (!existsSync(this.file)) return []
    try {
      const v = JSON.parse(readFileSync(this.file, 'utf-8')) as Partial<FavoritesFile>
      return Array.isArray(v.keys) ? v.keys.filter(isFavoriteKey).slice(0, MAX_FAVORITES) : []
    } catch {
      return []
    }
  }

  private persist(): void {
    const data: FavoritesFile = { version: 1, keys: [...this.keys] }
    // Write a sibling file and swap it in, so a crash mid-write can't leave a
    // truncated favorites.json behind.
    const tmp = `${this.file}.tmp`
    writeFileSync(tmp, JSON.stringify(data), 'utf-8')
    renameSync(tmp, this.file)
  }

  /** Every favorite, oldest first. */
  list(): string[] {
    return [...this.keys]
  }

  /** Add (`on`) or remove a favorite; returns the resulting list. Throws on a
   *  malformed key; adding past MAX_FAVORITES is ignored. */
  set(key: string, on: boolean): string[] {
    if (!isFavoriteKey(key)) throw new Error('invalid favorite key')
    const had = this.keys.has(key)
    if (on && !had && this.keys.size < MAX_FAVORITES) this.keys.add(key)
    else if (!on && had) this.keys.delete(key)
    else return this.list()
    this.persist()
    return this.list()
  }

  /** Add many (moving the desktop's old locally kept favorites over); malformed
   *  keys are skipped. Returns the resulting list. */
  merge(keys: readonly unknown[]): string[] {
    let changed = false
    for (const k of keys) {
      if (this.keys.size >= MAX_FAVORITES) break
      if (isFavoriteKey(k) && !this.keys.has(k)) {
        this.keys.add(k)
        changed = true
      }
    }
    if (changed) this.persist()
    return this.list()
  }
}

let store: FavoritesStore | null = null

export function initFavorites(userDataDir: string): void {
  store = new FavoritesStore(join(userDataDir, 'favorites.json'))
}

export function getFavorites(): FavoritesStore {
  if (!store) throw new Error('Favorites not initialized')
  return store
}
