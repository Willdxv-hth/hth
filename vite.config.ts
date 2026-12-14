import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { publicBackendConfig, supportAddress } from './src/analytics/settings'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', 'VITE_')
  if ((env.VITE_SUPABASE_URL || env.VITE_SUPABASE_ANON_KEY) && !publicBackendConfig(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY)) {
    throw new Error('Set both VITE_SUPABASE_URL (HTTPS project origin) and VITE_SUPABASE_ANON_KEY (public publishable/anon key). Secret or service-role keys must never enter a browser build.')
  }
  if (env.VITE_SUPPORT_EMAIL && !supportAddress(env.VITE_SUPPORT_EMAIL)) {
    throw new Error('VITE_SUPPORT_EMAIL must be a real email address, not a placeholder.')
  }
  return {
    base: './',
    plugins: [react()],
    build: {
      chunkSizeWarningLimit: 1600,
      rollupOptions: { output: { manualChunks: { phaser: ['phaser'] } } },
    },
  }
})
