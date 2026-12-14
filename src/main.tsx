import React from 'react'
import { createRoot } from 'react-dom/client'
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

function Site() {
  const [dashboard, setDashboard] = useState(() => window.location.hash === '#dashboard')
  useEffect(() => {
    const onHash = () => setDashboard(window.location.hash === '#dashboard')
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  return <Suspense fallback={<p role="status">{dashboard ? 'Opening dashboard…' : 'Opening adventure…'}</p>}>
    {dashboard ? <Dashboard /> : <I18nProvider><Game /></I18nProvider>}
  </Suspense>
}

createRoot(document.getElementById('root')!).render(<React.StrictMode><Site /></React.StrictMode>)
