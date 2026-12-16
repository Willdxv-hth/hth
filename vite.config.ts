import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { publicBackendConfig } from './src/analytics/settings'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', 'VITE_')
  if (env.VITE_API_BASE_URL && !publicBackendConfig(env.VITE_API_BASE_URL)) {
    throw new Error('VITE_API_BASE_URL must be a public HTTPS API URL or a loopback HTTP URL for local development.')
  }
  return {
    base: './',
    plugins: [react()],
    server: {
      fs: {
        // Keep Vite's default private-file exclusions and protect the local service.
        deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/backend/**', '**/.venv/**', '*.sqlite3*'],
      },
    },
    build: {
      chunkSizeWarningLimit: 1600,
      rollupOptions: {
        input: ['index.html', 'play/index.html', 'support/index.html', 'dashboard/index.html'],
        output: {
          manualChunks(id) {
            if (id.includes('commonjsHelpers')) return 'helpers'
            if (id.includes('/node_modules/phaser/')) return 'phaser'
          },
        },
      },
    },
  }
})
