import { afterEach, describe, expect, it, vi } from 'vitest'
import { publicBackendConfig } from '../analytics/settings'
import { deviceCategory, HEARTBEAT_MS, IDLE_MS, isInteracting } from '../analytics/presence'
import { ActivityReporter } from '../analytics/reporter'
import { ApiError } from '../analytics/client'
import { gameEvents } from '../analytics/gameEvents'
import { newSave, gameReducer } from '../state/gameState'
import { regions } from '../data/regions'
import type { Heartbeat, IdentifiedEvent, SessionKey } from '../analytics/types'

const key: SessionKey = { session_id: 'tab', write_token: 'secret' }
const snapshot: Heartbeat = {
  day: 1, mode: 'demo', device: 'mobile', activity: 'playing', language: 'en',
  completed_regions: 0, delivered: 0, hubs: 0, rate: 0,
}

function setupReporter() {
  const transport = {
    create: vi.fn(async (_data: Heartbeat) => key),
    heartbeat: vi.fn(async (_key: SessionKey, _data: Heartbeat) => {}),
    disconnect: vi.fn(async (_key: SessionKey) => {}),
    event: vi.fn(async (_key: SessionKey, _data: IdentifiedEvent) => {}),
  }
  const clock = { now: 1000, visible: true }
  const reporter = new ActivityReporter(transport, () => snapshot, () => clock.visible, () => clock.now)
  return { transport, clock, reporter }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.resetModules()
})

