import { regions } from '../data/regions'
import type { DashboardSnapshot } from './types'

const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const hourFormat = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })
const number = new Intl.NumberFormat('en-GB')

function playtime(seconds: number) {
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.floor(seconds / 60)
  return minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`
}

function HourlyChart({ hourly }: { hourly: DashboardSnapshot['hourly'] }) {
  const highest = Math.max(...hourly.map(row => row.sessions))
  const first = new Date(hourly[0].hour)
  const last = new Date(hourly[hourly.length - 1].hour)
  return <section className="live-dashboard__panel" aria-labelledby="dashboard-hourly">
    <div className="live-dashboard__panel-heading"><h3 id="dashboard-hourly">Hourly session starts</h3></div>
    <p className="live-dashboard__table-note">Last 24 hours · UTC · Highest hourly count {number.format(highest)}</p>
    <div className="live-dashboard__hour-chart" aria-hidden="true">
      {hourly.map(row => <div key={row.hour} title={`${hourFormat.format(new Date(row.hour))} UTC · ${row.sessions} starts`}>
        <i style={{ height: `${highest ? row.sessions / highest * 100 : 0}%` }}/>
      </div>)}
    </div>
    <div className="live-dashboard__axis" aria-hidden="true">
      <span>{dateFormat.format(first)} {hourFormat.format(first)}</span><span>{dateFormat.format(last)} {hourFormat.format(last)}</span>
    </div>
    <details className="live-dashboard__details">
      <summary>Counts by hour</summary>
      <dl className="live-dashboard__hour-values">
        {hourly.map(row => <div key={row.hour}><dt>{dateFormat.format(new Date(row.hour))} · {hourFormat.format(new Date(row.hour))} UTC</dt><dd>{number.format(row.sessions)}</dd></div>)}
      </dl>
    </details>
  </section>
}

export function History({ snapshot }: { snapshot: DashboardSnapshot }) {
  const maps = snapshot.by_map.filter(map => map.deliveries || map.completions)
  const cleanup = snapshot.service.retention_at
  return <div className="live-dashboard__history">
    <section className="live-dashboard__panel" aria-labelledby="dashboard-daily">
      <div className="live-dashboard__panel-heading"><h3 id="dashboard-daily">Daily activity</h3></div>
      <p className="live-dashboard__table-note">Retained activity over seven UTC dates, including today so far. Playtime estimates active play between updates. Deliveries count completed manual orders.</p>
      <div className="live-dashboard__table-scroll" role="region" aria-label="Daily activity table" tabIndex={0}>
        <table>
          <thead><tr>{['Date (UTC)', 'Session starts', 'Playtime', 'Deliveries', 'Map completions', 'Game errors'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{[...snapshot.daily].reverse().map(row => <tr key={row.date}>
            <th scope="row"><time dateTime={row.date}>{dateFormat.format(new Date(row.date))}</time></th>
            <td>{number.format(row.sessions)}</td><td>{playtime(row.play_seconds)}</td><td>{number.format(row.deliveries)}</td>
            <td>{number.format(row.completions)}</td><td>{number.format(row.errors)}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </section>

    <div className="live-dashboard__breakdowns">
      <HourlyChart hourly={snapshot.hourly}/>
      <section className="live-dashboard__panel" aria-labelledby="dashboard-maps">
        <div className="live-dashboard__panel-heading"><h3 id="dashboard-maps">Map progress</h3></div>
        <p className="live-dashboard__table-note">Maps with reported completions or deliveries in the last seven UTC dates.</p>
        {maps.length ? <div className="live-dashboard__table-scroll live-dashboard__map-table" role="region" aria-label="Map progress table" tabIndex={0}>
          <table><thead><tr><th scope="col">Map</th><th scope="col">Completions</th><th scope="col">Deliveries</th></tr></thead>
            <tbody>{maps.map(map => <tr key={map.day}>
              <th scope="row">Day {map.day}<span className="live-dashboard__cell-detail">{regions[map.day - 1].name}</span></th>
              <td>{number.format(map.completions)}</td><td>{number.format(map.deliveries)}</td>
            </tr>)}</tbody>
          </table>
        </div> : <p className="live-dashboard__empty">No map completions or deliveries reported in this period.</p>}
      </section>
    </div>

    <section className="live-dashboard__panel" aria-labelledby="dashboard-service">
      <div className="live-dashboard__panel-heading"><h3 id="dashboard-service">Service status</h3></div>
      <dl className="live-dashboard__service-values">
        <div><dt>API</dt><dd>Connected</dd></div>
        <div><dt>SQLite</dt><dd>Responding</dd></div>
        <div><dt>Last retention run</dt><dd>{cleanup ? <time dateTime={cleanup}>{new Date(cleanup).toLocaleString()}</time> : 'Awaiting first successful run'}</dd></div>
      </dl>
    </section>
  </div>
}
