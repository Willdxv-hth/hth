import { CookieBar } from './CookieBar'
import React from 'react'
import { isDashboard } from './routes'
import { createRoot } from 'react-dom/client'
import '@fontsource/pixelify-sans/latin-700.css'
import '@fontsource/ibm-plex-mono/latin-400.css'
import '@fontsource/ibm-plex-mono/latin-600.css'
import '@fontsource/ibm-plex-mono/cyrillic-400.css'
import '@fontsource/ibm-plex-mono/cyrillic-600.css'
import '@fontsource/noto-sans-devanagari/devanagari-400.css'
import '@fontsource/noto-sans-devanagari/devanagari-600.css'
import { I18nProvider } from './i18n'
import './style.css'
import './cabinet.css'
import { lazy, Suspense, useEffect, useState } from 'react'

const Dashboard = lazy(() => import('./analytics/Dashboard'))
const Game = lazy(() => import('./App').then(module => ({ default: module.App })))

function currentDashboard() {
  return isDashboard(window.location.pathname, window.location.hash)
}

function Site() {
  const [dashboard, setDashboard] = useState(currentDashboard)
  useEffect(() => {
    const onHash = () => setDashboard(currentDashboard())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  return <Suspense fallback={<p role="status">{dashboard ? 'Opening dashboard…' : 'Opening adventure…'}</p>}>
    {dashboard ? <Dashboard /> : <I18nProvider><Game />{import.meta.env.VITE_OFFLINE_BUILD !== 'true' && <CookieBar/>}</I18nProvider>}
  </Suspense>
}

createRoot(document.getElementById('root')!).render(<React.StrictMode><Site /></React.StrictMode>)
