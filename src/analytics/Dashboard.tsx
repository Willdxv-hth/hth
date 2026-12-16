import { useCallback, useEffect, useState, type CSSProperties, type FormEvent } from 'react'
import { gameLink } from '../routes'
import { regions } from '../data/regions'
import { api, ApiError } from './client'
import { validSnapshot } from './dashboardSnapshot'
import { History } from './History'
import { TicketInbox } from './TicketInbox'
import type { DashboardSnapshot } from './types'
import './dashboard.css'

const setupUrl = 'https://github.com/Willdxv-hth/hth/blob/main/docs/live-dashboard.md'
const number = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 })
const rate = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 1 })
const deviceLabels = { mobile: 'Mobile', tablet: 'Tablet', desktop: 'Desktop' } as const

function clock(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Unknown time' : date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

function age(lastSeen: string, generatedAt: string) {
  const seconds = Math.max(0, Math.floor((Date.parse(generatedAt) - Date.parse(lastSeen)) / 1000))
  return Number.isFinite(seconds) ? `${seconds}s ago` : 'Unknown'
}

function regionName(day: number) {
  return regions[day - 1]?.name ?? `Region ${day}`
}

function DashboardMark() {
  return <span className="live-dashboard__mark" aria-hidden="true">
    <svg viewBox="0 0 32 32" fill="none"><path d="M16 3v26M4.7 9.5l22.6 13M4.7 22.5l22.6-13M12 6l4 4 4-4M12 26l4-4 4 4M5 14l5-1-1-5M27 18l-5 1 1 5M5 18l5 1-1 5M27 14l-5-1 1-5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg>
  </span>
}

function DashboardHeader({ signedIn, signingOut, onSignOut }: { signedIn: boolean; signingOut: boolean; onSignOut: () => void }) {
  return <header className="live-dashboard__header">
    <div className="live-dashboard__brand"><DashboardMark/><div><span className="live-dashboard__eyebrow">Santa’s 25 Days · Owner dashboard</span><h1>Live dispatch</h1></div></div>
    <nav className="live-dashboard__actions" aria-label="Dashboard navigation">
      <a className="live-dashboard__button live-dashboard__button--quiet" href={gameLink(window.location.pathname)}>Back to game <span aria-hidden="true">↗</span></a>
      {signedIn && <button className="live-dashboard__button" type="button" onClick={onSignOut} disabled={signingOut}>{signingOut ? 'Signing out…' : 'Sign out'}</button>}
    </nav>
  </header>
}

export function Dashboard() {
  const [token, setToken] = useState<string | null>(null)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [authError, setAuthError] = useState('')
  const [signingIn, setSigningIn] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [locked, setLocked] = useState(false)
  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null)
  const [lastSynced, setLastSynced] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [syncError, setSyncError] = useState('')
  const [accessDenied, setAccessDenied] = useState(false)
  const [refresh, setRefresh] = useState(0)

  const clearSession = useCallback((message = '') => {
    setToken(null)
    setLocked(false)
    setSnapshot(null)
    setLastSynced(null)
    setSyncError('')
    setAuthError(message)
  }, [])
  const sessionExpired = useCallback(() => clearSession('Your sign-in has expired or been revoked. Sign in again.'), [clearSession])

  useEffect(() => {
    const client = api
    if (!client || !token || locked) return
    let current = true
    let inFlight = false
    let stopped = false
    let timer: number | undefined
    let controller: AbortController | undefined
    setSnapshot(null)
    setSyncError('')
    setAccessDenied(false)
    setLoading(true)

    const poll = async () => {
      if (!current || inFlight || stopped || document.hidden) return
      inFlight = true
      const requestController = new AbortController()
      controller = requestController
      try {
        const data = await client.snapshot(token, requestController.signal)
        if (!current || document.hidden || requestController.signal.aborted) return
        if (!validSnapshot(data)) {
          setSnapshot(null)
          setSyncError('The activity service returned an unexpected response. Check the API version.')
        } else {
          setSnapshot(data)
          setLastSynced(data.generated_at)
          setSyncError('')
        }
      } catch (error) {
        if (!current || document.hidden) return
        setSnapshot(null)
        if (error instanceof ApiError && error.status === 401) {
          stopped = true
          sessionExpired()
        } else if (error instanceof ApiError && error.status === 403) {
          stopped = true
          setAccessDenied(true)
          setSyncError('The server denied this account access to the dashboard.')
        } else {
          setSyncError('The activity service could not provide a snapshot. Retrying every five seconds.')
        }
      } finally {
        if (controller === requestController) controller = undefined
        inFlight = false
        if (current) {
          setLoading(false)
          if (!stopped && !document.hidden) timer = window.setTimeout(() => { void poll() }, 5000)
        }
      }
    }

    const onVisibility = () => {
      window.clearTimeout(timer)
      if (document.hidden) {
        setSnapshot(null)
        setLoading(false)
        controller?.abort()
      } else {
        if (!stopped) { setSnapshot(null); setLoading(true) }
        void poll()
      }
    }
    void poll()
    document.addEventListener('visibilitychange', onVisibility)
    return () => { current = false; window.clearTimeout(timer); controller?.abort(); document.removeEventListener('visibilitychange', onVisibility) }
  }, [token, locked, refresh, sessionExpired])

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!api || signingIn || signingOut) return
    setSigningIn(true)
    setAuthError('')
    try {
      const session = await api.login(username.trim(), password)
      setLoading(true)
      setToken(session.token)
    } catch (error) {
      if (error instanceof ApiError && [401, 422].includes(error.status)) {
        setAuthError('Check your username and password, then try again.')
      } else if (error instanceof ApiError && error.status === 429) {
        setAuthError('Too many sign-in attempts. Wait a few minutes before trying again.')
      } else {
        setAuthError('Could not reach the sign-in service. Please try again.')
      }
    } finally {
      setPassword('')
      setSigningIn(false)
    }
  }

  async function signOut() {
    if (!api || !token || signingOut) return
    setSigningOut(true)
    setLocked(true)
    setAuthError('')
    setSnapshot(null)
    try {
      await api.logout(token)
      clearSession()
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) clearSession()
      else setAuthError('The server could not confirm sign-out. Retry Sign out to revoke this session.')
    } finally {
      setSigningOut(false)
    }
  }

  return <main className="live-dashboard">
    <div className="live-dashboard__shell">
      <DashboardHeader signedIn={Boolean(token)} signingOut={signingOut} onSignOut={() => { void signOut() }}/>

      {!api ? <section className="live-dashboard__gate" aria-labelledby="dashboard-unconfigured">
        <div className="live-dashboard__gate-copy"><span className="live-dashboard__eyebrow">Connection needed</span><h2 id="dashboard-unconfigured">Live dashboard is not connected</h2><p>Set VITE_API_BASE_URL to your activity service and rebuild the site to enable the dashboard.</p><a className="live-dashboard__button live-dashboard__button--primary" href={setupUrl}>Open setup instructions <span aria-hidden="true">↗</span></a></div>
        <div className="live-dashboard__gate-detail"><h3>One private view of the adventure</h3><ul><li>See active sessions and the regions being explored.</li><li>Follow current save progress and delivery rates.</li><li>Keep access restricted to approved owner accounts.</li></ul><p>No player names, contact details or full save files are needed.</p></div>
      </section> : !token ? <section className="live-dashboard__gate" aria-labelledby="dashboard-sign-in">
        <div className="live-dashboard__gate-copy"><span className="live-dashboard__eyebrow">Private owner access</span><h2 id="dashboard-sign-in">A window into the adventure.</h2><p>See where anonymous sessions are playing right now, which devices they use, and how their deliveries are progressing.</p><p className="live-dashboard__muted">Sign in with an account approved by the project owner. Player accounts are not required.</p></div>
        <form className="live-dashboard__login" onSubmit={event => { void signIn(event) }}>
          <h3>Sign in to your dashboard</h3>
          <label>Username<input name="username" type="text" autoComplete="username" maxLength={64} autoCapitalize="none" spellCheck={false} required value={username} onChange={event => setUsername(event.currentTarget.value)} disabled={signingIn || signingOut}/></label>
          <label>Password<input name="password" type="password" autoComplete="current-password" maxLength={256} required value={password} onChange={event => setPassword(event.currentTarget.value)} disabled={signingIn || signingOut}/></label>
          {authError && <p className="live-dashboard__form-error" role="alert">{authError}</p>}
          <button className="live-dashboard__button live-dashboard__button--primary" type="submit" disabled={signingIn || signingOut}>{signingIn ? 'Signing in…' : signingOut ? 'Finishing sign-out…' : 'Sign in'}</button>
          <p>Access is checked by the server. There is no public sign-up.</p>
        </form>
      </section> : locked ? <div className="live-dashboard__notice" role="status">{authError || 'Signing out…'}</div> : <>
        <section className="live-dashboard__intro" aria-label="Live activity status">
          <div><span className="live-dashboard__eyebrow">Behind the scenes</span><h2>The adventure, right now.</h2><p>Each active game session counts separately, including multiple tabs. Gameplay figures are estimates from participating clients.</p></div>
          <div className={`live-dashboard__sync ${snapshot ? 'live-dashboard__sync--connected' : ''}`}>
            <span className="live-dashboard__sync-label" role="status"><i aria-hidden="true"/>{snapshot ? 'Connected' : accessDenied ? 'Access restricted' : loading ? 'Connecting…' : 'Service unavailable'}</span>
            <span>{snapshot ? `Updated ${clock(snapshot.generated_at)}` : lastSynced ? `Last update ${clock(lastSynced)}` : 'Waiting for an authorized update'}</span>
            {snapshot && <span>Refreshes every 5 seconds</span>}
          </div>
        </section>
        {authError && <p className="live-dashboard__form-error" role="alert">{authError}</p>}
        {syncError && <section className="live-dashboard__notice live-dashboard__notice--error" role="alert"><div><h3>{accessDenied ? 'This account is not an administrator' : 'Live activity is unavailable'}</h3><p>{syncError}</p>{lastSynced && <p>Last successful update at {clock(lastSynced)}.</p>}</div><button type="button" className="live-dashboard__button" onClick={() => setRefresh(value => value + 1)}>Try again</button></section>}
        {loading && !syncError && <div className="live-dashboard__notice" role="status">Fetching live activity…</div>}
        {snapshot && <LiveOverview snapshot={snapshot}/>}
        {!accessDenied && !signingOut && <TicketInbox token={token} onExpired={sessionExpired}/>}
      </>}

      <footer className="live-dashboard__footer"><span>Santa’s 25 Days · Live dispatch</span><p>Activity records contain device type, region, mode and progress. They do not contain player names, email addresses or full saves.</p></footer>
    </div>
  </main>
}

