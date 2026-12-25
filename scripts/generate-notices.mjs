import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const rootPkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
const seen = new Map()
const CRA_LICENSE = `MIT License

Copyright (c) 2026 Victor Kildahl

Permission is hereby granted, free of charge, to any person obtaining a copy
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

function findPackage(name, fromDir) {
  const base = fs.realpathSync(fromDir)
  const req = createRequire(path.join(base, 'package.json'))
  const candidates = []
  for (const specifier of [`${name}/package.json`, name]) {
    try {
      candidates.push(req.resolve(specifier))
    } catch {
      continue
    }
  }
  for (const file of candidates) {
    let dir = path.dirname(file)
    while (dir !== path.dirname(dir)) {
      const manifest = path.join(dir, 'package.json')
      if (fs.existsSync(manifest)) {
        try {
          const pkg = JSON.parse(fs.readFileSync(manifest, 'utf8'))
          if (pkg.name === name) {
            return { dir, pkg }
          }
        } catch {
          break
        }
      }
      dir = path.dirname(dir)
    }
  }
  return null
}

function walk(name, fromDir) {
  if (seen.has(name)) {
    return
  }
  const found = findPackage(name, fromDir)
  if (!found) {
    return
  }
  const { dir, pkg } = found
  let license = pkg.license
  if (!license && Array.isArray(pkg.licenses)) {
    license = pkg.licenses.map((item) => item.type).join(' OR ')
  }
  seen.set(name, { version: pkg.version, license: license || 'sconosciuta' })
  for (const dep of Object.keys(pkg.dependencies || {})) {
    walk(dep, dir)
  }
}

for (const name of Object.keys(rootPkg.dependencies || {})) {
  walk(name, root)
}

const rows = [...seen.entries()].sort((a, b) => a[0].localeCompare(b[0]))
let output = '# Third-party notices\n\n'
output += 'Pola is source-available under the PolyForm Shield 1.0.0 license. Official binaries are distributed under a separate commercial license (see EULA.md). The third-party libraries included in the package are listed below.\n'
output += 'The Chromium runtime (Electron, castLabs build) and its dependencies are subject to their own licenses (MIT, BSD, Apache-2.0, LGPL and others).\n\n'
output += '| Package | Version | License |\n|---|---|---|\n'
for (const [name, info] of rows) {
  output += `| ${name} | ${info.version} | ${info.license} |\n`
}
output += `
## Adapted code

The essential ring colors in \`src/features/spaces/renderer/siteColors.ts\` are adapted from [Cra](https://github.com/crabrowser/cra), under the MIT License:

\`\`\`
${CRA_LICENSE}
\`\`\`
`
fs.writeFileSync(path.join(root, 'THIRD_PARTY_NOTICES.md'), output)
console.log(`THIRD_PARTY_NOTICES.md updated: ${rows.length} packages`)
