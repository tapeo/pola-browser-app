import tseslint from 'typescript-eslint'

const FEATURES = [
  'appearance',
  'themes',
  'shell',
  'keybindings',
  'profiles',
  'permissions',
  'tabs',
  'spaces',
  'navigation',
  'find',
  'downloads',
  'media',
  'side-panel',
  'extensions',
  'zen-import',
  'arc-import',
  'chrome-import',
  'safari-import',
  'suggestions',
  'webauthn',
  'default-browser',
  'statistics',
  'history',
  'onboarding',
  'sync',
  'memory',
  'license',
  'updater'
]

const FEATURE_DEPS = {
  appearance: [],
  themes: [],
  shell: [],
  keybindings: [],
  profiles: [],
  permissions: ['profiles'],
  downloads: ['profiles', 'shell'],
  tabs: ['shell', 'profiles', 'webauthn'],
  spaces: ['tabs', 'profiles', 'shell'],
  navigation: ['tabs', 'profiles', 'shell', 'suggestions'],
  find: ['tabs', 'shell'],
  media: ['tabs'],
  'side-panel': ['shell', 'profiles'],
  extensions: ['tabs', 'profiles', 'shell'],
  'zen-import': ['spaces', 'profiles', 'shell'],
  'arc-import': ['spaces', 'profiles', 'shell'],
  'chrome-import': ['spaces', 'profiles', 'shell'],
  'safari-import': ['spaces', 'profiles', 'shell'],
  suggestions: ['profiles', 'shell'],
  webauthn: ['profiles', 'shell', 'tabs'],
  'default-browser': ['shell'],
  statistics: ['tabs', 'profiles', 'shell'],
  history: ['profiles', 'shell'],
  onboarding: ['shell', 'navigation', 'zen-import', 'arc-import', 'chrome-import', 'safari-import', 'default-browser'],
  sync: ['shell'],
  memory: ['shell', 'tabs'],
  license: [],
  updater: []
}

const LEGACY_PLATFORM_FILES = [
  'src/app/main/bootstrap.ts',
  'src/features/arc-import/main/index.ts',
  'src/features/chrome-import/main/index.ts',
  'src/features/downloads/main/index.ts',
  'src/features/permissions/main/index.ts',
  'src/features/profiles/main/index.ts',
  'src/features/safari-import/main/index.ts',
  'src/features/shell/main/sidebar.ts',
  'src/features/tabs/main/manager.ts',
  'src/features/updater/main/capability.ts',
  'src/features/webauthn/main/entitlements.ts',
  'src/features/webauthn/main/index.ts'
]

const DEEP = ['@/features/*/main/*', '@/features/*/preload/*', '@/features/*/renderer/*', '@/app/*/*/*']

function rule(patterns, message) {
  return {
    'no-restricted-imports': ['error', { patterns: [{ group: patterns, message }] }]
  }
}

function layerOf(pathPart) {
  if (pathPart === 'main') {
    return ['renderer', 'preload']
  }
  if (pathPart === 'preload') {
    return ['main', 'renderer']
  }
  return ['main', 'preload']
}

function crossLayerPatterns(fromLayer) {
  const other = layerOf(fromLayer)
  const patterns = []
  for (const layer of other) {
    patterns.push(`@/features/*/${layer}`, `@/features/*/${layer}/**`)
  }
  if (fromLayer !== 'main') {
    patterns.push('@/shared/main', '@/shared/main/**', '@/app/main', '@/app/main/**')
  }
  if (fromLayer !== 'preload') {
    patterns.push('@/shared/preload', '@/shared/preload/**', '@/app/preload', '@/app/preload/**')
  }
  if (fromLayer !== 'renderer') {
    patterns.push('@/shared/renderer', '@/shared/renderer/**', '@/app/renderer', '@/app/renderer/**')
  }
  return patterns
}

const configs = [
  {
    ignores: ['out/**', 'dist/**', 'release/**', 'node_modules/**', 'e2e/**', 'scripts/**', '*.mjs']
  },
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'no-empty': ['error', { allowEmptyCatch: true }],
      'prefer-const': 'off'
    }
  }
]

configs.push({
  files: ['src/shared/common/**/*.{ts,tsx}', 'src/shared/main/**/*.{ts,tsx}'],
  rules: rule(
    ['@/features', '@/features/**', '@/app', '@/app/**', '@/shared/renderer', '@/shared/renderer/**', '@/shared/preload', '@/shared/preload/**'],
    'Il nucleo condiviso non dipende da app, funzionalità o dal renderer'
  )
})

configs.push({
  files: ['src/shared/preload/**/*.{ts,tsx}'],
  rules: rule(
    ['@/features', '@/features/**', '@/app', '@/app/**', '@/shared/main', '@/shared/main/**', '@/shared/renderer', '@/shared/renderer/**'],
    'Il preload condiviso non dipende da app, funzionalità, main o renderer'
  )
})

configs.push({
  files: ['src/shared/renderer/**/*.{ts,tsx}'],
  rules: rule(
    ['@/features', '@/features/**', '@/app', '@/app/**', '@/shared/main', '@/shared/main/**', '@/shared/preload', '@/shared/preload/**'],
    'Il renderer condiviso non dipende da app, funzionalità, main o preload'
  )
})

for (const fromLayer of ['main', 'preload', 'renderer']) {
  configs.push({
    files: [`src/app/${fromLayer}/**/*.{ts,tsx}`],
    rules: rule([...DEEP, ...crossLayerPatterns(fromLayer)], `Import non consentito nel livello ${fromLayer} di app`)
  })
}

for (const feature of FEATURES) {
  const allowed = new Set([feature, ...FEATURE_DEPS[feature]])
  const forbiddenFeatures = FEATURES.filter((name) => !allowed.has(name)).flatMap((name) => [
    `@/features/${name}`,
    `@/features/${name}/**`
  ])
  for (const fromLayer of ['main', 'preload', 'renderer']) {
    configs.push({
      files: [`src/features/${feature}/${fromLayer}/**/*.{ts,tsx}`],
      rules: rule(
        [
          ...DEEP,
          ...crossLayerPatterns(fromLayer),
          '@/app',
          '@/app/**',
          ...forbiddenFeatures
        ],
        `La funzionalità ${feature} non può importare questo modulo (API pubblica, processi separati, grafo delle dipendenze)`
      )
    })
  }
  configs.push({
    files: [`src/features/${feature}/shared/**/*.{ts,tsx}`],
    rules: rule(
      ['@/app', '@/app/**', '@/shared/main/**', '@/shared/preload/**', '@/shared/renderer/**', ...forbiddenFeatures],
      `Il contratto condiviso di ${feature} può contenere solo tipi e schemi`
    )
  })
}

configs.push({
  files: ['src/**/*.{ts,tsx}'],
  ignores: [
    'src/**/platform.ts',
    'src/**/*.darwin.ts',
    'src/**/*.win32.ts',
    'src/**/*.test.ts',
    'src/app/preload/**',
    ...LEGACY_PLATFORM_FILES
  ],
  rules: {
    'no-restricted-properties': [
      'error',
      {
        object: 'process',
        property: 'platform',
        message:
          'Usa un driver di piattaforma: process.platform è consentito solo nei file platform.ts, *.darwin.ts e *.win32.ts'
      }
    ]
  }
})

export default configs
