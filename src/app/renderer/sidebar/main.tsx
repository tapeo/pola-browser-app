import { createRoot } from 'react-dom/client'
import { Sidebar } from './Sidebar'
import '@/shared/renderer/ui/tokens.css'
import '@/shared/renderer/ui/ui.css'
import './sidebar.css'

const container = document.getElementById('root')
if (container) {
  createRoot(container).render(<Sidebar />)
}
