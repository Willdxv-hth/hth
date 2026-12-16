import { useEffect, useRef, useState } from 'react'
import type { GameSave } from '../simulation/model'
import { api } from './client'
import { gameEvents } from './gameEvents'
import { deviceCategory } from './presence'
import { ActivityReporter } from './reporter'
import type { GameActivity } from './types'

const preferenceKey = 'santas-25-days:share-activity'

export function useLiveStats(snapshot: GameActivity, save: GameSave, worldEpoch: number, practice = false) {
  const latest = useRef(snapshot)
  latest.current = snapshot
  const reporter = useRef<ActivityReporter | null>(null)
  const previous = useRef({ save, worldEpoch })
  const [sharing, setSharing] = useState(() => {
    try { return localStorage.getItem(preferenceKey) !== 'false' } catch { return true }
  })

  useEffect(() => {
    if (!api || !sharing || practice) return
    const activity = new ActivityReporter(api, () => ({
      ...latest.current,
      device: deviceCategory(window.innerWidth, navigator.maxTouchPoints > 0),
    }), () => !document.hidden)
    reporter.current = activity
    const input = (event: Event) => activity.input(event.isTrusted)
    const disconnect = () => activity.disconnect()
    const visibility = () => { if (document.hidden) disconnect() }
    // Neither handler reads event text, URLs, stack traces, nor exception details.
    const error = () => activity.record({ kind: 'error', day: latest.current.day, quantity: 1 })
    const inputs = ['pointerdown', 'pointermove', 'keydown', 'wheel']
    for (const name of inputs) window.addEventListener(name, input, { passive: true })
    window.addEventListener('error', error)
    window.addEventListener('unhandledrejection', error)
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('pagehide', disconnect)
    // Idle expiry and heartbeat pacing share the same active-input check.
    const timer = window.setInterval(() => { void activity.poll() }, 1000)
    return () => {
      reporter.current = null
      window.clearInterval(timer)
      for (const name of inputs) window.removeEventListener(name, input)
      window.removeEventListener('error', error)
      window.removeEventListener('unhandledrejection', error)
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pagehide', disconnect)
      disconnect()
    }
  }, [sharing, practice])

  useEffect(() => {
    const before = previous.current
    previous.current = { save, worldEpoch }
    if (before.worldEpoch !== worldEpoch || !reporter.current?.active()) return
    for (const event of gameEvents(before.save, save)) reporter.current.record(event)
  }, [save, worldEpoch])

  function changeSharing(value: boolean) {
    if (!value) reporter.current?.disconnect()
    setSharing(value)
    try { localStorage.setItem(preferenceKey, String(value)) } catch { /* Preference still applies in memory. */ }
  }
  return { configured: api !== null, sharing, changeSharing }
}
