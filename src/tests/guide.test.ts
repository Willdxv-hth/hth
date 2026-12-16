import { afterEach, expect, it, vi } from 'vitest'
import { gameReducer, newSave } from '../state/gameState'
import { objective, tutorial } from '../state/guide'
import { finishTutorial, generation, loadSave, needsTutorial, resetGameplay, storeSave } from '../state/saveManager'

afterEach(() => vi.unstubAllGlobals())

it('guides a real unload, refill and task without advancing on cancellation', () => {
  let save = newSave('demo')
  const lesson = { moved: true, greeted: true }
  const stop = tutorial(save, lesson).target!
  save = gameReducer(save, { type: 'deliver', id: stop.id })
  expect(save.pending).toBeNull()
  save = gameReducer(save, { type: 'move', x: stop.x, y: stop.y })
  save = gameReducer(save, { type: 'deliver', id: stop.id })
  expect(tutorial(save, lesson).text).toContain('Stay')
  save = gameReducer(save, { type: 'tick', seconds: 1 })
  save = gameReducer(save, { type: 'move', x: 11, y: 11 })
  expect(tutorial(save, lesson).target).toBe(stop)
  save = gameReducer(save, { type: 'move', x: stop.x, y: stop.y })
  save = gameReducer(save, { type: 'deliver', id: stop.id })
  save = gameReducer(save, { type: 'tick', seconds: 12 })
  const workshop = tutorial(save, lesson).target!
  expect(objective(save).target).toBe(workshop)
  save = gameReducer(save, { type: 'move', x: workshop.x, y: workshop.y })
  save = gameReducer(save, { type: 'refill' })
  const task = tutorial(save, lesson).target!
  expect(task.kind).toBe('quest')
  save = gameReducer(save, { type: 'move', x: task.x, y: task.y })
  save = gameReducer(save, { type: 'interact', id: task.id })
  expect(tutorial(save, lesson).target).toBeUndefined()
})

it('distinguishes optional early tasks, later requirements and finale', () => {
  const start = newSave('demo')
  expect(objective(start).target?.kind).toBe('delivery')
  expect(objective(gameReducer(start, { type: 'travel', day: 3 })).target?.kind).toBe('quest')
  expect(objective(newSave('demo','finale')).text).toContain('Launch')
  expect(objective({ ...start, simulatedDay: 0 }).target).toBeUndefined()
})

it('removes both backups and invalidates old tutorial writers without touching preferences', () => {
  const data = new Map([['santa-active-mode','demo'], ['santas-25-days:share-activity','false'], ['other','ok']])
  vi.stubGlobal('localStorage', { getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key,value), removeItem: (key: string) => data.delete(key) })
  const epoch = generation()
  for (const mode of ['demo','authentic'] as const) {
    storeSave(newSave(mode))
    storeSave(newSave(mode))
  }
  expect(needsTutorial()).toBe(false)
  finishTutorial(epoch,true)
  expect(resetGameplay()).toBe(true)
  expect(finishTutorial(epoch,true)).toBe(false)
  expect(needsTutorial()).toBe(true)
  for (const mode of ['demo','authentic'] as const) {
    data.set('santas-25-days:v1:' + mode, 'invalid')
    expect(loadSave(mode).save).toBeNull()
  }
  expect(data.get('santas-25-days:share-activity')).toBe('false')
  expect(data.get('other')).toBe('ok')
  expect(data.has('santa-active-mode')).toBe(false)
})
