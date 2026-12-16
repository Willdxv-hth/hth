import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { validSnapshot } from '../analytics/dashboardSnapshot'
import { History } from '../analytics/History'
import type { DashboardSnapshot } from '../analytics/types'

function emptySnapshot(): DashboardSnapshot {
  const sevenDays = Array.from({ length: 7 }, (_, index) => `2026-12-${10 + index}`)
  return {
    generated_at: '2026-12-16T23:30:00Z', service: { status: 'ok', database: 'ok', retention_at: null },
    active_sessions: 0, regions_active: 0, presents_in_saves: 0, total_rate: 0,
    by_device: { desktop: 0, mobile: 0, tablet: 0 }, by_region: [], sessions: [], truncated: false,
    daily: sevenDays.map(date => ({ date, sessions: 0, play_seconds: 0, deliveries: 0, completions: 0, errors: 0 })),
    hourly: Array.from({ length: 24 }, (_, index) => ({
      hour: `2026-12-16T${String(index).padStart(2, '0')}:00:00Z`, sessions: 0,
    })),
    by_map: Array.from({ length: 25 }, (_, index) => ({ day: index + 1, completions: 0, deliveries: 0 })),
  }
}

describe('dashboard snapshots', () => {
  it('shows an empty period only for a complete, successful response', () => {
    const snapshot = emptySnapshot()
    expect(validSnapshot(snapshot)).toBe(true)
    expect(validSnapshot(null)).toBe(false)
    expect(validSnapshot({ ...snapshot, hourly: [] })).toBe(false)
    expect(validSnapshot({ ...snapshot, service: { status: 'error' } })).toBe(false)
    snapshot.daily[4].errors = NaN
    expect(validSnapshot(snapshot)).toBe(false)
  })

  it('renders daily totals, hourly text equivalents and map delivery/completion data', () => {
    const snapshot = emptySnapshot()
    snapshot.daily[0].play_seconds = 5400
    snapshot.hourly[9].sessions = 4
    snapshot.by_map[24].completions = 12
    const html = renderToStaticMarkup(<History snapshot={snapshot}/>)
    expect(html).toContain('1h 30m')
    expect(html).toContain('Highest hourly count 4')
    expect(html).toContain('16 Dec · 09:00 UTC</dt><dd>4</dd>')
    expect(html).toContain('Day 25')
    expect(html).toContain('<td>12</td>')
    expect(html).toContain('Awaiting first successful run')
  })
})
