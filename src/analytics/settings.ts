export interface BackendConfig { url: string }

export function publicBackendConfig(value: string | undefined, offline = false): BackendConfig | null {
  if (offline || !value?.trim()) return null
  try {
    const url = new URL(value.trim())
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) return null
    if (url.username || url.password || url.search || url.hash) return null
    return { url: url.href.replace(/\/+$/, '') }
  } catch {
    return null
  }
}
