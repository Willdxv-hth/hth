import { regions } from '../data/regions'
import { maxLevel, transports } from '../simulation/config'
import type { UpgradeKey } from '../simulation/config'
import {
  blankProgress, calendarDay, capacities, finaleStatus, getProgress, goals, hubCost, initialOrder,
  isNearby, londonYear, regionByDay, upgradeOptions,
} from '../simulation/model'
import type { DemoProfile, GameSave, Mode, Point, RegionProgress } from '../simulation/model'
import { addDisruption, advance, deliverManually, copyRegion, reactToCompletion } from '../simulation/network'

export type { GameSave, Mode, DemoProfile, Point, RegionProgress } from '../simulation/model'
export { achievements, calendarDay, doorState, finaleStatus, getProgress, regionStats, stats, transport, upgradeOptions } from '../simulation/model'

export type Action =
  | { type: 'tick'; seconds: number }
  | { type: 'travel' | 'buildHub' | 'upgradeHub'; day: number }
  | ({ type: 'move' } & Point)
  | { type: 'interact' | 'deliver'; id: string }
  | { type: 'buy'; key: string }
  | { type: 'setDay'; day: number | null }
  | { type: 'assist' | 'refill' | 'resolve' | 'triggerDisruption' | 'launch' | 'dismiss' }

function visit(save: GameSave, day: number): GameSave {
  const region = regionByDay(day)
  return {
    ...save, day, position: { ...region.spawn }, pending: null,
    notice: save.day === day ? save.notice : `Arrived at ${region.name}. Explore the region to find its delivery stops.`,
    progress: { ...save.progress, [day]: { ...getProgress(save, day), visited: true } },
  }
}

export function newSave(mode: Mode, profile: DemoProfile = 'early'): GameSave {
  let save: GameSave = {
    version: 1, mode, seasonYear: londonYear(), simulatedDay: null, day: 1, position: { ...regions[0].spawn },
    candy: 5, cargo: 10, stock: 60, delivered: 0, rate: 0, bestRate: 0, playtime: 0,
    lastActive: Date.now(), ticks: 0, remainder: 0, progress: {}, pending: null, disruption: null,
    notice: 'Follow the gold marker. Press E, Space or tap beside it.',
    finale: { launched: false, complete: false, delivered: 0 },
    upgrades: { production: 0, storage: 0, capacity: 0, fleet: 0, handling: 0 },
    owned: ['sack'], equipped: 'sack',
  }
  if (mode !== 'demo' || profile === 'early') {
    if (calendarDay(save) >= 1) save = visit(save, 1)
    return save
  }

  const day = profile === 'handover' ? 2 : profile === 'mid' ? 12 : profile === 'late' ? 20 : 25
  save = visit(save, day)
  for (const region of regions.slice(0, day - 1)) {
    const progress = blankProgress()
    progress.visited = true
    for (const entity of region.entities) {
      if (entity.kind === 'quest') progress.quests.push(entity.id)
      if (entity.kind === 'collectible' && region.day % 3 === 0) progress.collectibles.push(entity.id)
      if (entity.kind === 'delivery') {
        progress.discovered.push(entity.id)
        progress.delivered[entity.id] = entity.demand ?? 0
        save.delivered += entity.demand ?? 0
      }
    }
    // Freeze the first route just before the player hands it to the elves.
    if (profile === 'handover') {
      const cottage = region.entities.find(e => e.kind === 'delivery')!
      return { ...save, day: 1, position: { x: cottage.x, y: cottage.y + 1 },
        progress: { 1: progress }, candy: hubCost(1), notice: 'Build hub in Mission' }
    }
    progress.hub = region.day % 3 !== 0 ? (profile === 'mid' ? 1 : 2) : 0
    progress.orders = progress.hub ? initialOrder(region.day) : 0
    save.progress[region.day] = progress
  }
  save.upgrades = profile === 'mid'
    ? { production: 6, storage: 5, capacity: 3, fleet: 4, handling: 2 }
    : { production: profile === 'finale' ? 16 : 10, storage: 12, capacity: 8, fleet: 10, handling: 6 }
  save.candy = profile === 'mid' ? 500 : 2_500
  save.owned = transports.filter(({ unlockDay }) => unlockDay < day).map(({ id }) => id)
  save.equipped = profile === 'mid' ? 'railway' : profile === 'late' ? 'depot' : 'express'
  const capacity = capacities(save)
  save.stock = capacity.storage
  save.cargo = capacity.capacity
  save.notice = profile === 'finale'
    ? 'The workshop is stocked and the regional hubs are ready. Open Christmas Dispatch to launch the final operation.'
    : 'This demonstration save has established hubs. Check the network to see what limits your next delivery.'
  return save
}

