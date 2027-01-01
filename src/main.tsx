import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { applyTheme, loadTheme } from './lib/theme'
import App from './App.tsx'
import Crash from './components/Crash'

applyTheme(loadTheme())

sessionStorage.removeItem('reload')
document.documentElement.dataset.started = ''

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Crash>
      <App />
    </Crash>
  </StrictMode>,
)
