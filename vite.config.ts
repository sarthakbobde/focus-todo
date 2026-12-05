import react from '@vitejs/plugin-react'
import { execSync } from 'node:child_process'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// Which build is this? Shown in Settings so a stale cached copy of the app is easy to spot.
const commit = (() => { try { return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() } catch { return 'dev' } })()

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(`${commit} · ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`) },
  plugins: [
    react(),
    VitePWA({
      strategies: 'injectManifest', // our own service worker (src/sw.ts) so it can handle push events
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'autoUpdate',
      manifest: {
        name: 'Focus Todo',
        short_name: 'FocusTodo',
        description: 'Pomodoro timer and task manager',
        theme_color: '#e5484d',
        background_color: '#ffffff',
        display: 'standalone',
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
    }),
  ],
})
