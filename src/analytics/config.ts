import { publicBackendConfig } from './settings'

// A static build without an API URL, and every standalone build, runs offline.
export const backendConfig = publicBackendConfig(import.meta.env.VITE_API_BASE_URL, import.meta.env.VITE_OFFLINE_BUILD === 'true')
