/// <reference types="vitest/config" />
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type ProxyOptions } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const DEFAULT_API_PROXY_TARGET = 'http://localhost:3000'

export default defineConfig(({ mode }) => {
  // The empty prefix loads every variable, including non-VITE_ ones. They are only used here, in
  // Node, and never reach the browser bundle.
  const env = loadEnv(mode, process.cwd(), '')
  const apiProxy: Record<string, ProxyOptions> = {
    // Same-origin `/api` in development, like the reverse proxy in production. The Host header is
    // kept (no changeOrigin) so cookies and origin checks behave as they will behind Caddy.
    '/api': { target: env.API_PROXY_TARGET || DEFAULT_API_PROXY_TARGET, xfwd: true },
  }

  return {
    plugins: [
      // Must run before the React plugin.
      tanstackRouter({
        target: 'react',
        autoCodeSplitting: true,
        // Tests may sit next to the routes they cover.
        routeFileIgnorePattern: '\\.test\\.tsx?$',
      }),
      react(),
      tailwindcss(),
      VitePWA({
        // A new service worker waits until the user accepts the update ("prompt"), so a form in
        // progress is never reloaded under the user. The prompt UI arrives with the toast (FND-08).
        registerType: 'prompt',
        // Registration happens in src/app/pwa.ts.
        injectRegister: false,
        includeAssets: ['favicon.ico', 'favicon.svg', 'apple-touch-icon-180x180.png'],
        manifest: {
          id: '/',
          name: 'Duta Firza ERP',
          short_name: 'DF ERP',
          description: 'Sistem ERP Duta Firza Group',
          lang: 'id',
          dir: 'ltr',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          theme_color: '#ffffff',
          background_color: '#ffffff',
          icons: [
            { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
            { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
            { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
            {
              src: 'maskable-icon-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          // App shell precache.
          globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2,webmanifest}'],
          cleanupOutdatedCaches: true,
          // SPA: unknown navigations get the app shell, but never API calls.
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api(?:\/|$)/],
        },
        devOptions: { enabled: false },
      }),
    ],
    resolve: {
      alias: { '@': path.resolve(import.meta.dirname, 'src') },
    },
    server: {
      port: 5173,
      strictPort: true,
      proxy: apiProxy,
    },
    preview: {
      port: 4173,
      strictPort: true,
      proxy: apiProxy,
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      include: ['src/**/*.test.{ts,tsx}'],
      restoreMocks: true,
    },
  }
})