function LiveOverview({ snapshot }: { snapshot: DashboardSnapshot }) {
  const deviceTotal = Object.values(snapshot.by_device).reduce((sum, value) => sum + value, 0)
  const regionRows = [...snapshot.by_region].sort((a, b) => b.sessions - a.sessions || a.day - b.day)
  const busiestRegion = Math.max(1, ...regionRows.map(row => row.sessions))
  const metrics = [
    { label: 'Active sessions', value: number.format(snapshot.active_sessions), detail: 'Visible and recently interacting', tone: 'mint' },
    { label: 'Regions being explored', value: number.format(snapshot.regions_active), detail: 'Across the 25-day adventure', tone: 'gold' },
    { label: 'Presents in active saves', value: number.format(snapshot.presents_in_saves), detail: 'Total across current saves', tone: 'paper' },
    { label: 'Combined delivery rate', value: `${rate.format(snapshot.total_rate)} /s`, detail: 'Current rate across active sessions', tone: 'mint' },
  ]
  return <div className="live-dashboard__overview">
    <section className="live-dashboard__metrics" aria-label="Live statistics">
      {metrics.map(metric => <article className={`live-dashboard__metric live-dashboard__metric--${metric.tone}`} key={metric.label}><h3>{metric.label}</h3><strong>{metric.value}</strong><p>{metric.detail}</p></article>)}
    </section>
    <p className="live-dashboard__definition">A session is active while the game tab is visible and has received input within 60 seconds. Sessions expire after 75 seconds without an update.</p>

    <div className="live-dashboard__breakdowns">
      <section className="live-dashboard__panel" aria-labelledby="dashboard-devices"><div className="live-dashboard__panel-heading"><span className="live-dashboard__eyebrow">How they play</span><h3 id="dashboard-devices">Devices</h3></div>
        <div className="live-dashboard__device-bars">{(['mobile', 'tablet', 'desktop'] as const).map(device => {
          const count = snapshot.by_device[device]
          const percent = deviceTotal ? Math.round(count / deviceTotal * 100) : 0
          return <div className="live-dashboard__bar-row" key={device}><div><span>{deviceLabels[device]}</span><strong>{number.format(count)} <small>{percent}%</small></strong></div><div className="live-dashboard__bar-track" aria-hidden="true"><span style={{ '--live-bar-width': `${percent}%` } as CSSProperties}/></div></div>
        })}</div>
      </section>
      <section className="live-dashboard__panel" aria-labelledby="dashboard-regions"><div className="live-dashboard__panel-heading"><span className="live-dashboard__eyebrow">Where they play</span><h3 id="dashboard-regions">Active regions</h3></div>
        {regionRows.length ? <ol className="live-dashboard__region-bars">{regionRows.map(row => <li className="live-dashboard__bar-row" key={row.day}><div><span><small>Day {row.day}</small> {regionName(row.day)}</span><strong>{number.format(row.sessions)}</strong></div><div className="live-dashboard__bar-track" aria-hidden="true"><span style={{ '--live-bar-width': `${row.sessions / busiestRegion * 100}%` } as CSSProperties}/></div></li>)}</ol> : <p className="live-dashboard__empty">No regions are active right now.</p>}
      </section>
    </div>

    <History snapshot={snapshot}/>
    <section className="live-dashboard__panel live-dashboard__sessions" aria-labelledby="dashboard-sessions"><div className="live-dashboard__session-heading"><div className="live-dashboard__panel-heading"><span className="live-dashboard__eyebrow">On the map</span><h3 id="dashboard-sessions">Active sessions</h3></div><span className="live-dashboard__session-count">{number.format(snapshot.active_sessions)} active</span></div>
      {snapshot.sessions.length ? <><div className="live-dashboard__table-scroll" role="region" aria-label="Active sessions table" tabIndex={0}><table><thead><tr><th scope="col">Session</th><th scope="col">Region</th><th scope="col">Activity</th><th scope="col">Presents</th><th scope="col">Progress</th><th scope="col">Last seen</th></tr></thead><tbody>{snapshot.sessions.map(item => <tr key={item.session_id}><th scope="row"><span className="live-dashboard__session-id" title={item.session_id}>{item.session_id.slice(0, 8)}</span><span className="live-dashboard__cell-detail">{deviceLabels[item.device]}</span></th><td><span>Day {item.day}</span><span className="live-dashboard__cell-detail">{regionName(item.day)}</span></td><td><span className={`live-dashboard__activity live-dashboard__activity--${item.activity}`}>{item.activity}</span><span className="live-dashboard__cell-detail">{item.mode === 'demo' ? 'Demo' : 'Authentic'} · {item.language.toUpperCase()}</span></td><td><span>{number.format(item.delivered)}</span><span className="live-dashboard__cell-detail">{rate.format(item.rate)} /s</span></td><td><span>{item.completed_regions}/25 complete</span><span className="live-dashboard__cell-detail">{number.format(item.hubs)} {item.hubs === 1 ? 'hub' : 'hubs'}</span></td><td><time dateTime={item.last_seen} title={new Date(item.last_seen).toLocaleString()}>{age(item.last_seen, snapshot.generated_at)}</time></td></tr>)}</tbody></table></div>{snapshot.truncated && <p className="live-dashboard__table-note">Showing the 100 most recently active sessions. Summary counts include every active session.</p>}</> : <div className="live-dashboard__empty live-dashboard__empty--sessions"><DashboardMark/><h4>No active sessions right now</h4><p>New activity appears here when someone interacts with the game.</p></div>}
    </section>
  </div>
}

export default Dashboard
