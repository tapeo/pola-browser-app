import { useSiteRing } from './siteColors'

export function SiteRing({ favicon }: { favicon: string }) {
  const gradient = useSiteRing(favicon)
  if (!gradient) {
    return null
  }
  return <span className="essential-site-ring" style={{ background: gradient }} aria-hidden="true" />
}
