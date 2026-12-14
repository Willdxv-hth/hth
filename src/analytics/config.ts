import { publicBackendConfig, supportAddress } from './settings'
import { siteBackend } from './site-config'
export { publicBackendConfig, supportAddress } from './settings'

const overrideUrl = import.meta.env.VITE_SUPABASE_URL
const overrideKey = import.meta.env.VITE_SUPABASE_ANON_KEY
const hasOverride = Boolean(overrideUrl || overrideKey)
export const backendConfig = import.meta.env.VITE_OFFLINE_BUILD === 'true' ? null : publicBackendConfig(
  hasOverride ? overrideUrl : siteBackend.url,
  hasOverride ? overrideKey : siteBackend.key,
)
export const supportEmail = supportAddress(import.meta.env.VITE_SUPPORT_EMAIL)
export const supportHref = supportEmail ? `mailto:${supportEmail}?subject=${encodeURIComponent('Santa’s 25 Days — support')}` : null
