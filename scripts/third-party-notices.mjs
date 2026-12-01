/**
 * Write out/THIRD_PARTY_NOTICES.txt: the copyright notices and license texts
 * of the third-party software the distributed app contains, as those
 * licenses ask (MIT, BSD, Apache-2.0, SIL OFL: the notice and license go with
 * every copy). electron-builder ships it as resources/THIRD_PARTY_NOTICES.txt
 * and Settings > About opens it.
 *
 * What it covers:
 * - packages bundled into main / preload / renderer (fonts included), as
 *   recorded by scripts/vite-third-party.mjs during `electron-vite build`;
 * - the production `dependencies`, shipped as node_modules in the app;
 * - the Tailscale sidecar's Go modules and the Go runtime, when the sidecar
 *   has been built (sidecar/tsnet/bin) — Go must then be on PATH;
 * - Electron's own license (electron-builder also ships Electron's
 *   LICENSE.electron.txt and Chromium's LICENSES.chromium.html).
 *
 * Run with: npm run notices (after `npm run build` and `npm run build:sidecar`)
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const LICENSE_FILE = /^(licen[cs]e|copying|notice|ofl)([-._].*)?$/i

/** The MIT License's terms, for packages that state "MIT" and a copyright in
 *  their source but ship no license file. */
export const MIT_TERMS = `Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`

/** The comment at the top of a source file, when it states a copyright. */
export function headerNotice(source) {
  const lines = []
  for (const line of source.split('\n').slice(0, 80)) {
    const t = line.trim()
    if (t.startsWith('//')) lines.push(t.replace(/^\/\/ ?/, ''))
    else if (t.startsWith('/*') || t.startsWith('*') || t.endsWith('*/'))
      lines.push(t.replace(/^\/\*+!? ?|\*\/$|^\* ?/g, ''))
    else if (t === '' && lines.length === 0) continue
    else break
  }
  const text = lines
    .join('\n')
    .replace(/^[-=\s]+$/gm, '')
    .trim()
  return /copyright|\(c\)/i.test(text) ? text : null
}

/** The package folder a bundled module file belongs to (the innermost node_modules). */
export function packageRoot(file) {
  const parts = file.split(/[\\/]/)
  const at = parts.lastIndexOf('node_modules')
  if (at < 0 || at + 1 >= parts.length) return null
  const depth = parts[at + 1].startsWith('@') ? 2 : 1
  if (at + depth >= parts.length) return null
  return parts.slice(0, at + 1 + depth).join(sep)
}

/** License, copying and notice files at the top of a folder, by name. */
export function licenseFiles(dir) {
  if (!existsSync(dir)) return []
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile() && LICENSE_FILE.test(e.name))
    .map((e) => e.name)
    .sort()
}

/** An npm package: name, version, declared license and its license texts. */
export function readPackage(dir) {
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf-8'))
  const license =
    typeof pkg.license === 'string'
      ? pkg.license
      : (pkg.license?.type ?? pkg.licenses?.map((l) => l.type ?? l).join(' OR ') ?? 'UNKNOWN')
  let texts = licenseFiles(dir).map((f) => readFileSync(join(dir, f), 'utf-8').trim())
  if (texts.length === 0) {
    // No license file: the copyright from the source's header, and the MIT
    // terms when that is the declared license.
    for (const entry of [pkg.module, pkg.main, 'index.js'].filter(Boolean)) {
      const file = join(dir, entry)
      if (!existsSync(file)) continue
      const notice = headerNotice(readFileSync(file, 'utf-8'))
      if (notice) {
        texts = license === 'MIT' ? [notice, MIT_TERMS] : [notice]
        break
      }
    }
  }
  return { name: pkg.name, version: pkg.version, license, texts }
}

/** The folder npm would load `name` from, looking up from `fromDir`. */
function findPackage(name, fromDir, rootDir) {
  for (let dir = fromDir; ; dir = dirname(dir)) {
    const candidate = join(dir, 'node_modules', name)
    if (existsSync(join(candidate, 'package.json'))) return candidate
    if (dir === rootDir || dirname(dir) === dir) return null
  }
}

/** The production dependencies and everything they depend on. */
export function productionPackages(rootDir) {
  const seen = new Map()
  const visit = (name, fromDir) => {
    const dir = findPackage(name, fromDir, rootDir)
    if (!dir || seen.has(dir)) return
    seen.set(dir, true)
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf-8'))
    for (const dep of Object.keys(pkg.dependencies ?? {})) visit(dep, dir)
  }
  const root = JSON.parse(readFileSync(join(rootDir, 'package.json'), 'utf-8'))
  for (const dep of Object.keys(root.dependencies ?? {})) visit(dep, rootDir)
  return [...seen.keys()]
}

