import { afterEach, describe, expect, it, vi } from 'vitest'
import { regions } from '../data/regions'
import { advance } from '../simulation/network'
import { calendarDay, doorState, finaleStatus, gameReducer, newSave, regionStats, stats, transport, upgradeOptions } from '../state/gameState'
import type { GameSave } from '../state/gameState'
import { exportSave, importSave, loadSave, storeSave } from '../state/saveManager'

function approach(save: GameSave, id: string) {
  const target = regions[save.day - 1].entities.find((entity) => entity.id === id)
  if (!target) throw new Error(`Unknown interaction: ${id}`)
  return gameReducer(save, { type: 'move', x: target.x, y: target.y })
}

function finishNorthPole() {
  let save = newSave('demo')
  for (const delivery of regions[0].entities.filter(({ kind }) => kind === 'delivery')) {
    save = approach(save, 'workshop')
    save = gameReducer(save, { type: 'refill' })
    save = approach(save, delivery.id)
    save = gameReducer(save, { type: 'deliver', id: delivery.id })
    save = gameReducer(save, { type: 'tick', seconds: delivery.demand ?? 0 })
  }
  return save
}

describe('calendar and progression', () => {
  it('unlocks real London dates and isolates demo progress', () => {
    const authentic = { ...newSave('authentic'), seasonYear: 2026 }
    const demo = gameReducer(newSave('demo'), { type: 'setDay', day: 3 })
    const londonMidnight = new Date('2026-12-04T16:00:00-08:00')
    expect(calendarDay(authentic, londonMidnight)).toBe(5)
    expect(doorState(authentic, 4, londonMidnight)).toBe('available')
    expect(doorState(authentic, 6, londonMidnight)).toBe('locked')
    expect(calendarDay(authentic, new Date('2026-11-30T23:59:59Z'))).toBe(0)
    expect(calendarDay(authentic, new Date('2026-12-31T12:00:00Z'))).toBe(25)
    expect(calendarDay(authentic, new Date('2027-01-01T12:00:00Z'))).toBe(25)
    expect(calendarDay(demo)).toBe(3)
    expect(gameReducer(demo, { type: 'travel', day: 4 })).toBe(demo)
    expect(gameReducer(demo, { type: 'travel', day: 3 }).day).toBe(3)
  })

  it('charges inventory at the manual rate, caps demand and rewards each order once', () => {
    let save = approach(newSave('demo'), 'delivery-1')
    const target = regions[0].entities.find(({ id }) => id === 'delivery-1')!
    save = gameReducer(save, { type: 'deliver', id: target.id })
    expect(save.delivered).toBe(0)
    expect(save.pending?.remaining).toBe(target.demand)
    save = gameReducer(save, { type: 'tick', seconds: 3.4 })
    expect(save.delivered).toBe(3)
    expect(save.cargo).toBe(7)
    save = gameReducer(save, { type: 'tick', seconds: 30 })
    expect(save.delivered).toBe(target.demand)
    expect(save.pending).toBeNull()
    const candy = save.candy
    save = gameReducer(save, { type: 'deliver', id: target.id })
    expect(save.pending).toBeNull()
    expect(save.candy).toBe(candy)
  })

  it('stops a manual delivery when Santa leaves the destination', () => {
    let save = approach(newSave('demo'), 'delivery-1')
    save = gameReducer(save, { type: 'deliver', id: 'delivery-1' })
    save = approach(save, 'workshop')
    expect(save.pending).toBeNull()
    expect(gameReducer(save, { type: 'tick', seconds: 5 }).delivered).toBe(0)
  })

  it('makes an outpost permanent and keeps it working after fast travel', () => {
    const completed = finishNorthPole()
    expect(completed.delivered).toBe(25)
    expect(doorState(completed, 1)).toBe('completed')
    let save = gameReducer(completed, { type: 'buildHub', day: 1 })
    expect(save.candy).toBeLessThan(completed.candy)
    save = gameReducer(save, { type: 'travel', day: 2 })
    save = gameReducer(save, { type: 'tick', seconds: 10 })
    expect(save.delivered).toBe(35)
    expect(stats(save).rate).toBe(1)
    expect(regionStats(save, 1).hub).toBe(1)
    expect(regionStats(save, 1).orders).toBeGreaterThan(0)
  })

  it('moves a completed door to mastered when its quest and secret are collected', () => {
    let save = finishNorthPole()
    for (const id of ['quest', 'collectible']) {
      save = approach(save, id)
      save = gameReducer(save, { type: 'interact', id })
    }
    expect(doorState(save, 1)).toBe('mastered')
  })
})

