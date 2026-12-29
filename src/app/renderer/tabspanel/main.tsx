import { createRoot } from 'react-dom/client'
import { applyPlatformAttribute } from '@/shared/renderer/platform'
import { TabPanelPage } from './TabPanelPage'
import '@/shared/renderer/ui/tokens.css'
import '@/shared/renderer/ui/ui.css'
import './tabspanel.css'

applyPlatformAttribute()

const container = document.getElementById('root')
if (container) {
  createRoot(container).render(<TabPanelPage />)
}
