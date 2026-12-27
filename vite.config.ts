import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: '/4pfamily/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        cleanupOutdatedCaches: true,
        skipWaiting: true,
        clientsClaim: true
      },
      includeAssets: [
        '4Pfamily_logo.png',
        'apple-touch-icon.png',
        '4Pfamily_logo_180.png',
        '4Pfamily_logo_192.png',
        '4Pfamily_logo_512.png'
      ],
      manifest: {
        name: '4Pfamily',
        short_name: '4Pfamily',
        description: 'Abendliche Hunderunden fair dokumentieren',
        theme_color: '#123A9C',
        background_color: '#FFFFFF',
        display: 'standalone',
        icons: [
          { src: '4Pfamily_logo_192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '4Pfamily_logo_512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '4Pfamily_logo_512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      }
    })
  ]
})
