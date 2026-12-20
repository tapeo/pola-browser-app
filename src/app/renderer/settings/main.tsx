import { createRoot } from 'react-dom/client'
import { Settings } from './Settings'
import '@/shared/renderer/ui/tokens.css'
import '@/shared/renderer/ui/ui.css'
import './settings.css'

const container = document.getElementById('root')
if (container) {
  createRoot(container).render(<Settings />)
}
