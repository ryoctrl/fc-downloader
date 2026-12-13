/**
 * The download form's choices on the PC (`download-prefs.json` in userData),
 * shared by the desktop window and the phone app (@shared/downloadPrefs).
 * No Electron imports (unit-tested).
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  readDownloadPrefsState,
  type DownloadPrefs,
  type DownloadPrefsState
} from '@shared/downloadPrefs'
import type { ServiceId } from '@shared/types'

interface DownloadPrefsFile extends DownloadPrefsState {
  version: 1
}

export class DownloadPrefsStore {
  private state: DownloadPrefsState
  /** Whether the choices were ever saved here (then the window's old local
   *  copy is not moved over again). */
  private saved: boolean

  constructor(private readonly file: string) {
    this.saved = existsSync(file)
    this.state = this.read()
  }

  private read(): DownloadPrefsState {
    if (!this.saved) return readDownloadPrefsState(null, null)
    try {
      const v = JSON.parse(readFileSync(this.file, 'utf-8')) as Partial<DownloadPrefsFile>
      return readDownloadPrefsState(v.prefs, v.creatorSel)
    } catch {
      return readDownloadPrefsState(null, null)
    }
  }

  private persist(): void {
    const data: DownloadPrefsFile = { version: 1, ...this.state }
    // Write a sibling file and swap it in, so a crash mid-write can't leave a
    // truncated file behind.
    const tmp = `${this.file}.tmp`
    writeFileSync(tmp, JSON.stringify(data), 'utf-8')
    renameSync(tmp, this.file)
    this.saved = true
  }

  /** A copy of the current choices. */
  get(): DownloadPrefsState {
    return structuredClone(this.state)
  }

  /** Change some prefs (already validated); returns the result. */
  setPrefs(patch: Partial<DownloadPrefs>): DownloadPrefsState {
    this.state.prefs = { ...this.state.prefs, ...patch }
    this.persist()
    return this.get()
  }

  /** Check exactly these creators of a service (already validated). */
  setCreators(serviceId: ServiceId, creatorIds: string[]): DownloadPrefsState {
    this.state.creatorSel = { ...this.state.creatorSel, [serviceId]: [...creatorIds] }
    this.persist()
    return this.get()
  }

  /**
   * Move the desktop window's old locally kept choices over, once: only while
   * nothing was saved here yet. Returns whether that happened, and the result.
   */
  importLegacy(
    prefs: unknown,
    creatorSel: unknown
  ): { imported: boolean; state: DownloadPrefsState } {
    if (this.saved) return { imported: false, state: this.get() }
    this.state = readDownloadPrefsState(prefs, creatorSel)
    this.persist()
    return { imported: true, state: this.get() }
  }
}

let store: DownloadPrefsStore | null = null

export function initDownloadPrefs(userDataDir: string): void {
  store = new DownloadPrefsStore(join(userDataDir, 'download-prefs.json'))
}

export function getDownloadPrefs(): DownloadPrefsStore {
  if (!store) throw new Error('Download prefs not initialized')
  return store
}
