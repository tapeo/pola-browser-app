import { createRoot } from 'react-dom/client'
import { applyPlatformAttribute } from '@/shared/renderer/platform'
import { LinkPreviewOverlay } from './LinkPreviewOverlay'
import '@/shared/renderer/ui/tokens.css'
import '@/shared/renderer/ui/ui.css'
import './linkpreview.css'

applyPlatformAttribute()

const container = document.getElementById('root')
if (container) {
  createRoot(container).render(<LinkPreviewOverlay />)
}