describe('live statistics boundaries', () => {
  it('excludes a passive visit, hidden tab, idle session and clock reversal', () => {
    expect(isInteracting(true, null, 1000)).toBe(false)
    expect(isInteracting(false, 1000, 1001)).toBe(false)
    expect(isInteracting(true, 1000, 1000 + IDLE_MS)).toBe(false)
    expect(isInteracting(true, 1000, 999)).toBe(false)
    expect(isInteracting(true, 1000, 1000 + IDLE_MS - 1)).toBe(true)
  })

  it('accepts HTTPS and loopback development URLs and strips trailing slashes', () => {
    for (const value of [undefined, '', 'not a URL', 'http://public.test', 'https://a:b@api.test', 'https://api.test/?token=123', 'https://api.test/#pw']) {
      expect(publicBackendConfig(value)).toBeNull()
    }
    expect(publicBackendConfig('http://127.0.0.1:8765/')?.url).toBe('http://127.0.0.1:8765')
    expect(publicBackendConfig('https://api.test/path/')?.url).toBe('https://api.test/path')
  })

  it('blocks standalone network requests even with an API URL configured', async () => {
    vi.stubEnv('VITE_API_BASE_URL', 'https://api.test')
    vi.stubEnv('VITE_OFFLINE_BUILD', 'true')
    vi.stubGlobal('fetch', vi.fn())
    vi.resetModules()
    const { api, request } = await import('../analytics/client')
    expect(api).toBeNull()
    await expect(request('/v1/admin/snapshot')).rejects.toThrow(/not configured/)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('sends bearer credentials in headers only and omits cookies and referrers', async () => {
    vi.stubEnv('VITE_API_BASE_URL', 'https://api.test')
    vi.stubEnv('VITE_OFFLINE_BUILD', 'false')
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 204 })))
    vi.resetModules()
    const { api } = await import('../analytics/client')
    await api!.heartbeat(key, snapshot)
    const [url, options] = vi.mocked(fetch).mock.calls[0]
    expect(url).toBe('https://api.test/v1/sessions/tab/heartbeat')
    expect(options?.credentials).toBe('omit')
    expect(options?.referrerPolicy).toBe('no-referrer')
    expect(options?.redirect).toBe('error')
    expect(new Headers(options?.headers).get('Authorization')).toBe('Bearer secret')
    expect(JSON.parse(String(options?.body))).toEqual(snapshot)
  })

  it('uses coarse device categories for touch phones/tablets, including the boundary', () => {
    expect(deviceCategory(320, true)).toBe('mobile')
    expect(deviceCategory(767, true)).toBe('mobile')
    expect(deviceCategory(768, true)).toBe('tablet')
    expect(deviceCategory(390, false)).toBe('desktop')
  })

  it('allows gameplay through a network outage and resumes after a successful retry', async () => {
    const { reporter, transport, clock } = setupReporter()
    transport.create.mockRejectedValueOnce(new TypeError('Network offline'))
    reporter.input(true)
    await Promise.resolve()
    const initial = newSave('demo')
    const moved = gameReducer(initial, { type: 'travel', day: 2 })
    expect(moved.day).toBe(2)
    clock.now += HEARTBEAT_MS
    await reporter.poll()
    expect(transport.create).toHaveBeenCalledTimes(2)
    clock.now += HEARTBEAT_MS
    await reporter.poll()
    expect(transport.heartbeat).toHaveBeenCalledWith(key, snapshot)
  })

  it('sends only on trusted input and expires presence at the idle boundary', async () => {
    const { reporter, transport, clock } = setupReporter()
    reporter.input(false)
    reporter.record({ kind: 'error', day: 1, quantity: 1 })
    await reporter.poll()
    expect(transport.create).not.toHaveBeenCalled()
    reporter.input(true)
    await Promise.resolve()
    clock.now += HEARTBEAT_MS - 1
    await reporter.poll()
    expect(transport.heartbeat).not.toHaveBeenCalled()
    clock.now++
    await reporter.poll()
    expect(transport.heartbeat).toHaveBeenCalledTimes(1)
    clock.now += IDLE_MS - HEARTBEAT_MS
    await reporter.poll()
    expect(transport.disconnect).toHaveBeenCalledWith(key)
    clock.visible = false
    reporter.input(true)
    expect(transport.create).toHaveBeenCalledTimes(1)
    expect(transport.event).not.toHaveBeenCalled()
  })

  it('retires a late session creation after the user opts out or hides the tab', async () => {
    const { reporter, transport } = setupReporter()
    let finish!: (key: SessionKey) => void
    transport.create.mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
    reporter.input(true)
    reporter.disconnect()
    reporter.record({ kind: 'delivery', day: 1, quantity: 10 })
    finish(key)
    await Promise.resolve()
    expect(transport.disconnect).toHaveBeenCalledWith(key)
    expect(transport.event).not.toHaveBeenCalled()
  })

  it('retries a lost event response with a stable ID and suppresses raw error bursts', async () => {
    const { reporter, transport, clock } = setupReporter()
    reporter.input(true)
    await Promise.resolve()
    transport.event.mockRejectedValueOnce(new TypeError('Response lost'))
    reporter.record({ kind: 'error', day: 2, quantity: 1 })
    reporter.record({ kind: 'error', day: 2, quantity: 1 })
    await Promise.resolve()
    expect(transport.event).toHaveBeenCalledTimes(1)
    clock.now += HEARTBEAT_MS
    await reporter.poll()
    expect(transport.event).toHaveBeenCalledTimes(2)
    const [first, second] = transport.event.mock.calls
    expect(second).toEqual(first)
    expect(second[1]).toEqual({ kind: 'error', day: 2, quantity: 1, event_id: expect.any(String) })
  })

  it('replaces expired sessions on the next active reporting interval', async () => {
    const { reporter, transport, clock } = setupReporter()
    reporter.input(true)
    await Promise.resolve()
    transport.heartbeat.mockRejectedValueOnce(new ApiError(410))
    clock.now += HEARTBEAT_MS
    await reporter.poll()
    clock.now += HEARTBEAT_MS
    await reporter.poll()
    expect(transport.create).toHaveBeenCalledTimes(2)
  })

  it('reports actual completed stop orders and a region crossing completion once', () => {
    let save = newSave('demo')
    const stops = regions[0].entities.filter(e => e.kind === 'delivery')
    const workshop = regions[0].entities.find(e => e.kind === 'workshop')!
    for (const [index, stop] of stops.entries()) {
      save = gameReducer(save, { type: 'move', x: workshop.x, y: workshop.y })
      save = gameReducer(save, { type: 'refill' })
      save = gameReducer(save, { type: 'move', x: stop.x, y: stop.y })
      const started = gameReducer(save, { type: 'deliver', id: stop.id })
      expect(gameEvents(save, started)).toEqual([])
      const partial = gameReducer(started, { type: 'tick', seconds: 1 })
      expect(gameEvents(started, partial)).toEqual([])
      save = gameReducer(partial, { type: 'tick', seconds: 30 })
      const expected = [{ kind: 'delivery', day: 1, quantity: stop.demand }]
      if (index === stops.length - 1) expected.push({ kind: 'map_complete', day: 1, quantity: 1 })
      expect(gameEvents(partial, save)).toEqual(expected)
      expect(gameEvents(save, save)).toEqual([])
    }
  })
})
