import { createRoot } from 'react-dom/client'
import { TabDropPage } from './TabDrop'
import '@/shared/renderer/ui/tokens.css'
import '@/shared/renderer/ui/ui.css'
import './tabdrop.css'

const container = document.getElementById('root')
if (container) {
  createRoot(container).render(<TabDropPage />)
}
