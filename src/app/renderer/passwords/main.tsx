import { createRoot } from 'react-dom/client'
import { applyPlatformAttribute } from '@/shared/renderer/platform'
import { PasswordsOverlay } from './PasswordsOverlay'
import '@/shared/renderer/ui/tokens.css'
import '@/shared/renderer/ui/ui.css'
import './passwords.css'

applyPlatformAttribute()

const container = document.getElementById('root')
if (container) {
  createRoot(container).render(<PasswordsOverlay />)
}
