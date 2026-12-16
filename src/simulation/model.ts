import { regions } from '../data/regions'
import type { Entity } from '../data/regions'
import { finaleTarget, interruptions, maxLevel, requiredFinaleHubs, transports, upgradeCost, upgradeDefinitions } from './config'
import type { UpgradeKey } from './config'

export type Mode = 'authentic' | 'demo'
export type DemoProfile = 'early' | 'handover' | 'mid' | 'late' | 'finale'
export type Point = { x: number; y: number }
export type Disruption = Omit<(typeof interruptions)[number], 'cost' | 'threshold'> & {
  cost: number
  threshold: number
  remaining: number
  day: number
}

export interface RegionProgress {
  visited: boolean
  discovered: string[]
  delivered: Record<string, number>
  quests: string[]
  collectibles: string[]
  hub: number
  stock: number
  orders: number
  rate: number
}

export interface GameSave {
  version: 1
  mode: Mode
  seasonYear: number
  day: number
  simulatedDay: number | null
  position: Point
  candy: number
  cargo: number
  stock: number
  delivered: number
  rate: number
  bestRate: number
  playtime: number
  lastActive: number
  ticks: number
  remainder: number
  progress: Record<number, RegionProgress>
  pending: { day: number; id: string; remaining: number } | null
  disruption: Disruption | null
  notice: string
  finale: { launched: boolean; complete: boolean; delivered: number }
  upgrades: Record<UpgradeKey, number>
  owned: string[]
  equipped: string
}

const londonDate = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/London',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
})

export function londonYear(now = new Date()) {
  return Number(londonDate.formatToParts(now).find(({ type }) => type === 'year')?.value)
}

export function calendarDay(save: Pick<GameSave, 'mode' | 'simulatedDay'> & Partial<Pick<GameSave, 'seasonYear'>>, now = new Date()) {
  if (save.mode === 'demo') return save.simulatedDay ?? 25
  const date = londonDate.formatToParts(now)
  const year = Number(date.find(({ type }) => type === 'year')?.value)
  if (save.seasonYear && year > save.seasonYear) return 25
  if (save.seasonYear && year < save.seasonYear) return 0
  if (date.find(({ type }) => type === 'month')?.value !== '12') return 0
  return Math.min(25, Number(date.find(({ type }) => type === 'day')?.value ?? '0'))
}

export const blankProgress = (): RegionProgress => ({
  visited: false,
  discovered: [],
  delivered: {},
  quests: [],
  collectibles: [],
  hub: 0,
  stock: 0,
  orders: 0,
  rate: 0,
})

export const regionByDay = (day: number) => regions[day - 1]
export const getProgress = (save: GameSave, day: number) => save.progress[day] ?? blankProgress()

export function goals(save: GameSave, day: number) {
  const region = regionByDay(day)
  const progress = getProgress(save, day)
  const deliveries = region?.entities.filter(({ kind }) => kind === 'delivery') ?? []
  const required = deliveries.reduce((sum, entity) => sum + (entity.demand ?? 0), 0)
  const delivered = deliveries.reduce((sum, entity) => sum + (progress.delivered[entity.id] ?? 0), 0)
  const questDone = region?.entities.every(({ kind, id }) => kind !== 'quest' || progress.quests.includes(id)) ?? false
  const foundAll = region?.entities.every(({ kind, id }) => kind !== 'collectible' || progress.collectibles.includes(id)) ?? false
  const complete = day === 25 ? save.finale.complete : Boolean(region) && delivered >= required && (day < 3 || questDone)
  const mastered = complete && questDone && foundAll && delivered >= required
  const percent = day === 25
    ? Math.floor(save.finale.delivered / finaleTarget * 100)
    : Math.floor((delivered + (day >= 3 && questDone ? 10 : 0)) / Math.max(1, required + (day >= 3 ? 10 : 0)) * 100)
  return { required, delivered, complete, mastered, percent, questDone }
}

export function doorState(save: GameSave, day: number, now?: Date) {
  if (day < 1 || day > calendarDay(save, now)) return 'locked'
  const { complete, mastered } = goals(save, day)
  if (mastered) return 'mastered'
  if (complete) return 'completed'
  return getProgress(save, day).visited ? 'in-progress' : 'available'
}

export function transport(save: GameSave) {
  return transports.find(({ id }) => id === save.equipped) ?? transports[0]
}

function levelProduction(level: number) {
  return Math.floor(3 * (1.24 ** level - 1) + level)
}

