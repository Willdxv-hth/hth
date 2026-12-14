import { publicBackendConfig, supportAddress } from './settings'
export { publicBackendConfig, supportAddress } from './settings'

export const backendConfig = publicBackendConfig(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY)
export const supportEmail = supportAddress(import.meta.env.VITE_SUPPORT_EMAIL)
export const supportHref = supportEmail ? `mailto:${supportEmail}?subject=${encodeURIComponent('Santa’s 25 Days — support')}` : null
