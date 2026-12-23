import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'
import pkg from './package.json' with { type: 'json' }

// A dátumos tesztek mindenhol magyar időben fussanak, a GitHubon is.
if (process.env.VITEST) process.env.TZ = 'Europe/Budapest'

// A GitHub Pages a repó nevével azonos almappából szolgálja ki az appot.
const base = '/edzesnaplo/'

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src/pwa',
      filename: 'sw.ts',
      registerType: 'prompt',
      injectRegister: false, // a regisztrálást a useAppUpdate.ts végzi
      injectManifest: { globPatterns: ['**/*.{html,js,css,png,svg,webmanifest}'] },
      manifest: {
        id: base,
        start_url: base,
        scope: base,
        name: 'Edzésnapló',
        short_name: 'Edzésnapló',
        lang: 'hu',
        display: 'standalone',
        background_color: '#0f172a',
        theme_color: '#0f172a',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
    }),
  ],
  define: {
    // A verziószám egyetlen helyen él: a package.json-ban.
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
