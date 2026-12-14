export interface BackendConfig { url: string; key: string }

// Only public browser credentials belong in a Vite build. Never accept a secret key.
export function publicBackendConfig(url: string | undefined, key: string | undefined): BackendConfig | null {
  if (!url || !key) return null
  try {
    const parsed = new URL(url.trim())
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== '/') return null
    const publicKey = key.trim()
    let valid = publicKey.startsWith('sb_publishable_') && publicKey.length > 20
    if (!valid && publicKey.split('.').length === 3) {
      const payload = publicKey.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
      valid = JSON.parse(atob(payload)).role === 'anon'
    }
    return valid ? { url: parsed.origin, key: publicKey } : null
  } catch {
    return null
  }
}

export function supportAddress(value: string | undefined): string | null {
  const email = value?.trim()
  if (!email || /[\s\r\n?&#%<>"'\\/:]/.test(email) || !/^[^@]+@[^@]+\.[^@]+$/.test(email)) return null
  if (/@(?:domain\.domain|example\.(?:com|org|net))$/i.test(email)) return null
  return email
}
