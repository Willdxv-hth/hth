import type { Device } from './types'

export const HEARTBEAT_MS = 15_000
export const IDLE_MS = 60_000
export const EXPIRES_MS = 75_000

export function isInteracting(visible: boolean, lastInput: number | null, now: number): boolean {
  return visible && lastInput !== null && now >= lastInput && now - lastInput < IDLE_MS
}

export function deviceCategory(width: number, touch: boolean): Device {
  if (!touch) return 'desktop'
  return width < 768 ? 'mobile' : 'tablet'
}
