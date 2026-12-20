import { defineConfig } from '@playwright/test'

const headed = process.env.POLA_E2E_HEADED === '1' || Boolean(process.env.PWDEBUG)
const windowTests = /@window/
let grepInvert: RegExp | undefined
if (!headed) {
  grepInvert = windowTests
}

export default defineConfig({
  testDir: './tests',
  timeout: 60000,
  expect: { timeout: 10000 },
  workers: 1,
  fullyParallel: false,
  maxFailures: 1,
  grepInvert,
  reporter: [['list']],
  use: {
    trace: 'off'
  }
})
