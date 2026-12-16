import { regions, type Entity } from '../data/regions'
import { calendarDay, finaleStatus, getProgress, regionStats, type GameSave } from './gameState'
import { isNearby } from '../simulation/model'

export type Objective = { text: string; target?: Entity }
export type Lesson = { moved: boolean; greeted: boolean }

export function tutorial(save: GameSave, lesson: Lesson): Objective {
  const find = (kind: Entity['kind']) => regions[0].entities.find(item => item.kind === kind)!
  const mentor = find('mentor')
  const stop = find('delivery')
  if (!lesson.moved) return { text: 'Move with WASD, arrows or D-pad', target: mentor }
  if (!lesson.greeted) return { text: isNearby(save.position, mentor) ? 'Talk to Bernard · E / Space / tap' : 'Walk to Bernard', target: mentor }
  if (save.pending) return { text: 'Stay beside the cottage', target: stop }
  if (save.delivered < stop.demand!) return { text: `Deliver ${stop.demand! - save.delivered} at Snowdrop Cottage`, target: stop }
  if (!save.cargo) return { text: 'Refill at Santa’s Workshop', target: find('workshop') }
  if (!regionStats(save, 1).questDone) return { text: 'Fix the crooked tree', target: find('quest') }
  return { text: 'Training complete!' }
}

export function objective(save: GameSave, name = (item: Entity) => item.name, now = new Date()): Objective {
  const { day, cargo, stock, candy, pending } = save
  const available = calendarDay(save, now)
  if (day > available) return { text: 'Wait for December or play the demo' }
  const { entities } = regions[day - 1]
  const progress = getProgress(save, day)
  const info = regionStats(save, day)
  if (pending) return { text: 'Stay nearby to unload', target: entities.find(e => e.id === pending.id) }
  if (day === 25) {
    const final = finaleStatus(save)
    if (final.complete) return { text: 'View completion report' }
    if (final.missingRegions) return { text: `Calendar · finish ${final.missingRegions} regions` }
    if (final.missingHubs) return { text: `Network · build ${final.missingHubs} more hubs` }
    return { text: final.launched ? `Dispatch · ${final.target - final.delivered} left` : 'Launch Christmas Dispatch' }
  }
  const quest = entities.find(e => e.kind === 'quest' && !progress.quests.includes(e.id))
  if (day >= 3 && quest) return { text: `Task · ${name(quest)}`, target: quest }
  const stop = entities.find(e => e.kind === 'delivery' && (progress.delivered[e.id] ?? 0) < e.demand!)
  if (stop) {
    if (!cargo) {
      const local = info.hub && info.stock
      const target = entities.find(e => e.kind === (local ? 'hub' : 'workshop'))!
      return { text: local || stock ? `Refill · ${name(target)}` : 'Wait for workshop stock', target }
    }
    const left = stop.demand! - (progress.delivered[stop.id] ?? 0)
    return { text: `Deliver ${Math.min(cargo, left)} · ${name(stop)} (${left} left)`, target: stop }
  }
  if (!info.hub) return candy < info.hubCost
    ? { text: `Earn ${info.hubCost - candy} more canes for hub`, target: quest }
    : { text: 'Build hub in Mission', target: entities.find(e => e.kind === 'hub') }
  return { text: day < available ? `Calendar · visit Day ${day + 1}` : 'Upgrade at the Workshop' }
}
