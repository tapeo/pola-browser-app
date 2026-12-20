import { enableCompileCache } from 'node:module'

try {
  enableCompileCache?.()
} catch {
  // compile cache is an optimization only
}

void import('./bootstrap')
