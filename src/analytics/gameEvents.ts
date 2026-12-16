import { goals, regionByDay, type GameSave } from '../simulation/model'
import type { GameEvent } from './types'

// Only completed manual stop orders and newly completed regions generate events.
// Imported saves, demo profiles and initial progress establish a new baseline.
export function gameEvents(before: GameSave, after: GameSave): GameEvent[] {
  const events: GameEvent[] = []
  if (before.mode !== after.mode) return events
  const day = before.day
  const previous = before.progress[day]
  const current = after.progress[day]
  if (current && current !== previous) {
    for (const stop of regionByDay(day).entities) {
      if (stop.kind !== 'delivery' || !stop.demand) continue
      if ((current.delivered[stop.id] ?? 0) >= stop.demand && (previous?.delivered[stop.id] ?? 0) < stop.demand) {
        events.push({ kind: 'delivery', day, quantity: stop.demand })
      }
    }
    if (day !== 25 && goals(after, day).complete && !goals(before, day).complete) {
      events.push({ kind: 'map_complete', day, quantity: 1 })
    }
  }
  if (after.finale.complete && !before.finale.complete) events.push({ kind: 'map_complete', day: 25, quantity: 1 })
  return events
}
