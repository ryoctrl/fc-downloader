import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, sep } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  formatNotices,
  headerNotice,
  licenseFiles,
  MIT_TERMS,
  packageRoot,
  productionPackages,
  readPackage
} from './third-party-notices.mjs'

function project(files) {
  const root = mkdtempSync(join(tmpdir(), 'notices-'))
  for (const [path, text] of Object.entries(files)) {
    const file = join(root, ...path.split('/'))
    mkdirSync(join(file, '..'), { recursive: true })
    writeFileSync(file, text)
  }
  return root
}

describe('packageRoot', () => {
  it('finds the innermost package of a bundled file', () => {
    expect(packageRoot('/p/node_modules/react/cjs/react.js')).toBe(
      ['', 'p', 'node_modules', 'react'].join(sep)
    )
    expect(packageRoot('/p/node_modules/@fontsource/ibm-plex-sans/latin-400.css')).toBe(
      ['', 'p', 'node_modules', '@fontsource', 'ibm-plex-sans'].join(sep)
    )
    expect(packageRoot('/p/node_modules/a/node_modules/b/index.js')).toBe(
      ['', 'p', 'node_modules', 'a', 'node_modules', 'b'].join(sep)
    )
    expect(packageRoot('C:\\p\\node_modules\\pako\\dist\\pako.js')).toBe(
      ['C:', 'p', 'node_modules', 'pako'].join(sep)
    )
  })

  it('ignores files outside node_modules', () => {
    expect(packageRoot('/p/src/renderer/src/App.tsx')).toBeNull()
  })
})

describe('license texts', () => {
  it('reads license, notice and font license files', () => {
    const root = project({
      'LICENSE.md': 'm',
      NOTICE: 'n',
      'OFL.txt': 'o',
      'README.md': 'r',
      'licenses.json': 'x'
    })
    expect(licenseFiles(root)).toEqual(['LICENSE.md', 'NOTICE', 'OFL.txt'])
  })

  it('falls back to the copyright in the source header, with the MIT terms', () => {
    const root = project({
      'package.json': JSON.stringify({
        name: 'qr',
        version: '1.0.0',
        license: 'MIT',
        main: 'dist/qr.js'
      }),
      'dist/qr.js':
        '//----\n// QR maker\n//\n// Copyright (c) 2009 Example Person\n// MIT\n//----\nvar x = 1\n'
    })
    const p = readPackage(root)
    expect(p.texts[0]).toContain('Copyright (c) 2009 Example Person')
    expect(p.texts[1]).toBe(MIT_TERMS)
  })

  it('finds no header notice without a copyright', () => {
    expect(headerNotice('// just a comment\nvar x = 1')).toBeNull()
    expect(headerNotice('/*!\n * lib v1\n * (c) 2020 Someone\n */\nexport {}')).toContain(
      '(c) 2020 Someone'
    )
  })
})

describe('productionPackages', () => {
  it('walks the production dependencies and theirs, not devDependencies', () => {
    const root = project({
      'package.json': JSON.stringify({ dependencies: { a: '1' }, devDependencies: { d: '1' } }),
      'node_modules/a/package.json': JSON.stringify({ name: 'a', dependencies: { b: '1' } }),
      'node_modules/b/package.json': JSON.stringify({ name: 'b' }),
      'node_modules/d/package.json': JSON.stringify({ name: 'd' })
    })
    expect(productionPackages(root).map((dir) => dir.split(sep).pop())).toEqual(['a', 'b'])
  })
})

describe('formatNotices', () => {
  it('lists each package once, sorted, with its license text', () => {
    const text = formatNotices({
      appLicense: 'MIT License\nCopyright (c) 2026 Example',
      entries: [
        { title: 'zeta 1.0.0', license: 'MIT', texts: ['Z license'] },
        { title: 'alpha 2.0.0', license: 'ISC', texts: ['A license'] },
        { title: 'zeta 1.0.0', license: 'MIT', texts: ['Z license'] }
      ]
    })
    expect(text.indexOf('alpha 2.0.0 (ISC)')).toBeLessThan(text.indexOf('zeta 1.0.0 (MIT)'))
    expect(text.match(/zeta 1\.0\.0/g)).toHaveLength(1)
    expect(text).toContain('Copyright (c) 2026 Example')
    expect(text).toContain('A license')
  })
})
