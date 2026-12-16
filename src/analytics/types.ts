export type Device = 'mobile' | 'tablet' | 'desktop'
export type Activity = 'playing' | 'paused' | 'menu'

export interface LiveSession {
  session_id: string
  device: Device
  day: number
  mode: 'authentic' | 'demo'
  delivered: number
  rate: number
  completed_regions: number
  hubs: number
  activity: Activity
  language: string
  last_seen: string
}

export interface DashboardSnapshot {
  generated_at: string
  active_sessions: number
  regions_active: number
  presents_in_saves: number
  total_rate: number
  by_device: Record<Device, number>
  by_region: { day: number; sessions: number }[]
  sessions: LiveSession[]
  truncated: boolean
  daily: {
    date: string
    sessions: number
    play_seconds: number
    deliveries: number
    completions: number
    errors: number
  }[]
  hourly: { hour: string; sessions: number }[]
  by_map: { day: number; completions: number; deliveries: number }[]
  service: { status: 'ok'; database: 'ok'; retention_at: string | null }
}

export type GameActivity = Pick<LiveSession, 'day' | 'mode' | 'delivered' | 'rate' | 'completed_regions' | 'hubs' | 'activity' | 'language'>

export type Heartbeat = GameActivity & { device: Device }
export interface SessionKey { session_id: string; write_token: string }
export interface GameEvent { kind: 'map_complete' | 'delivery' | 'error'; day: number; quantity: number }
export type IdentifiedEvent = GameEvent & { event_id: string }