describe('connected logistics', () => {
  it('limits initial deliveries to manufactured supply with an empty warehouse', () => {
    const seed = { ...newSave('demo', 'mid'), stock: 0 }
    const overview = stats(seed)
    expect(overview.fleet).toBeGreaterThan(overview.production)
    const next = advance(seed, 1)
    expect(next.delivered - seed.delivered).toBe(next.rate)
    expect(next.rate).toBeLessThanOrEqual(overview.production)
    expect(next.stock).toBeGreaterThanOrEqual(0)
  })

  it('keeps a loading reserve for manual orders while a busy network runs', () => {
    const busy = advance({ ...newSave('demo', 'mid'), stock: 0, cargo: 0 }, 12)
    expect(busy.rate).toBeGreaterThan(0)
    const refilled = gameReducer(approach(busy, 'workshop'), { type: 'refill' })
    expect(refilled.cargo).toBeGreaterThan(0)
    expect(refilled.stock).toBeLessThan(busy.stock)
  })

  it('limits shared fleet and regional demand and spends the projected upgrade cost', () => {
    let seed = newSave('demo', 'mid')
    seed = { ...seed, progress: { ...seed.progress, 1: { ...seed.progress[1], orders: 1 } } }
    const save = advance(seed, 1)
    expect(save.progress[1].rate).toBeLessThanOrEqual(1)
    expect(save.rate).toBeLessThanOrEqual(stats(seed).fleet)
    const chosen = upgradeOptions(save).find(({ key }) => key === 'production')!
    const upgraded = gameReducer(save, { type: 'buy', key: chosen.key })
    expect(upgraded.candy).toBe(save.candy - chosen.cost)
    expect(stats(upgraded).production).toBe(chosen.next)
    expect(transport(upgraded).rate).toBe(35)
  })

  it('temporarily limits routes and clears the event through an actual repair', () => {
    const seed = newSave('demo', 'mid')
    const disrupted = gameReducer(seed, { type: 'triggerDisruption' })
    expect(disrupted.disruption?.kind).toBe('storm')
    expect(stats(disrupted).fleet).toBeLessThan(stats(seed).fleet)
    const repaired = gameReducer(disrupted, { type: 'resolve' })
    expect(repaired.disruption).toBeNull()
    expect(repaired.candy).toBe(seed.candy - (disrupted.disruption?.cost ?? 0))
    expect(stats(repaired).fleet).toBe(stats(seed).fleet)
  })

  it('requires the real network and counts actual dispatches toward Christmas Day', () => {
    const early = gameReducer(newSave('demo'), { type: 'travel', day: 25 })
    expect(gameReducer(early, { type: 'launch' }).finale.launched).toBe(false)
    const ready = newSave('demo', 'finale')
    expect(finaleStatus(ready).ready).toBe(true)
    const launched = gameReducer(ready, { type: 'launch' })
    expect(launched.finale.delivered).toBe(0)
    const finished = advance(launched, 240, true)
    expect(finished.finale.complete).toBe(true)
    expect(finished.finale.delivered).toBe(finaleStatus(ready).target)
    expect(finished.delivered - ready.delivered).toBeGreaterThanOrEqual(finished.finale.delivered)
  })
})

describe('save recovery', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('round-trips valid saves and rejects invalid numeric and delivery state', () => {
    const original = newSave('demo', 'mid')
    expect(importSave(exportSave(original))).toMatchObject({ day: original.day, mode: original.mode, progress: original.progress })
    expect(() => importSave(JSON.stringify({ ...original, cargo: -1 }))).toThrow()
    const invalid = { ...original, progress: { ...original.progress, 1: { ...original.progress[1], delivered: { 'delivery-1': 9_999 } } } }
    expect(() => importSave(JSON.stringify(invalid))).toThrow()
  })

  it('recovers an earlier valid save if the primary is damaged', () => {
    const storage = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) })
    const save = newSave('demo')
    expect(storeSave(save)).toBe(true)
    expect(storeSave({ ...save, candy: 50 })).toBe(true)
    storage.set('santas-25-days:v1:demo', '{bad data')
    expect(loadSave('demo')).toMatchObject({ recovered: true, save: { candy: save.candy } })
    expect(loadSave('authentic').save).toBeNull()
  })

  it('caps unattended operation and reports actual offline deliveries', () => {
    const storage = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) })
    const save = newSave('demo', 'mid')
    expect(storeSave(save)).toBe(true)
    const result = loadSave('demo', Date.now() + 36_000_000)
    expect(result.offline).toBe(28_800)
    expect(result.offlineDelivered).toBeGreaterThan(0)
    expect(result.save?.delivered).toBe(save.delivered + result.offlineDelivered)
    expect(result.save?.playtime).toBe(save.playtime)
  })
})

describe('First delivery to first hub', () => {
  it('settles one reward when the player and the clock share an order', () => {
    const start = approach(newSave('demo'), 'delivery-1')
    const queued = gameReducer(start, { type: 'deliver', id: 'delivery-1' })
    let assisted = gameReducer(queued, { type: 'assist' })
    expect(queued.pending?.remaining).toBe(10)
    expect(queued.progress[1].delivered).toEqual({})
    expect(assisted.pending?.remaining).toBe(9)
    assisted = advance(assisted, 8)
    assisted = gameReducer(assisted, { type: 'assist' })
    expect(assisted.pending).toBeNull()
    expect(assisted.cargo).toBe(0)
    expect(assisted.candy).toBe(advance(queued, 10).candy)
    expect(gameReducer(assisted, { type: 'assist' })).toBe(assisted)
    const left = approach(queued, 'workshop')
    expect(gameReducer(left, { type: 'assist' }).delivered).toBe(0)
  })

  it('lets the player activate a real first route from the handover demo', () => {
    const before = newSave('demo', 'handover')
    expect(before.day).toBe(1)
    expect(regionStats(before, 1).complete).toBe(true)
    expect(advance(before, 5).delivered).toBe(25)
    const hub = gameReducer(before, { type:'buildHub', day:1 })
    expect(hub.candy).toBe(0)
    const after = advance(gameReducer(hub, { type:'travel', day:2 }), 5)
    expect(after.delivered).toBe(30)
    expect(regionStats(after, 1).orders).toBe(regionStats(hub, 1).orders - 5)
  })
})
