export interface UserAgentBrandVersion {
  brand: string
  version: string
}

export interface UserAgentMetadata {
  brands: UserAgentBrandVersion[]
  fullVersionList: UserAgentBrandVersion[]
  platform: string
  platformVersion: string
  architecture: string
  bitness: string
  model: string
  formFactors: string[]
  mobile: boolean
  wow64: boolean
}

export interface ChromeIdentity {
  userAgent: string
  fullVersion: string
  metadata: UserAgentMetadata
}

export interface ChromeEnvironment {
  chromeVersion: string
  platform: string
  arch: string
  systemVersion: string
}

const FALLBACK_MAJOR = '156'
const GREASE_CHARS = [' ', '(', ':', '-', '.', '/', ')', ';', '=', '?', '_']
const GREASE_VERSIONS = ['8', '99', '24']
const BRAND_ORDERS_3: number[][] = [
  [0, 1, 2],
  [0, 2, 1],
  [1, 0, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0]
]

function chromePlatformVersion(platform: string, systemVersion: string): string {
  if (platform === 'linux') {
    return ''
  }
  return systemVersion
}

function chromePlatform(platform: string): string {
  if (platform === 'darwin') {
    return 'macOS'
  }
  if (platform === 'win32') {
    return 'Windows'
  }
  return 'Linux'
}

function chromeArchitecture(arch: string): string {
  if (arch === 'arm64' || arch === 'arm') {
    return 'arm'
  }
  return 'x86'
}

function chromeBitness(arch: string): string {
  return arch === 'ia32' ? '32' : '64'
}

function rawUserAgent(platform: string, reducedVersion: string): string {
  if (platform === 'darwin') {
    return `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${reducedVersion} Safari/537.36`
  }
  if (platform === 'win32') {
    return `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${reducedVersion} Safari/537.36`
  }
  return `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${reducedVersion} Safari/537.36`
}

export function chromeMajor(chromeVersion: string = process.versions.chrome): string {
  return chromeVersion.split('.')[0] || FALLBACK_MAJOR
}

function brandList(major: string, chromeVersion: string, full: boolean): UserAgentBrandVersion[] {
  const seed = Number.parseInt(major, 10) || Number.parseInt(FALLBACK_MAJOR, 10)
  const greaseBrand = `Not${GREASE_CHARS[seed % GREASE_CHARS.length]}A${GREASE_CHARS[(seed + 1) % GREASE_CHARS.length]}Brand`
  const greaseVersion = GREASE_VERSIONS[seed % GREASE_VERSIONS.length]
  const chromiumVersion = full ? chromeVersion : major
  const entries: UserAgentBrandVersion[] = [
    { brand: greaseBrand, version: full ? `${greaseVersion}.0.0.0` : greaseVersion },
    { brand: 'Chromium', version: chromiumVersion },
    { brand: 'Google Chrome', version: chromiumVersion }
  ]
  return entries
}

function shuffleBrands(entries: UserAgentBrandVersion[], seed: number): UserAgentBrandVersion[] {
  const order = BRAND_ORDERS_3[seed % BRAND_ORDERS_3.length]
  const shuffled: UserAgentBrandVersion[] = new Array(entries.length)
  order.forEach((target, index) => {
    shuffled[target] = entries[index]
  })
  return shuffled
}

export function buildChromeIdentity(env: ChromeEnvironment): ChromeIdentity {
  const major = chromeMajor(env.chromeVersion)
  const seed = Number.parseInt(major, 10) || Number.parseInt(FALLBACK_MAJOR, 10)
  const reducedVersion = `${major}.0.0.0`
  const fullVersion = env.chromeVersion || reducedVersion
  const brands = shuffleBrands(brandList(major, fullVersion, false), seed)
  const fullVersionList = shuffleBrands(brandList(major, fullVersion, true), seed)
  return {
    userAgent: rawUserAgent(env.platform, reducedVersion),
    fullVersion,
    metadata: {
      brands,
      fullVersionList,
      platform: chromePlatform(env.platform),
      platformVersion: chromePlatformVersion(env.platform, env.systemVersion),
      architecture: chromeArchitecture(env.arch),
      bitness: chromeBitness(env.arch),
      model: '',
      formFactors: ['Desktop'],
      mobile: false,
      wow64: false
    }
  }
}

function serializeBrandList(list: UserAgentBrandVersion[]): string {
  return list.map((entry) => `"${entry.brand}";v="${entry.version}"`).join(', ')
}

export function chromeClientHintHeaders(identity: ChromeIdentity): Record<string, string> {
  const metadata = identity.metadata
  return {
    'sec-ch-ua': serializeBrandList(metadata.brands),
    'sec-ch-ua-full-version-list': serializeBrandList(metadata.fullVersionList),
    'sec-ch-ua-full-version': `"${identity.fullVersion}"`,
    'sec-ch-ua-mobile': metadata.mobile ? '?1' : '?0',
    'sec-ch-ua-platform': `"${metadata.platform}"`,
    'sec-ch-ua-platform-version': `"${metadata.platformVersion}"`,
    'sec-ch-ua-arch': `"${metadata.architecture}"`,
    'sec-ch-ua-bitness': `"${metadata.bitness}"`,
    'sec-ch-ua-model': `"${metadata.model}"`,
    'sec-ch-ua-wow64': metadata.wow64 ? '?1' : '?0',
    'sec-ch-ua-form-factors': metadata.formFactors.map((factor) => `"${factor}"`).join(', ')
  }
}

const LOW_ENTROPY_HEADER_NAMES = ['sec-ch-ua', 'sec-ch-ua-mobile', 'sec-ch-ua-platform']

export function lowEntropyClientHintHeaders(identity: ChromeIdentity): Record<string, string> {
  const all = chromeClientHintHeaders(identity)
  const selected: Record<string, string> = {}
  for (const header of LOW_ENTROPY_HEADER_NAMES) {
    selected[header] = all[header]
  }
  return selected
}