/** The Go modules linked into the sidecar (for this OS), with their folders. */
export function goModules(sidecarDir) {
  const out = execFileSync(
    'go',
    [
      'list',
      '-deps',
      '-f',
      '{{with .Module}}{{if not .Main}}{{.Path}}\t{{.Version}}\t{{.Dir}}{{end}}{{end}}',
      '.'
    ],
    { cwd: sidecarDir, encoding: 'utf-8' }
  )
  const modules = new Map()
  for (const line of out.split('\n')) {
    const [path, version, dir] = line.trim().split('\t')
    if (path && dir) modules.set(path, { path, version, dir })
  }
  return [...modules.values()].sort((a, b) => a.path.localeCompare(b.path))
}

/** One entry of the notices file. */
export function section(title, license, texts) {
  const body =
    texts.length > 0 ? texts.join('\n\n') : `License: ${license} (no license text in the package)`
  return `${'-'.repeat(78)}\n${title}${license ? ` (${license})` : ''}\n\n${body}\n`
}

/** The whole file, entries sorted by title and without duplicates. */
export function formatNotices({ appLicense, entries, extra = [] }) {
  const unique = new Map(entries.map((e) => [e.title, e]))
  const sorted = [...unique.values()].sort((a, b) => a.title.localeCompare(b.title))
  return [
    'fc-downloader: third-party notices',
    '',
    'fc-downloader is released under the MIT License:',
    '',
    appLicense.trim(),
    '',
    'It includes the following third-party software, each listed with its',
    'copyright notice and license.',
    '',
    ...extra.map((line) => `${line}\n`),
    ...sorted.map((e) => section(e.title, e.license, e.texts))
  ].join('\n')
}

function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const entries = []
  const warnings = []
  const addPackage = (dir) => {
    const p = readPackage(dir)
    if (p.texts.length === 0) warnings.push(`${p.name}: no license file in the package`)
    entries.push({ title: `${p.name} ${p.version}`, license: p.license, texts: p.texts })
  }

  // Bundled into the app's JavaScript (recorded during electron-vite build).
  const recorded = readdirSync(join(root, 'out')).filter((f) => /^third-party-.*\.json$/.test(f))
  if (recorded.length === 0)
    throw new Error('Run `npm run build` first (out/third-party-*.json is missing).')
  const bundled = new Set()
  for (const f of recorded) {
    for (const id of JSON.parse(readFileSync(join(root, 'out', f), 'utf-8'))) {
      const dir = packageRoot(id)
      if (dir && existsSync(join(dir, 'package.json'))) bundled.add(dir)
    }
  }
  for (const dir of bundled) addPackage(dir)

  // Shipped as node_modules next to the bundles.
  for (const dir of productionPackages(root)) addPackage(dir)

  // Electron itself.
  addPackage(join(root, 'node_modules', 'electron'))

  // The Tailscale sidecar (Go): its modules and the Go runtime.
  const sidecar = join(root, 'sidecar', 'tsnet')
  if (existsSync(join(sidecar, 'bin'))) {
    for (const m of goModules(sidecar)) {
      const texts = licenseFiles(m.dir).map((f) => readFileSync(join(m.dir, f), 'utf-8').trim())
      if (texts.length === 0) warnings.push(`${m.path}: no license file in the module`)
      entries.push({ title: `${m.path} ${m.version} (Go module)`, license: '', texts })
    }
    const goroot = execFileSync('go', ['env', 'GOROOT'], { encoding: 'utf-8' }).trim()
    const goversion = execFileSync('go', ['env', 'GOVERSION'], { encoding: 'utf-8' }).trim()
    // Homebrew keeps Go's LICENSE next to GOROOT (libexec), not in it.
    const goLicense = [join(goroot, 'LICENSE'), join(dirname(goroot), 'LICENSE')].find((f) =>
      existsSync(f)
    )
    if (!goLicense) throw new Error(`Go's LICENSE was not found under ${goroot}`)
    entries.push({
      title: `Go ${goversion} (runtime and standard library)`,
      license: 'BSD-3-Clause',
      texts: [readFileSync(goLicense, 'utf-8').trim()]
    })
  } else {
    warnings.push(
      'sidecar/tsnet/bin is missing: the Go modules are not listed (run npm run build:sidecar first)'
    )
  }

  const text = formatNotices({
    appLicense: readFileSync(join(root, 'LICENSE'), 'utf-8'),
    entries,
    extra: [
      'Electron also ships its own LICENSE.electron.txt and the Chromium licenses',
      '(LICENSES.chromium.html) next to the application.',
      '',
      'The service logos shown in the app (Fantia, pixiv FANBOX, Patreon, ci-en)',
      'are trademarks of their owners and are used only to identify the services.'
    ]
  })
  const out = join(root, 'out', 'THIRD_PARTY_NOTICES.txt')
  writeFileSync(out, text)
  for (const w of warnings) console.warn(`warning: ${w}`)
  console.log(`wrote ${out} (${new Set(entries.map((e) => e.title)).size} entries)`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