function levelFleet(level: number) {
  return Math.floor(5 * (1.23 ** level - 1) + level * 2)
}

function milestone(save: GameSave, day: number) {
  const progress = save.progress[day]
  return !!progress && goals(save, day).complete
}

export function capacities(save: GameSave) {
  const method = transport(save)
  const upgrades = save.upgrades
  const production = 1 + levelProduction(upgrades.production)
    + (milestone(save, 6) ? 6 : 0) + (milestone(save, 11) ? 12 : 0) + (milestone(save, 15) ? 45 : 0)
  const storage = 100 + (upgrades.storage ? Math.round(120 * 1.28 ** (upgrades.storage - 1)) : 0)
    + (milestone(save, 12) ? 500 : 0) + (milestone(save, 23) ? 2_000 : 0)
  const fleet = method.rate + levelFleet(upgrades.fleet)
    + (milestone(save, 9) ? 12 : 0) + (milestone(save, 17) ? 35 : 0) + (milestone(save, 21) ? 100 : 0)
  const capacity = method.capacity + upgrades.capacity * 5
  const manualRate = method.rate + upgrades.handling
  return { production, storage, fleet, capacity, manualRate }
}

function regionalBase(day: number) {
  if (day === 1) return 1
  if (day <= 5) return day + 1
  if (day <= 10) return day * 2
  if (day <= 19) return day * 3
  return day * 5
}

export const regionalStorage = (day: number, hub: number) => regionalBase(day) * hub * 15

export function regionalCapacity(save: GameSave, day: number, hub: number) {
  const base = regionalBase(day)
  const route = base * hub + (hub > 0 ? Math.floor(save.upgrades.fleet / 3) : 0)
  const local = base * hub + (hub > 0 ? save.upgrades.handling : 0)
  const storage = regionalStorage(day, hub)
  return { route, local, storage }
}

function factor(save: GameSave, part: 'production' | 'fleet' | 'route' | 'local', day?: number) {
  const disruption = save.disruption
  if (!disruption) return 1
  switch (disruption.kind) {
    case 'storm': return part === 'fleet' ? (save.progress[19]?.quests.length ? 0.8 : 0.5) : 1
    case 'machinery': return part === 'production' ? 0.5 : 1
    case 'rail': return part === 'route' && day === disruption.day ? 0.5 : 1
    case 'jam': return part === 'local' && day === disruption.day ? 0.5 : 1
    case 'mischief': return part === 'fleet' || part === 'production' ? (save.progress[22]?.quests.length ? 0.85 : 0.6) : 1
    default: return 1
  }
}

export function activeCapacities(save: GameSave, base = capacities(save)) {
  return { ...base, production: base.production * factor(save, 'production'), fleet: base.fleet * factor(save, 'fleet') }
}

export function activeRegionalCapacity(save: GameSave, day: number, hub: number) {
  const base = regionalCapacity(save, day, hub)
  return { ...base, route: base.route * factor(save, 'route', day), local: base.local * factor(save, 'local', day) }
}

export const initialOrder = (day: number) => 160 + day * day * 55
export const hubCost = (day: number, level = 0) => upgradeCost(25 + (day - 1) * 5, level)

export function regionStats(save: GameSave, day: number) {
  const progress = getProgress(save, day)
  const local = activeRegionalCapacity(save, day, progress.hub)
  const network = activeCapacities(save)
  const bottleneck = !progress.hub ? 'No delivery hub'
    : !progress.orders ? 'Awaiting orders'
    : Math.min(network.production, network.fleet) < Math.min(local.route, local.local)
      ? (network.production <= network.fleet ? 'Workshop supply' : 'Shared transport')
      : local.route <= local.local ? 'Regional route' : 'Local unloading'
  return {
    ...goals(save, day), ...local, visited: progress.visited, discovered: progress.discovered,
    hub: progress.hub, stock: progress.stock, orders: progress.orders,
    rate: progress.rate, bottleneck, hubCost: hubCost(day), upgradeCost: hubCost(day, progress.hub),
  }
}

