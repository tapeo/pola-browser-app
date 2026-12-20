import { createRoot } from 'react-dom/client'
import { DownloadsPage } from './Downloads'
import '@/shared/renderer/ui/tokens.css'
import '@/shared/renderer/ui/ui.css'
import './downloads.css'

const container = document.getElementById('root')
if (container) {
  createRoot(container).render(<DownloadsPage />)
}
