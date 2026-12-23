import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ALLOWED = new Set([
  'MIT',
  'MIT-0',
  'ISC',
  'BSD-2-Clause',
  'BSD-3-Clause',
  '0BSD',
  'Apache-2.0',
  'Unlicense',
  'CC0-1.0',
  'BlueOak-1.0.0',
  'Python-2.0',
  'Artistic-2.0',
  'Zlib'
])

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
const names = new Set([...Object.keys(pkg.dependencies || {}), ...Object.keys(pkg.devDependencies || {})])
const problems = []
const checked = []

for (const name of names) {
  const dir = path.join(root, 'node_modules', name)
  if (!fs.existsSync(dir)) {
    continue
  }
  try {
    const modPkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'))
    let license = modPkg.license
    if (!license && Array.isArray(modPkg.licenses)) {
      license = modPkg.licenses.map((item) => item.type).join(' OR ')
    }
    if (!license) {
      problems.push(`${name}: no license`)
      continue
    }
    const expression = String(license).replace(/[()]/g, '')
    const parts = expression.split(/\s+(OR|AND)\s+/)
    const ok = parts.filter((part) => !['OR', 'AND'].includes(part)).every((part) => ALLOWED.has(part.trim()))
    checked.push(`${name}@${modPkg.version}: ${license}`)
    if (!ok) {
      problems.push(`${name}@${modPkg.version}: incompatible license (${license})`)
    }
  } catch (error) {
    problems.push(`${name}: cannot read package.json (${error.message})`)
  }
}

if (problems.length > 0) {
  console.error('Licenses to review:')
  for (const problem of problems) {
    console.error(` - ${problem}`)
  }
  process.exit(1)
}
console.log(`Licenses checked: ${checked.length} packages, all compatible with PolyForm Shield 1.0.0.`)
