import { createRoot } from 'react-dom/client'
import { Welcome } from './Welcome'
import '@/shared/renderer/ui/tokens.css'
import '@/shared/renderer/ui/ui.css'
import './welcome.css'

const container = document.getElementById('root')
if (container) {
  createRoot(container).render(<Welcome />)
}
