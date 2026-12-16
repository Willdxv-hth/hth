import type { DashboardSnapshot, Device } from './types'

export function validSnapshot(value: unknown): value is DashboardSnapshot {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as Partial<DashboardSnapshot>
  const finiteCount = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 0
  const validDay = (day: number) => Number.isInteger(day) && day >= 1 && day <= 25
  const timestamp = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value))
  return typeof candidate.generated_at === 'string' && Number.isFinite(Date.parse(candidate.generated_at)) &&
    ['active_sessions', 'regions_active', 'presents_in_saves', 'total_rate'].every(key =>
      finiteCount(candidate[key as keyof DashboardSnapshot])) &&
    typeof candidate.by_device === 'object' && candidate.by_device !== null &&
    ['mobile', 'tablet', 'desktop'].every(key => finiteCount(candidate.by_device?.[key as Device])) &&
    Array.isArray(candidate.by_region) && candidate.by_region.every(row =>
      row && validDay(row.day) && finiteCount(row.sessions)) &&
    Array.isArray(candidate.sessions) && candidate.sessions.every(row =>
      row && typeof row.session_id === 'string' && ['mobile', 'tablet', 'desktop'].includes(row.device) &&
      validDay(row.day) &&
      ['authentic', 'demo'].includes(row.mode) && ['playing', 'paused', 'menu'].includes(row.activity) &&
      ['delivered', 'rate', 'completed_regions', 'hubs'].every(key => finiteCount(row[key as keyof typeof row])) &&
      typeof row.language === 'string' && typeof row.last_seen === 'string' && Number.isFinite(Date.parse(row.last_seen))) &&
    Array.isArray(candidate.daily) && candidate.daily.length === 7 && candidate.daily.every(row =>
      row && /^\d{4}-\d{2}-\d{2}$/.test(row.date) && timestamp(row.date) &&
      [row.sessions, row.play_seconds, row.deliveries, row.completions, row.errors].every(finiteCount)) &&
    Array.isArray(candidate.hourly) && candidate.hourly.length === 24 && candidate.hourly.every(row =>
      row && timestamp(row.hour) && finiteCount(row.sessions)) &&
    Array.isArray(candidate.by_map) && candidate.by_map.length === 25 && candidate.by_map.every(row =>
      row && validDay(row.day) && finiteCount(row.deliveries) && finiteCount(row.completions)) &&
    candidate.service?.status === 'ok' && candidate.service.database === 'ok' &&
    (candidate.service.retention_at === null || timestamp(candidate.service.retention_at)) &&
    typeof candidate.truncated === 'boolean'
}
