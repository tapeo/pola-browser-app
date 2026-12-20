export interface RecommendedExtension {
  id: string
  name: string
  description: string
}

export const RECOMMENDED_EXTENSIONS: readonly RecommendedExtension[] = [
  {
    id: 'ddkjiahejlhfcafbddmgiahcphecmpfh',
    name: 'uBlock Origin Lite',
    description: 'Blocks ads and trackers'
  },
  {
    id: 'edibdbjcniadpccecjdfdjjppcpchdlm',
    name: "I still don't care about cookies",
    description: 'Hides cookie banners on most sites'
  },
  {
    id: 'eimadpbcbfnmbkopoojfekhnkhdbieeh',
    name: 'Dark Reader',
    description: 'Turns every website dark'
  },
  {
    id: 'nngceckbapebfimnlniiiahkandclblb',
    name: 'Bitwarden',
    description: "Saves and fills your passwords. Unlocking with the desktop app isn't available."
  },
  {
    id: 'pejdijmoenmkgeppbflobdenhhabjlaj',
    name: 'iCloud Passwords',
    description: 'Fills passwords saved in iCloud Keychain'
  }
]
