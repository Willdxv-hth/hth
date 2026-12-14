import { useEffect, useRef, useState } from 'react'
import { backendConfig } from './config'
import { deviceCategory, HEARTBEAT_MS, isInteracting } from './presence'
import type { GameActivity } from './types'

const preferenceKey = 'santas-25-days:share-activity'
type SessionKey = { id: string; token: string }
let pageIdentity: SessionKey | null = null

function sessionIdentity(): SessionKey {
  // Per-document memory avoids sharing a copied sessionStorage identity when a
  // player duplicates a tab. Strict Mode and hash navigation reuse this page ID.
  pageIdentity ??= { id: crypto.randomUUID(), token: crypto.randomUUID() }
  return pageIdentity
}

async function rpc(name: string, body: Record<string, unknown>, keepalive = false) {
  if (!backendConfig) return
  const response = await fetch(`${backendConfig.url}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: backendConfig.key, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    keepalive,
    signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) throw new Error('Live activity could not be sent')
}

export function useLiveStats(snapshot: GameActivity) {
  const latest = useRef(snapshot)
  latest.current = snapshot
  const [sharing, setSharing] = useState(() => {
    try { return localStorage.getItem(preferenceKey) !== 'false' } catch { return true }
  })

  useEffect(() => {
    if (!backendConfig || !sharing) return
    const identity = sessionIdentity()
    let lastInput: number | null = null
    let lastSent = 0
    let reporting = false
    let inFlight = false
    let stopped = false
    let scheduled: number | undefined
    const identityArgs = { p_session_id: identity.id, p_write_token: identity.token }
    const disconnect = () => {
      if (!reporting) return
      reporting = false
      void rpc('live_disconnect', identityArgs, true).catch(() => {})
    }
    const poll = async () => {
      if (stopped) return
      if (!isInteracting(!document.hidden, lastInput, Date.now())) {
        disconnect()
        return
      }
      if (inFlight || Date.now() - lastSent < HEARTBEAT_MS) return
      inFlight = true
      lastSent = Date.now()
      const data = latest.current
      try {
        await rpc('live_heartbeat', {
          ...identityArgs,
          p_device: deviceCategory(window.innerWidth, navigator.maxTouchPoints > 0),
          p_day: data.day,
          p_mode: data.mode,
          p_delivered: data.delivered,
          p_rate: data.rate,
          p_completed_regions: data.completed_regions,
          p_hubs: data.hubs,
          p_activity: data.activity,
          p_language: data.language,
        })
        reporting = true
        if (stopped || !isInteracting(!document.hidden, lastInput, Date.now())) disconnect()
      } catch {
        // Telemetry must never interrupt gameplay. The server expires stale sessions.
      } finally {
        inFlight = false
      }
    }
    const onInput = (event: Event) => {
      if (!event.isTrusted || document.hidden) return
      lastInput = Date.now()
      if (scheduled === undefined) {
        scheduled = window.setTimeout(() => { scheduled = undefined; void poll() }, 100)
      }
    }
    const onVisibility = () => { if (document.hidden) disconnect(); else void poll() }
    const events = ['pointerdown', 'pointermove', 'keydown', 'wheel']
    for (const event of events) window.addEventListener(event, onInput, { passive: true })
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', disconnect)
    const timer = window.setInterval(() => { void poll() }, HEARTBEAT_MS)
    return () => {
      stopped = true
      window.clearInterval(timer)
      window.clearTimeout(scheduled)
      for (const event of events) window.removeEventListener(event, onInput)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', disconnect)
      disconnect()
    }
  }, [sharing])

  function changeSharing(value: boolean) {
    setSharing(value)
    try { localStorage.setItem(preferenceKey, String(value)) } catch { /* The current preference still applies. */ }
  }
  return { configured: backendConfig !== null, sharing, changeSharing }
}
