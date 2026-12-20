import { createRoot } from 'react-dom/client'
import { NewTabPage } from './NewTabPage'
import '@/shared/renderer/ui/tokens.css'
import '@/shared/renderer/ui/ui.css'
import './newtab.css'

const container = document.getElementById('root')
if (container) {
  createRoot(container).render(<NewTabPage />)
}