export function stats(save: GameSave) {
  const network = activeCapacities(save)
  let completed = 0
  let mastered = 0
  let hubCount = 0
  let collectibles = 0
  let orders = 0
  let regional = 0
  for (const key of Object.keys(save.progress)) {
    const day = Number(key)
    const progress = save.progress[day]
    const goal = goals(save, day)
    completed += Number(goal.complete)
    mastered += Number(goal.mastered)
    collectibles += progress.collectibles.length
    if (progress.hub) {
      hubCount++
      orders += progress.orders
      const local = activeRegionalCapacity(save, day, progress.hub)
      if (progress.orders || save.finale.launched) regional += Math.min(local.route, local.local)
    }
  }
  const bottleneck = !hubCount ? 'Build a delivery hub'
    : !regional ? 'Awaiting regional orders'
    : network.production <= Math.min(network.fleet, regional) ? 'Workshop supply'
    : network.fleet <= regional ? 'Shared transport' : 'Regional outposts'
  return {
    ...network, hubCount, stock: save.stock, cargo: save.cargo, delivered: save.delivered,
    rate: save.rate, bestRate: save.bestRate, orders, completed, mastered, collectibles, bottleneck,
  }
}

export interface UpgradeOption {
  key: string
  title: string
  description: string
  level: number
  cost: number
  current: number
  next: number
  unit: string
  locked?: boolean
  equipped?: boolean
}

export function upgradeOptions(save: GameSave): UpgradeOption[] {
  const values = { ...capacities(save), handling: capacities(save).manualRate }
  const regular = upgradeDefinitions.map((option) => {
    const { key } = option
    const level = save.upgrades[key]
    const cap = capacities({ ...save, upgrades: { ...save.upgrades, [key]: Math.min(level + 1, maxLevel) } })
    const next = key === 'handling' ? cap.manualRate : cap[key]
    return { ...option, level, cost: upgradeCost(option.baseCost, level), current: values[key], next, locked: level >= maxLevel }
  })
  const methods = transports.map((option) => ({
    key: option.id, title: option.name,
    description: `${option.capacity.toLocaleString('en-GB')} presents per trip · ${option.rate}/s base throughput.${
      option.unlockDay && !milestone(save, option.unlockDay) ? ` Complete Day ${option.unlockDay} to unlock.` : ''
    }`,
    level: Number(save.owned.includes(option.id)), cost: save.owned.includes(option.id) ? 0 : option.cost,
    current: transport(save).rate, next: option.rate, unit: '/s',
    locked: !!option.unlockDay && !milestone(save, option.unlockDay), equipped: save.equipped === option.id,
  }))
  return [...regular, ...methods]
}

export function finaleStatus(save: GameSave) {
  let missingRegions = 0
  let missingHubs = requiredFinaleHubs
  for (let day = 1; day < 25; day++) {
    if (!goals(save, day).complete) missingRegions++
    if (getProgress(save, day).hub) missingHubs--
  }
  missingHubs = Math.max(0, missingHubs)
  return {
    ...save.finale, ready: missingRegions === 0 && missingHubs === 0,
    target: finaleTarget, percent: Math.floor(save.finale.delivered * 100 / finaleTarget), missingRegions, missingHubs,
  }
}

export function achievements(save: GameSave) {
  const overview = stats(save)
  return [
    { id: 'first', title: 'First Delivery', description: 'Hand over your first present.', earned: save.delivered > 0 },
    { id: 'village', title: 'A Village Saved', description: 'Finish the Snowdrop Village orders.', earned: goals(save, 2).complete },
    { id: 'thousand', title: 'One Thousand Presents', description: 'Deliver one thousand presents.', earned: save.delivered >= 1_000 },
    { id: 'rail', title: 'Railway Tycoon', description: 'Place a delivery hub at Frostpeak Station.', earned: getProgress(save, 5).hub > 0 },
    { id: 'engineer', title: 'North Pole Engineer', description: 'Install ten workshop upgrades.', earned: Object.values(save.upgrades).reduce((a, b) => a + b, 0) >= 10 },
    { id: 'network', title: 'Global Distribution Expert', description: 'Operate at least twelve delivery hubs.', earned: overview.hubCount >= 12 },
    { id: 'doors', title: 'All Twenty-Five Doors', description: 'Visit every region.', earned: Object.values(save.progress).filter(({ visited }) => visited).length === 25 },
    { id: 'miracle', title: 'Christmas Miracle', description: 'Complete the Christmas Day operation.', earned: save.finale.complete },
    { id: 'master', title: 'Keeper of Christmas', description: 'Master all twenty-five regions.', earned: overview.mastered === 25 },
  ]
}

export const isNearby = (position: Point, entity: Entity) =>
  Math.abs(position.x - entity.x) + Math.abs(position.y - entity.y) <= 1
