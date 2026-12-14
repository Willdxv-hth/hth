import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { backendConfig } from './config'

let client: SupabaseClient | null = null
const memory = new Map<string, string>()
const storage = {
  getItem(key: string) {
    try { return window.sessionStorage.getItem(key) } catch { return memory.get(key) ?? null }
  },
  setItem(key: string, value: string) {
    try { window.sessionStorage.setItem(key, value) } catch { memory.set(key, value) }
  },
  removeItem(key: string) {
    try { window.sessionStorage.removeItem(key) } catch { memory.delete(key) }
  },
}

export function getDashboardClient(): SupabaseClient | null {
  if (!backendConfig) return null
  client ??= createClient(backendConfig.url, backendConfig.key, {
    auth: {
      storageKey: 'santa-owner-session',
      storage,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  })
  return client
}
