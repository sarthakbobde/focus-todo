import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { applyStoredAccent, applyTheme } from './theme'

applyStoredAccent()
applyTheme() // before first paint, so there is no light flash for dark-mode users

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Ask the browser not to evict our IndexedDB under storage pressure (it may ignore this).
navigator.storage?.persist?.()
