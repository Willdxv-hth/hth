import { useSyncExternalStore } from 'react'

const key = 'santas-25-days:share-activity'
const changed = 'santadventure-consent'
type Choice = boolean | null
let temporary: Choice = null

// The old default-on implementation only wrote this key on an explicit change.
export function readConsent(): Choice {
  if (temporary !== null) return temporary
  try {
    const value = localStorage.getItem(key)
    return value === 'true' ? true : value === 'false' ? false : null
  } catch {
    return null
  }
}

export function chooseAnalytics(value: boolean) {
  try {
    localStorage.setItem(key, String(value))
    temporary = null
  } catch {
    // Storage may be blocked. Keep the decision for this page, including game resets.
    temporary = value
  }
  window.dispatchEvent(new Event(changed))
}

function subscribe(update: () => void) {
  function sync(event: StorageEvent) {
    if (event.key === key || event.key === null) {
      temporary = null
      update()
    }
  }
  window.addEventListener(changed, update)
  window.addEventListener('storage', sync)
  window.addEventListener('pageshow', update)
  return () => {
    window.removeEventListener(changed, update)
    window.removeEventListener('storage', sync)
    window.removeEventListener('pageshow', update)
  }
}

export function useConsent() {
  return useSyncExternalStore(subscribe, readConsent, () => null)
}
