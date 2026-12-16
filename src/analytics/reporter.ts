import { api, ApiError } from './client'
import { HEARTBEAT_MS, isInteracting } from './presence'
import type { GameEvent, Heartbeat, IdentifiedEvent, SessionKey } from './types'

type Transport = Pick<NonNullable<typeof api>, 'create' | 'heartbeat' | 'event' | 'disconnect'>

export class ActivityReporter {
  private lastInput: number | null = null
  private lastAttempt = -Infinity
  private lastError = -Infinity
  private retryEventsAt = 0
  private generation = 0
  private key: SessionKey | null = null
  private updating = false
  private sendingEvents = false
  private queue: IdentifiedEvent[] = []

  constructor(
    private transport: Transport,
    private snapshot: () => Heartbeat,
    private visible: () => boolean,
    private now = Date.now,
  ) {}

  active() {
    return isInteracting(this.visible(), this.lastInput, this.now())
  }

  input(trusted: boolean) {
    if (!trusted || !this.visible()) return
    if (this.lastInput !== null && !this.active()) this.disconnect()
    this.lastInput = this.now()
    void this.poll()
  }

  async poll() {
    if (!this.active()) {
      if (this.lastInput !== null) this.disconnect()
      return
    }
    if (this.updating || this.now() - this.lastAttempt < HEARTBEAT_MS) return
    this.updating = true
    this.lastAttempt = this.now()
    const generation = this.generation
    try {
      if (this.key) {
        await this.transport.heartbeat(this.key, this.snapshot())
      } else {
        const key = await this.transport.create(this.snapshot())
        // The tab may close, opt out, or become hidden during session creation.
        if (this.generation !== generation || !this.active()) {
          await this.transport.disconnect(key)
          return
        }
        this.key = key
      }
      if (generation === this.generation) void this.flushEvents()
    } catch (error) {
      if (generation === this.generation) this.checkSessionError(error)
    } finally {
      if (generation === this.generation) this.updating = false
    }
  }

  record(event: GameEvent) {
    if (!this.active() || this.queue.length >= 32) return
    if (event.kind === 'error') {
      if (this.now() - this.lastError < HEARTBEAT_MS) return
      this.lastError = this.now()
    }
    // Older/insecure browsers can still play even if secure IDs are unavailable.
    if (!globalThis.crypto?.randomUUID) return
    this.queue.push({ ...event, event_id: crypto.randomUUID() })
    void this.flushEvents()
  }

  private async flushEvents() {
    const key = this.key
    if (!key || this.sendingEvents || this.now() < this.retryEventsAt) return
    this.sendingEvents = true
    const generation = this.generation
    try {
      while (generation === this.generation && this.active() && this.queue.length) {
        // Keep the same event ID across retries, including when only the response was lost.
        await this.transport.event(key, this.queue[0])
        if (generation === this.generation) this.queue.shift()
      }
    } catch (error) {
      if (generation === this.generation) {
        this.retryEventsAt = this.now() + HEARTBEAT_MS
        this.checkSessionError(error)
      }
    } finally {
      if (generation === this.generation) this.sendingEvents = false
    }
  }

  private checkSessionError(error: unknown) {
    if (error instanceof ApiError && [403, 410].includes(error.status)) {
      this.resetSession()
    }
  }

  private resetSession() {
    this.generation++
    this.key = null
    this.lastError = -Infinity
    this.retryEventsAt = 0
    this.queue = []
    this.updating = false
    this.sendingEvents = false
  }

  disconnect() {
    const key = this.key
    this.resetSession()
    this.lastInput = null
    this.lastAttempt = -Infinity
    if (key) void this.transport.disconnect(key).catch(() => {})
  }
}
