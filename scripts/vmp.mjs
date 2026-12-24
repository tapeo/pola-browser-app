import { execFileSync } from 'node:child_process'

function evsPython(env, hostPlatform) {
  const configured = env.EVS_PYTHON?.trim()
  if (configured) {
    return configured
  }
  if (hostPlatform === 'win32') {
    return 'python'
  }
  return 'python3'
}

function runEvs(command, appOutDir, { env = process.env, hostPlatform = process.platform, execImpl = execFileSync }) {
  execImpl(evsPython(env, hostPlatform), ['-m', 'castlabs_evs.vmp', '-n', command, appOutDir], {
    stdio: 'inherit',
    env: { ...env, EVS_NO_ASK: '1' }
  })
}

export function signVmp(appOutDir, options = {}) {
  const env = options.env ?? process.env
  const log = options.log ?? console.log
  if (!env.EVS_ACCOUNT_NAME?.trim() || !env.EVS_PASSWD?.trim()) {
    log('vmp: signing skipped, EVS_ACCOUNT_NAME and EVS_PASSWD are not set: protected video will not play in this build')
    return false
  }
  runEvs('sign-pkg', appOutDir, options)
  return true
}

export function verifyVmp(appOutDir, options = {}) {
  runEvs('verify-pkg', appOutDir, options)
}