function notice(save: GameSave, message: string): GameSave {
  return save.notice === message ? save : { ...save, notice: message }
}

function editRegion(save: GameSave, day: number) {
  const progress = copyRegion(getProgress(save, day))
  const next = { ...save, progress: { ...save.progress, [day]: progress } }
  return { next, progress }
}

function discover(save: GameSave, id: string, progress: RegionProgress) {
  if (progress.discovered.includes(id)) return 0
  progress.discovered.push(id)
  const reward = 3 + Math.floor(save.day / 5)
  save.candy += reward
  return reward
}

function interact(save: GameSave, id: string): GameSave {
  const entity = regionByDay(save.day)?.entities.find((target) => target.id === id)
  if (!entity || !isNearby(save.position, entity) || save.day > calendarDay(save)) return save
  if (entity.kind === 'delivery') {
    const { next, progress } = editRegion(save, save.day)
    const reward = discover(next, id, progress)
    return reward ? notice(next, `Discovered ${entity.name}. +${reward} Candy Canes.`) : save
  }
  if (entity.kind === 'quest' || entity.kind === 'collectible') {
    const { next, progress } = editRegion(save, save.day)
    const quest = entity.kind === 'quest'
    const log = quest ? progress.quests : progress.collectibles
    if (log.includes(id)) return save
    const wasComplete = goals(save, save.day).complete
    log.push(id)
    const reward = (quest ? 10 : 14) + save.day
    next.candy += reward
    next.notice = `${quest ? 'Quest complete' : 'Collected'}: ${entity.name}. +${reward} Candy Canes.`
    reactToCompletion(next, save.day, wasComplete)
    return next
  }
  return save
}

function queueDelivery(save: GameSave, id: string): GameSave {
  const entity = regionByDay(save.day)?.entities.find((target) => target.id === id && target.kind === 'delivery')
  if (!entity || !isNearby(save.position, entity) || save.day > calendarDay(save)) return save
  if (save.pending?.day === save.day && save.pending.id === id) return save
  const { next, progress } = editRegion(save, save.day)
  discover(next, id, progress)
  const remaining = (entity.demand ?? 0) - (progress.delivered[id] ?? 0)
  if (remaining <= 0) return notice(next, `${entity.name} already has all its presents.`)
  if (!save.cargo) return notice(next, 'Your sleigh is empty. Refill at a workshop or delivery hub.')
  next.pending = { day: save.day, id, remaining: Math.min(save.cargo, remaining) }
  return notice(next, `Delivering to ${entity.name}…`)
}

function refill(save: GameSave): GameSave {
  const progress = getProgress(save, save.day)
  const entity = regionByDay(save.day)?.entities.find((entity) =>
    isNearby(save.position, entity) && (entity.kind === 'workshop' || (entity.kind === 'hub' && progress.hub > 0)),
  )
  if (!entity || save.day > calendarDay(save)) return notice(save, 'Stand beside a workshop or an active delivery hub to refill.')
  const { capacity } = capacities(save)
  const needed = capacity - save.cargo
  if (!needed) return notice(save, 'Your sleigh is already full.')
  const local = entity.kind === 'hub' ? Math.min(progress.stock, needed) : 0
  const workshop = Math.min(save.stock, needed - local)
  if (!local && !workshop) return notice(save, 'The workshops are making more presents. Check back in a moment.')
  const changed = local ? editRegion(save, save.day) : { next: { ...save }, progress }
  if (local) changed.progress.stock -= local
  changed.next.stock -= workshop
  changed.next.cargo += local + workshop
  return notice(changed.next, `Loaded ${local + workshop} presents.`)
}

function buildHub(save: GameSave, day: number, upgrade: boolean): GameSave {
  if (!regionByDay(day) || day > calendarDay(save)) return save
  const current = getProgress(save, day).hub
  if (!goals(save, day).complete || (upgrade ? !current : !!current)) return save
  if (current >= maxLevel) return notice(save, 'This outpost is fully upgraded.')
  const price = hubCost(day, current)
  if (save.candy < price) return notice(save, `The delivery hub needs ${price} Candy Canes.`)
  const { next, progress } = editRegion(save, day)
  progress.hub++
  if (!current) progress.orders = initialOrder(day)
  next.candy -= price
  return notice(next, `${regionByDay(day).name} hub ${upgrade ? 'upgraded' : 'built'}. The workshop is supplying its delivery route.`)
}

