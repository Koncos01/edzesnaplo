import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import pkg from './package.json' with { type: 'json' }

export default defineConfig({
  // A GitHub Pages a repó nevével azonos almappából szolgálja ki az appot.
  base: '/edzesnaplo/',
  plugins: [react()],
  define: {
    // A verziószám egyetlen helyen él: a package.json-ban.
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
