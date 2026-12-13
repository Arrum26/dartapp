import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  // Relative Pfade, damit die App auf GitHub Pages in einem Unterordner läuft.
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Oche – Dart-Trainingsbuch',
        short_name: 'Oche',
        description: 'Eigene App für Dart-Training, Spiele und Termine',
        lang: 'de',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#0e1013',
        theme_color: '#0e1013',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
