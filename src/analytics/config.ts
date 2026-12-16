import { publicBackendConfig } from './settings'

// Support can reach the owner’s API on the official site even when gameplay
// analytics are disabled. Keep other deployments and standalone files offline.
const supportHost = typeof window !== 'undefined' &&
  ['https://santadventure.org', 'https://www.santadventure.org'].includes(location.origin) &&
  /^\/support(?:\/index\.html|\/)?$/.test(location.pathname)
export const backendConfig = publicBackendConfig(import.meta.env.VITE_API_BASE_URL || (supportHost ? 'https://api.santadventure.org' : undefined), import.meta.env.VITE_OFFLINE_BUILD === 'true')
