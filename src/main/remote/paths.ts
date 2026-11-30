/**
 * Path handling for the remote API. Remote callers only ever see and send
 * paths RELATIVE to the download root (forward slashes); absolute PC paths
 * never leave the machine. Incoming paths are resolved with `realpath` so a
 * symlink/junction inside the root that points outside it is refused, and the
 * containment check ignores case on Windows. No Electron imports.
 */
import { realpath } from 'node:fs/promises'
import { isAbsolute, join, posix, relative, sep, win32 } from 'node:path'

/** `target` is `root` itself or inside it (both already real, absolute), with
 *  the separator and case rules of `platform` (case-insensitive on Windows). */
export function isInside(
  root: string,
  target: string,
  platform: NodeJS.Platform = process.platform
): boolean {
  const s = platform === 'win32' ? win32.sep : posix.sep
  const fold = (p: string): string => (platform === 'win32' ? p.toLowerCase() : p)
  const r = fold(root.endsWith(s) ? root.slice(0, -1) : root)
  const t = fold(target)
  return t === r || t.startsWith(r + s)
}

/** Root-relative form of an absolute path under the root (forward slashes), or
 *  null when it isn't under the root. */
export function toRelative(root: string, abs: string): string | null {
  if (typeof abs !== 'string' || !isAbsolute(abs)) return null
  const rel = relative(root, abs)
  if (rel === '') return ''
  if (rel.startsWith('..') || isAbsolute(rel)) return null
  return rel.split(sep).join('/')
}

/** Whether a relative path from a remote caller is syntactically acceptable:
 *  no absolute/drive/UNC forms, no `.`/`..` segments, no NUL or control chars. */
export function isSafeRelative(rel: unknown): rel is string {
  if (typeof rel !== 'string' || rel.length === 0 || rel.length > 1024) return false
  for (let i = 0; i < rel.length; i++) if (rel.charCodeAt(i) < 0x20) return false
  if (/^[\\/]/.test(rel) || /^[A-Za-z]:/.test(rel)) return false
  return rel.split(/[\\/]/).every((seg) => seg !== '' && seg !== '.' && seg !== '..')
}

/** A single file name (no separators, no `.`/`..`). */
export function isSafeFileName(name: unknown): name is string {
  return isSafeRelative(name) && !/[\\/]/.test(name)
}

/**
 * Resolve a remote root-relative path to an absolute path under the root, as
 * the rest of the app spells it (`join(root, …)`, so ledger lookups keyed by
 * that path still match). Null when the path is unsafe, doesn't exist, or —
 * after following links on both sides — lies outside the root.
 */
export async function resolveRelative(root: string, rel: unknown): Promise<string | null> {
  if (!isSafeRelative(rel)) return null
  const logical = join(root, ...rel.split(/[\\/]/))
  try {
    const [realRoot, real] = await Promise.all([realpath(root), realpath(logical)])
    return isInside(realRoot, real) ? logical : null
  } catch {
    return null
  }
}
