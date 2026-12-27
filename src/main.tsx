import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { applyTheme, loadTheme } from './lib/theme'
import App from './App.tsx'

applyTheme(loadTheme())

sessionStorage.removeItem('reload')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
