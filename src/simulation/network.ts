import { finaleTarget, interruptions, offlineLimit } from './config'
import { activeCapacities, activeRegionalCapacity, capacities, goals, initialOrder, isNearby, regionByDay } from './model'
import type { GameSave, RegionProgress } from './model'

export function copyRegion(progress: RegionProgress): RegionProgress {
  return {
    ...progress, delivered: { ...progress.delivered },
    discovered: [...progress.discovered], collectibles: [...progress.collectibles], quests: [...progress.quests],
  }
}

export function reactToCompletion(save: GameSave, day: number, wasComplete: boolean) {
  if (wasComplete || !goals(save, day).complete) return
  const bonus = 15 + day * 3
  save.candy += bonus
  save.notice = `${regionByDay(day).name} complete! +${bonus} Candy Canes.`
}

export function addDisruption(save: GameSave) {
  const active = Object.keys(save.progress).map(Number).filter((day) => save.progress[day].hub > 0)
  if (save.disruption || !active.length) return false
  const first = save.ticks < 120
  const scenario = interruptions[first ? 0 : Math.floor(save.ticks / 47) % interruptions.length]
  const day = active[Math.floor(save.ticks / 41) % active.length]
  if (scenario.kind === 'wishlist') save.progress[day].orders += initialOrder(day)
  save.disruption = { ...scenario, day, remaining: scenario.threshold }
  save.notice = `${scenario.title}! ${scenario.description}`
  return true
}

// The difference of cumulative allowances preserves fractional rates without moving
// fractions of a present or rounding a half-speed route permanently down to zero.
function allowance(rate: number, seconds: number) {
  return Math.floor(rate * seconds + 1e-6) - Math.floor(rate * (seconds - 1) + 1e-6)
}

// The timer and player assists share a single settlement path. Callers own a copy of the order and region.
export function deliverManually(save: GameSave, rate: number) {
  const pending = save.pending
  if (!pending) return
  const region = regionByDay(save.day)
  const entity = region?.entities.find(({ id }) => id === pending.id)
  const progress = save.progress[save.day]
  if (pending.day !== save.day || !entity || !progress || !isNearby(save.position, entity)) {
    save.pending = null
    return
  }
  const wasComplete = goals(save, save.day).complete
  const previous = progress.delivered[entity.id] ?? 0
  const demand = entity.demand ?? 0
  const remaining = demand - previous
  const units = Math.min(rate, remaining, save.cargo, pending.remaining)
  if (units > 0) {
    save.cargo -= units
    save.delivered += units
    progress.delivered[entity.id] = previous + units
    pending.remaining -= units
    if (units === remaining) {
      const reward = 10 + Math.ceil(demand / 2)
      save.candy += reward
      save.notice = `${entity.name} is ready for Christmas! +${reward} Candy Canes.`
    }
    reactToCompletion(save, save.day, wasComplete)
  }
  if (units === remaining || save.cargo === 0 || pending.remaining === 0) {
    if (units < remaining && save.cargo === 0) save.notice = 'Your sleigh is empty. Refill at a workshop or delivery hub.'
    save.pending = null
  }
}

function simulateSecond(save: GameSave, active: number[], offline: boolean) {
  save.ticks++
  if (!offline) save.playtime++
  if (save.disruption) {
    save.disruption.remaining--
    if (save.disruption.remaining <= 0) {
      save.notice = `${save.disruption.title} resolved. Normal service has resumed.`
      save.disruption = null
    }
  } else if (!offline && !save.finale.launched && save.ticks % 127 === 0 && active.length) {
    addDisruption(save)
  }

  const normal = capacities(save)
  const limits = activeCapacities(save, normal)
  save.stock = Math.min(normal.storage, save.stock + allowance(limits.production, save.ticks))
  const deliveredBefore = save.delivered
  if (!offline) deliverManually(save, normal.manualRate)

  let sent = 0
  let fleet = allowance(limits.fleet, save.ticks)
  let finalRemaining = save.finale.launched && !save.finale.complete ? finaleTarget - save.finale.delivered : 0
  // Hold a small loading reserve so a busy network cannot lock Santa out of
  // manual orders. Christmas Dispatch can use the full warehouse inventory.
  const reserve = finalRemaining ? 0 : Math.min(normal.capacity, Math.floor(normal.storage / 4), Math.max(10, normal.production * 2))
  for (let index = 0; index < active.length; index++) {
    const day = active[(index + save.ticks) % active.length]
    const progress = save.progress[day]
    if (progress.orders === 0 && save.ticks % 45 === day) {
      progress.orders = initialOrder(day)
    }

    const capacity = activeRegionalCapacity(save, day, progress.hub)
    const regionalDemand = progress.orders + finalRemaining
    const toMove = Math.max(0, Math.min(
      regionalDemand - progress.stock, capacity.storage - progress.stock,
      allowance(capacity.route, save.ticks), fleet, save.stock - reserve,
    ))
    progress.stock += toMove
    save.stock -= toMove
    fleet -= toMove

    const dispatched = Math.min(progress.stock, regionalDemand, allowance(capacity.local, save.ticks))
    const christmasOrders = Math.min(finalRemaining, dispatched)
    save.finale.delivered += christmasOrders
    finalRemaining -= christmasOrders
    progress.stock -= dispatched
    progress.orders -= dispatched - christmasOrders
    progress.rate = dispatched
    sent += dispatched
  }

  const previous = save.delivered
  save.delivered += sent
  save.candy += Math.floor(save.delivered / 10) - Math.floor(previous / 10)
  save.rate = save.delivered - deliveredBefore
  save.bestRate = Math.max(save.bestRate, save.rate)

  if (save.finale.delivered >= finaleTarget && !save.finale.complete) {
    save.finale.complete = true
    save.notice = 'Christmas delivered! The network will keep serving regional orders.'
    save.candy += 250
  }
}

export function advance(save: GameSave, seconds: number, offline = false): GameSave {
  if (!Number.isFinite(seconds) || seconds <= 0) return save
  const elapsed = Math.min(offline ? offlineLimit : 60, seconds) + save.remainder
  const wholeSeconds = Math.floor(elapsed)
  const next: GameSave = { ...save, remainder: elapsed - wholeSeconds }
  if (wholeSeconds === 0) return next
  next.progress = { ...save.progress }
  const active: number[] = []
  for (const key of Object.keys(save.progress)) {
    const day = Number(key)
    const progress = save.progress[day]
    if (progress.hub) active.push(day)
    if (progress.hub || save.pending?.day === day) next.progress[day] = copyRegion(progress)
  }
  next.pending = save.pending && !offline ? { ...save.pending } : null
  next.finale = { ...save.finale }
  next.disruption = save.disruption ? { ...save.disruption } : null
  for (let count = 0; count < wholeSeconds; count++) simulateSecond(next, active, offline)
  return next
}
