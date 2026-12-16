import { finaleTarget, interruptions, maxLevel, offlineLimit, transports, upgradeDefinitions } from '../simulation/config'
import { capacities, londonYear, regionByDay, regionalStorage } from '../simulation/model'
import { advance } from '../simulation/network'
import type { GameSave, Mode } from './gameState'

const saveKey = (mode: Mode) => `santas-25-days:v1:${mode}`
const settingsKey = 'santas-25-days:settings'

export interface Settings {
  music: number
  sfx: number
  reducedMotion: boolean
  highContrast: boolean
}

export const defaultSettings: Settings = { music: 0.35, sfx: 0.65, reducedMotion: false, highContrast: false }

function read(key: string) {
  try {
    return globalThis.localStorage?.getItem(key) ?? null
  } catch {
    return null
  }
}

function write(key: string, value: string) {
  try {
    if (!globalThis.localStorage) return false
    globalThis.localStorage.setItem(key, value)
    return true
  } catch {
    return false
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const integer = (value: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max

const fraction = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1

function uniqueList(value: unknown, valid: (id: string) => boolean): value is string[] {
  return Array.isArray(value) && value.every((id) => typeof id === 'string' && valid(id)) &&
    new Set(value).size === value.length
}

function validPoint(value: unknown, day: number) {
  const map = regionByDay(day)?.map
  return !!map && isRecord(value) && integer(value.x, 0, 99) && integer(value.y, 0, 99) && Boolean(map[value.y]?.[value.x])
}

function validProgress(value: unknown, day: number) {
  const region = regionByDay(day)
  if (!region || !isRecord(value) || typeof value.visited !== 'boolean' ||
    !integer(value.hub, 0, maxLevel) || !integer(value.stock, 0, regionalStorage(day, value.hub)) ||
    !integer(value.orders) || !integer(value.rate) || !isRecord(value.delivered)) return false
  const deliveries = region.entities.filter(({ kind }) => kind === 'delivery')
  return uniqueList(value.discovered, (id) => deliveries.some((entity) => entity.id === id)) &&
    uniqueList(value.quests, (id) => region.entities.some((entity) => entity.kind === 'quest' && entity.id === id)) &&
    uniqueList(value.collectibles, (id) => region.entities.some((entity) => entity.kind === 'collectible' && entity.id === id)) &&
    Object.entries(value.delivered).every(([id, quantity]) => {
      const delivery = deliveries.find((entity) => entity.id === id)
      return !!delivery && integer(quantity, 0, delivery.demand ?? 0)
    })
}

function validDisruption(value: unknown) {
  if (value === null) return true
  if (!isRecord(value) || !integer(value.day, 1, 25)) return false
  const disruption = interruptions.find(({ kind }) => kind === value.kind)
  return !!disruption && value.title === disruption.title && value.description === disruption.description &&
    value.cost === disruption.cost && value.threshold === disruption.threshold &&
    integer(value.remaining, 1, disruption.threshold)
}

function validSave(value: unknown): value is GameSave {
  if (!isRecord(value) || value.version !== 1 ||
    (value.mode !== 'authentic' && value.mode !== 'demo') ||
    !integer(value.seasonYear, 1970, 9999) ||
    !(value.simulatedDay === null || (value.mode === 'demo' && integer(value.simulatedDay, 0, 25))) ||
    !integer(value.day, 1, 25) || !validPoint(value.position, value.day) ||
    !isRecord(value.progress) || !isRecord(value.upgrades) || !isRecord(value.finale) ||
    !fraction(value.remainder) || !validDisruption(value.disruption) ||
    typeof value.notice !== 'string' || value.notice.length > 1_000 ||
    !['candy', 'cargo', 'stock', 'delivered', 'rate', 'bestRate', 'playtime', 'lastActive', 'ticks'].every((key) => integer(value[key]))) return false

  if (!Object.entries(value.progress).every(([day, progress]) =>
    String(Number(day)) === day && integer(Number(day), 1, 25) && validProgress(progress, Number(day)))) return false
  const upgrades = value.upgrades
  if (!upgradeDefinitions.every(({ key }) => integer(upgrades[key], 0, maxLevel))) return false
  if (!uniqueList(value.owned, (id) => transports.some((transport) => transport.id === id)) ||
    !value.owned.includes('sack') || typeof value.equipped !== 'string' || !value.owned.includes(value.equipped)) return false

  const finale = value.finale
  if (typeof finale.launched !== 'boolean' || typeof finale.complete !== 'boolean' ||
    !integer(finale.delivered, 0, finaleTarget) || (!finale.launched && finale.delivered > 0) ||
    finale.complete !== (finale.delivered === finaleTarget)) return false

  const pending = value.pending
  const region = regionByDay(value.day)
  if (pending !== null && (
    !isRecord(pending) || pending.day !== value.day || !integer(pending.remaining, 1) ||
    !region.entities.some((entity) => entity.id === pending.id && entity.kind === 'delivery')
  )) return false
  const save = value as unknown as GameSave
  const capacity = capacities(save)
  return save.cargo <= capacity.capacity && save.stock <= capacity.storage
}

export function importSave(data: string): GameSave {
  let parsed: unknown
  try {
    parsed = JSON.parse(data)
  } catch {
    throw new Error('This file is not a readable game save.')
  }
  if (isRecord(parsed) && parsed.version === 1 && parsed.seasonYear === undefined && integer(parsed.lastActive)) {
    parsed.seasonYear = londonYear(new Date(parsed.lastActive))
  }
  if (!validSave(parsed)) throw new Error('This file does not contain a valid version 1 save.')
  return parsed
}

export const exportSave = (save: GameSave) => JSON.stringify({ ...save, lastActive: Date.now() }, null, 2)

function parse(data: string | null, mode: Mode) {
  if (!data) return null
  try {
    const save = importSave(data)
    return save.mode === mode ? save : null
  } catch {
    return null
  }
}

export function loadSave(mode: Mode, now = Date.now()) {
  const key = saveKey(mode)
  const primary = read(key)
  const recent = parse(primary, mode)
  const backup = recent ? null : parse(read(`${key}:backup`), mode)
  const save = recent ?? backup
  const recovered = !recent && (primary !== null || backup !== null)
  if (!save) return { save: null, recovered, offline: 0, offlineDelivered: 0 }
  const offline = Math.min(offlineLimit, Math.max(0, Math.floor((now - save.lastActive) / 1_000)))
  if (offline < 3) return { save, recovered, offline: 0, offlineDelivered: 0 }
  const next = advance(save, offline, true)
  return {
    save: { ...next, lastActive: now }, recovered, offline, offlineDelivered: next.delivered - save.delivered,
  }
}

export function storeSave(save: GameSave) {
  const key = saveKey(save.mode)
  const previous = read(key)
  if (previous && parse(previous, save.mode)) write(`${key}:backup`, previous)
  return write(key, JSON.stringify({ ...save, lastActive: Date.now() }))
}

export function loadSettings(): Settings {
  const source = read(settingsKey)
  if (source) {
    try {
      const value: unknown = JSON.parse(source)
      if (isRecord(value)) return {
        music: fraction(value.music) ? value.music : defaultSettings.music,
        sfx: fraction(value.sfx) ? value.sfx : defaultSettings.sfx,
        reducedMotion: value.reducedMotion === true,
        highContrast: value.highContrast === true,
      }
    } catch {
      return { ...defaultSettings }
    }
  }
  const reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false
  return { ...defaultSettings, reducedMotion }
}

export const storeSettings = (settings: Settings) => write(settingsKey, JSON.stringify(settings))

// A tab owns the generation it opened. Check even on pagehide, before a
// delayed storage event has had a chance to invalidate a background tab.
export const resetKey = 'santas-25-days:reset'
export const generation = () => read(resetKey)
const tutorialKey = 'santas-25-days:tutorial:v1'
export const needsTutorial = () => !read(tutorialKey) && !(['authentic','demo'] as const).some(mode => {
  const key = saveKey(mode)
  return parse(read(key), mode) || parse(read(key + ':backup'), mode)
})

export function finishTutorial(epoch: string | null, completed: boolean) {
  return generation() === epoch && (read(tutorialKey) === 'complete' ||
    write(tutorialKey, completed ? 'complete' : 'skipped'))
}

export function resetGameplay() {
  try {
    const keys = [tutorialKey, 'santa-active-mode', saveKey('authentic'), saveKey('demo')]
    for (const key of keys) {
      localStorage.removeItem(key)
      if (key.startsWith('santas-25-days:v1:')) localStorage.removeItem(key + ':backup')
    }
    return write(resetKey, crypto.getRandomValues(new Uint32Array(4)).join('-'))
  } catch {
    return false
  }
}
