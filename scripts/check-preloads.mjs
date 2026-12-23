import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dir = path.join(root, 'out', 'preload')
const problems = []

for (const name of fs.readdirSync(dir).filter((file) => file.endsWith('.js'))) {
  const source = fs.readFileSync(path.join(dir, name), 'utf8')
  for (const [, target] of source.matchAll(/require\(["'`]([^"'`]+)["'`]\)/g)) {
    if (target !== 'electron') {
      problems.push(`${name}: require("${target}")`)
    }
  }
}

if (problems.length > 0) {
  console.error('A sandboxed preload can only require electron:')
  for (const problem of problems) {
    console.error(` - ${problem}`)
  }
  process.exit(1)
}
