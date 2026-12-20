import { contextBridge, ipcRenderer } from 'electron'

interface BrandVersion {
  brand: string
  version: string
}

interface UserAgentMetadata {
  brands: BrandVersion[]
  fullVersionList: BrandVersion[]
  platform: string
  platformVersion: string
  architecture: string
  bitness: string
  model: string
  formFactors: string[]
  mobile: boolean
  wow64: boolean
}

const IDENTITY_ARGUMENT_PREFIX = '--pola-profile-identity='

function readMetadata(): UserAgentMetadata {
  for (const argument of process.argv) {
    if (!argument.startsWith(IDENTITY_ARGUMENT_PREFIX)) {
      continue
    }
    try {
      return JSON.parse(decodeURIComponent(argument.slice(IDENTITY_ARGUMENT_PREFIX.length))) as UserAgentMetadata
    } catch {
      break
    }
  }
  return ipcRenderer.sendSync('pola:profile-identity') as UserAgentMetadata
}

const metadata = readMetadata()

// Runs in the page's main world, so it must not reference anything from this module.
function installUserAgentData(data: UserAgentMetadata): void {
  const copyList = (list: BrandVersion[]) => {
    const entries = list.map((entry) => Object.freeze({ brand: entry.brand, version: entry.version }))
    return Object.freeze(entries)
  }
  const brands = copyList(data.brands)
  const fullVersionList = copyList(data.fullVersionList)
  const highEntropy: Record<string, unknown> = {
    architecture: data.architecture,
    bitness: data.bitness,
    fullVersionList,
    model: data.model,
    formFactors: data.formFactors,
    platformVersion: data.platformVersion,
    wow64: data.wow64
  }

  function getHighEntropyValues(hints: string[]): Promise<Record<string, unknown>> {
    const result: Record<string, unknown> = {
      brands,
      mobile: data.mobile,
      platform: data.platform
    }
    const requested = Array.isArray(hints) ? hints : []
    for (const hint of requested) {
      if (Object.prototype.hasOwnProperty.call(highEntropy, hint)) {
        result[hint] = highEntropy[hint]
      }
    }
    return Promise.resolve(result)
  }

  function toJSON(): Record<string, unknown> {
    return {
      brands,
      mobile: data.mobile,
      platform: data.platform
    }
  }

  const scope = globalThis as unknown as Record<string, unknown>
  const chromeExisting = scope.chrome as Record<string, unknown> | undefined
  const chrome = chromeExisting ?? {}
  if (!chromeExisting) {
    Object.defineProperty(scope, 'chrome', {
      value: chrome,
      enumerable: true,
      configurable: true,
      writable: true
    })
  }
  const defineChrome = (name: string, value: unknown) => {
    if (!(name in chrome)) {
      Object.defineProperty(chrome, name, {
        value,
        enumerable: true,
        configurable: true,
        writable: true
      })
    }
  }
  defineChrome('loadTimes', function loadTimes() {
    return {
      requestTime: 0,
      startLoadTime: 0,
      commitLoadTime: 0,
      finishDocumentLoadTime: 0,
      finishLoadTime: 0,
      firstPaintTime: 0,
      firstPaintAfterLoadTime: 0,
      navigationType: 'Other',
      wasFetchedWithHTTPSS: false,
      wasFetchedWithHTTP: false,
      wasFetchedWithEarlyHints: false,
      connectionInfo: 'http/2',
      npnNegotiatedProtocol: 'h2',
      navigationStart: 0
    }
  })
  defineChrome('csi', function csi() {
    return {
      startE: 0,
      onloadT: 0,
      pageT: 0,
      tran: 0,
      tid: 0
    }
  })
  defineChrome('app', {
    isInstalled: false,
    InstallState: { DISABLED: 0, INSTALLED: 1, NOT_INSTALLED: 2 },
    RunningState: { CANNOT_RUN: 0, READY_TO_RUN: 1, RUNNING: 2 },
    getDetails: () => null,
    getIsInstalled: () => false
  })
  const navigatorCtor = scope.Navigator as { prototype?: object } | undefined
  const uaDataCtor = scope.NavigatorUAData as { prototype?: object } | undefined
  const target = navigatorCtor?.prototype ?? scope
  const prototype = uaDataCtor?.prototype ?? Object.prototype
  const uaData = Object.create(prototype) as object
  Object.defineProperties(uaData, {
    brands: { value: brands, enumerable: true },
    mobile: { value: data.mobile, enumerable: true },
    platform: { value: data.platform, enumerable: true },
    getHighEntropyValues: {
      value: getHighEntropyValues,
      enumerable: true,
      writable: true,
      configurable: true
    },
    toJSON: {
      value: toJSON,
      enumerable: true,
      writable: true,
      configurable: true
    }
  })
  Object.defineProperty(target, 'userAgentData', {
    configurable: true,
    enumerable: true,
    get: () => uaData
  })
}

contextBridge.executeInMainWorld({ func: installUserAgentData, args: [metadata] })
