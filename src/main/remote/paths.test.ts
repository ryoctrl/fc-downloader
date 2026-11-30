import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, sep } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { isInside, isSafeFileName, isSafeRelative, resolveRelative, toRelative } from './paths'

let base: string
let root: string
let outside: string
beforeAll(() => {
  base = mkdtempSync(join(tmpdir(), 'fc-paths-'))
  root = join(base, 'root')
  outside = join(base, 'outside')
  mkdirSync(join(root, 'fanbox', 'creator-1', '2026', '01', 'post-1'), { recursive: true })
  writeFileSync(join(root, 'fanbox', 'creator-1', '2026', '01', 'post-1', 'a.png'), 'x')
  mkdirSync(outside)
  writeFileSync(join(outside, 'secret.txt'), 'secret')
  // A directory link inside the root that points outside it (junction: no
  // admin rights needed on Windows).
  symlinkSync(outside, join(root, 'escape'), 'junction')
})
afterAll(() => rmSync(base, { recursive: true, force: true }))

describe('isSafeRelative', () => {
  it('accepts plain relative paths with either separator', () => {
    expect(isSafeRelative('fanbox/creator-1/2026/01/post-1')).toBe(true)
    expect(isSafeRelative('fanbox\\creator-1')).toBe(true)
    expect(isSafeRelative('fanbox/作者/投稿 1')).toBe(true)
  })

  it('rejects traversal, absolute, drive, UNC, empty and control characters', () => {
    for (const bad of [
      '',
      '..',
      'a/../b',
      './a',
      'a//b',
      '/etc/passwd',
      '\\\\host\\share',
      'C:\\x',
      'c:x',
      'a\u0000b',
      'a\nb'
    ]) {
      expect(isSafeRelative(bad)).toBe(false)
    }
    expect(isSafeRelative(42)).toBe(false)
    expect(isSafeRelative('a'.repeat(2000))).toBe(false)
  })

  it('treats file names as single segments', () => {
    expect(isSafeFileName('a.png')).toBe(true)
    expect(isSafeFileName('dir/a.png')).toBe(false)
  })
})

describe('isInside', () => {
  it('ignores case on Windows only', () => {
    expect(isInside('C:\\Root', 'c:\\root\\x', 'win32')).toBe(true)
    expect(isInside('/Root', '/root/x', 'linux')).toBe(false)
  })

  it("uses the given platform's separator, whatever OS runs this", () => {
    expect(isInside('C:\\Root', 'C:\\Root\\x', 'win32')).toBe(true)
    expect(isInside('/Root', '/Root/x', 'linux')).toBe(true)
    expect(isInside('/Root', '/Root/x', 'darwin')).toBe(true)
  })

  it('does not treat a sibling with the same prefix as inside', () => {
    expect(isInside(`${sep}root`, `${sep}root-other${sep}x`)).toBe(false)
    expect(isInside(`${sep}root`, `${sep}root`)).toBe(true)
  })
})

describe('toRelative', () => {
  it('returns forward-slash paths under the root and null outside', () => {
    expect(toRelative(root, join(root, 'fanbox', 'creator-1'))).toBe('fanbox/creator-1')
    expect(toRelative(root, outside)).toBeNull()
    expect(toRelative(root, 'relative/path')).toBeNull()
  })
})

describe('resolveRelative', () => {
  it('resolves an existing path under the root, spelled with the configured root', async () => {
    expect(await resolveRelative(root, 'fanbox/creator-1/2026/01/post-1')).toBe(
      join(root, 'fanbox', 'creator-1', '2026', '01', 'post-1')
    )
  })

  it('refuses a link inside the root that points outside it', async () => {
    expect(await resolveRelative(root, 'escape/secret.txt')).toBeNull()
    expect(await resolveRelative(root, 'escape')).toBeNull()
  })

  it('refuses unsafe or missing paths', async () => {
    expect(await resolveRelative(root, '../outside/secret.txt')).toBeNull()
    expect(await resolveRelative(root, 'fanbox/nope')).toBeNull()
  })
})
