import { createRoot } from 'react-dom/client'
import { applyPlatformAttribute } from '@/shared/renderer/platform'
import { SiteSettingsPage } from './SiteSettingsPage'
import '@/shared/renderer/ui/tokens.css'
import '@/shared/renderer/ui/ui.css'

applyPlatformAttribute()

const container = document.getElementById('root')
if (container) {
  createRoot(container).render(<SiteSettingsPage />)
}
