import { useEffect, useRef, useState } from 'react'
import { chooseAnalytics, useConsent } from './analytics/consent'
import './cookies.css'

export function CookieBar({ footer = false }: { footer?: boolean }) {
  const choice = useConsent()
  const [editing, setEditing] = useState(false)
  const settings = useRef<HTMLButtonElement>(null)
  const essential = useRef<HTMLButtonElement>(null)
  const visible = choice === null || editing

  useEffect(() => {
    if (editing) essential.current?.focus()
  }, [editing])

  function choose(allow: boolean) {
    chooseAnalytics(allow)
    if (editing) settings.current?.focus({ preventScroll: true })
    setEditing(false)
  }

  return <>
    {footer && <button ref={settings} type="button" onClick={() => setEditing(true)}>Cookie settings</button>}
    {visible && <aside className="cookie-bar" aria-label="Cookie settings">
      <div className="cookie-inner">
        <svg aria-hidden="true" viewBox="0 0 20 20" shapeRendering="crispEdges">
          <path fill="#613344" d="M6 1h8v2h3v3h2v8h-2v3h-3v2H6v-2H3v-3H1V6h2V3h3z"/>
          <path fill="#d77e38" d="M6 1h8v2h3v3h2v6h-2v3h-3v2H6v-2H3v-3H1V6h2V3h3z"/>
          <path fill="#ffcc73" d="M6 1h7v2h3v3h1v5h-2v3H6v-1H3V6h1V3h2z"/>
          <path fill="#6e3740" d="M6 4h3v3H6zm6 4h3v3h-3zm-6 2h2v2H6zm4 3h2v2h-2z"/>
          <path fill="#fff6da" d="M4 6h1v3H4zm6-4h2v1h-2z"/>
        </svg>
        <div className="cookie-copy">
          <strong>Cookies &amp; privacy</strong>
          <p>We save your game and settings on this device. May we share your device type, language and gameplay stats with the site owner to improve the game?</p>
          {editing && choice !== null && <p>Analytics are {choice ? 'on' : 'off'}.</p>}
        </div>
        <div className="cookie-actions">
          <button ref={essential} type="button" onClick={() => choose(false)}>Essential only</button>
          <button type="button" onClick={() => choose(true)}>Allow analytics</button>
        </div>
      </div>
    </aside>}
  </>
}
