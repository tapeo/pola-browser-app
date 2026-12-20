const IGNORED_FEATURES = new Set(['noopener', 'noreferrer', 'attributionsrc'])

function isTruthyFeatureValue(value: string | undefined): boolean {
  if (value === undefined || value === '') {
    return true
  }
  return value !== '0' && value !== 'no' && value !== 'false'
}

export function isPopupFeatures(features: string): boolean {
  if (!features) {
    return false
  }
  let hasPopupFlag: boolean | null = null
  for (const raw of features.split(',')) {
    const token = raw.trim().toLowerCase()
    if (!token) {
      continue
    }
    const equals = token.indexOf('=')
    const key = (equals === -1 ? token : token.slice(0, equals)).trim()
    const value = equals === -1 ? undefined : token.slice(equals + 1).trim()
    if (key === 'popup') {
      hasPopupFlag = isTruthyFeatureValue(value)
      continue
    }
    if (IGNORED_FEATURES.has(key)) {
      continue
    }
    return true
  }
  return hasPopupFlag === true
}