function buy(save: GameSave, key: string): GameSave {
  const option = upgradeOptions(save).find((option) => option.key === key)
  if (!option || option.equipped) return save
  if (option.locked) return notice(save, 'That upgrade is unavailable.')
  if (save.candy < option.cost) return notice(save, `You need ${option.cost} Candy Canes for ${option.title}.`)
  const upgrade = transports.find(({ id }) => id === key)
  if (upgrade) {
    const next: GameSave = {
      ...save, candy: save.candy - option.cost, equipped: key,
      owned: save.owned.includes(key) ? save.owned : [...save.owned, key],
    }
    if (next.cargo > capacities(next).capacity) {
      return notice(save, 'Finish the current load before equipping a smaller transport.')
    }
    return notice(next, `${option.title} equipped.`)
  }
  const stat = key as UpgradeKey
  return notice({
    ...save, candy: save.candy - option.cost, upgrades: { ...save.upgrades, [stat]: save.upgrades[stat] + 1 },
  }, `${option.title} upgraded to level ${option.level + 1}.`)
}

export function gameReducer(save: GameSave, action: Action): GameSave {
  switch (action.type) {
    case 'tick': return advance(save, action.seconds)
    case 'travel': {
      if (!regionByDay(action.day) || action.day > calendarDay(save)) return save
      if (save.day === action.day && getProgress(save, action.day).visited) return save
      return visit(save, action.day)
    }
    case 'move': {
      if (save.day > calendarDay(save)) return save
      const { x, y } = action
      if (!Number.isInteger(x) || !Number.isInteger(y) || !regionByDay(save.day).map[y]?.[x]) return save
      if (save.position.x === x && save.position.y === y) return save
      const entity = save.pending && regionByDay(save.day).entities.find(({ id }) => id === save.pending?.id)
      const staysNearby = entity && isNearby({ x, y }, entity)
      return {
        ...save, position: { x, y }, pending: staysNearby ? save.pending : null,
        notice: save.pending && !staysNearby ? 'Delivery paused. Return to the stop to deliver the remaining presents.' : save.notice,
      }
    }
    case 'interact': return interact(save, action.id)
    case 'deliver': return queueDelivery(save, action.id)
    case 'assist': {
      if (!save.pending || save.day > calendarDay(save)) return save
      const { next } = editRegion(save, save.day)
      next.pending = { ...save.pending }
      deliverManually(next, capacities(save).manualRate)
      return next
    }
    case 'refill': return refill(save)
    case 'buildHub': return buildHub(save, action.day, false)
    case 'upgradeHub': return buildHub(save, action.day, true)
    case 'buy': return buy(save, action.key)
    case 'setDay': {
      if (save.mode !== 'demo') return save
      if (action.day !== null && (!Number.isInteger(action.day) || action.day < 0 || action.day > 25)) return save
      const next = { ...save, simulatedDay: action.day }
      if (action.day === 0) return { ...next, day: 1, position: { ...regionByDay(1).spawn }, pending: null }
      return save.day > calendarDay(next) ? visit(next, calendarDay(next)) : next
    }
    case 'resolve': {
      if (!save.disruption) return save
      if (save.candy < save.disruption.cost) return notice(save, 'Your elves will resolve this automatically when the timer ends.')
      return notice({ ...save, disruption: null, candy: save.candy - save.disruption.cost }, `${save.disruption.title} resolved.`)
    }
    case 'triggerDisruption': {
      if (save.mode !== 'demo' || save.disruption) return save
      const next = { ...save, progress: Object.fromEntries(
        Object.entries(save.progress).map(([day, progress]) => [day, { ...progress }]),
      ) }
      return addDisruption(next) ? next : notice(save, 'Build a delivery hub to demonstrate a disruption.')
    }
    case 'launch': {
      if (save.day !== 25 || save.finale.launched || !finaleStatus(save).ready) return save
      return notice({ ...save, finale: { ...save.finale, launched: true } }, 'Christmas dispatch has begun. Presents are flowing to the world.')
    }
    case 'dismiss': return notice(save, '')
  }
}
