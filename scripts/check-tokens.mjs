import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const srcDir = path.join(root, 'src')
const allowedFiles = new Set([
  path.join(srcDir, 'shared', 'renderer', 'ui', 'tokens.css'),
  path.join(srcDir, 'shared', 'renderer', 'ui', 'tokens.generated.css')
])
const problems = []
const hexPattern = /#[0-9a-fA-F]{3,8}\b/g

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      walk(full)
      continue
    }
    if (!entry.name.endsWith('.css')) {
      continue
    }
    if (allowedFiles.has(path.resolve(full))) {
      continue
    }
    const text = fs.readFileSync(full, 'utf8')
    const matches = text.match(hexPattern)
    if (matches && matches.length > 0) {
      problems.push(`${path.relative(root, full)}: hex colors outside tokens.css (${[...new Set(matches)].join(', ')})`)
    }
  }
}

walk(srcDir)

if (problems.length > 0) {
  console.error('Color tokens:')
  for (const problem of problems) {
    console.error(` - ${problem}`)
  }
  process.exit(1)
}
console.log('Color tokens: no hex colors outside tokens.css.')
