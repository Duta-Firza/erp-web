/// <reference types="vitest/config" />
import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin, type ProxyOptions } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { APP_DESCRIPTION, APP_FULL_NAME, APP_NAME } from './src/app/brand.ts'
import { previewSecurityHeaders } from './src/app/security-headers.ts'

const DEFAULT_API_PROXY_TARGET = 'http://localhost:3000'

/** Fills the product name into index.html (`%APP_FULL_NAME%`, `%APP_DESCRIPTION%`) from brand.ts. */
function brandHtml(): Plugin {
  return {
    name: 'erp:brand-html',
    transformIndexHtml: (html) =>
      html
        .replaceAll('%APP_FULL_NAME%', APP_FULL_NAME)
        .replaceAll('%APP_DESCRIPTION%', APP_DESCRIPTION),
  }
}

/**
 * Preloads Inter's Latin subset from index.html (OPS-07). Without it the font is requested only when
 * the first text renders, and the swap from the fallback font shifts the layout (CLS). Only the
 * Latin subset is preloaded: it covers Indonesian and English; the others load by unicode-range.
 */
function preloadLatinFont(): Plugin {
  return {
    name: 'erp:preload-latin-font',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler: (_html, context) => {
        const font = Object.keys(context.bundle ?? {}).find((file) =>
          /\/inter-latin-wght-normal-[\w-]+\.woff2$/.test(file),
        )
        if (!font) throw new Error('The Inter Latin font is missing from the build')
        return [
          {
            tag: 'link',
            attrs: {
              rel: 'preload',
              href: `/${font}`,
              as: 'font',
              type: 'font/woff2',
              crossorigin: '',
            },
            injectTo: 'head',
          },
        ]
      },
    },
  }
}

/**
 * The release of this build for error reports (OPS-04): `APP_RELEASE` (CI sets it from GITHUB_SHA),
 * else the local git commit, else `dev`.
 */
function appRelease(fromEnv: string | undefined): string {
  if (fromEnv) return `erp-web@${fromEnv.slice(0, 12)}`
  try {
    return `erp-web@${execSync('git rev-parse --short=12 HEAD', {
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString()
      .trim()}`
  } catch {
    return 'erp-web@dev'
  }
}

const { version } = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
) as {
  version: string
}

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
    define: {
      __APP_VERSION__: JSON.stringify(version),
      __APP_RELEASE__: JSON.stringify(appRelease(env.APP_RELEASE)),
    },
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
      brandHtml(),
      preloadLatinFont(),
      VitePWA({
        // Our own worker, src/sw.ts (ADR 0013): the precache and offline shell, plus Web Push.
        strategies: 'injectManifest',
        srcDir: 'src',
        filename: 'sw.ts',
        // A new service worker waits until the user accepts the update ("prompt"), so a form in
        // progress is never reloaded under the user. src/sw.ts handles the SKIP_WAITING message.
        registerType: 'prompt',
        // Registration happens in src/app/pwa-update-prompt.tsx.
        injectRegister: false,
        // public/ is covered by the precache glob below.
        includeManifestIcons: false,
        manifest: {
          id: '/',
          name: APP_FULL_NAME,
          short_name: APP_NAME,
          description: APP_DESCRIPTION,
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
        injectManifest: {
          // App shell precache.
          globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2,webmanifest}'],
          // Inter: precache the Latin subsets only. Others load on demand if a page needs them.
          globIgnores: [
            '**/inter-{cyrillic,cyrillic-ext,greek,greek-ext,vietnamese}-*.woff2',
            // The Sentry SDK loads only with a DSN (OPS-04), and reports cannot leave offline.
            '**/sentry-*.js',
            '**/monitoring-sentry-*.js',
          ],
          // One classic script with no imports, like the worker generateSW built.
          rollupFormat: 'iife',
        },
        devOptions: { enabled: false },
      }),
    ],
    resolve: {
      alias: { '@': path.resolve(import.meta.dirname, 'src') },
    },
    build: {
      // dist/.vite/manifest.json: the bundle budget (scripts/check-bundle-size.mjs) reads the entry's
      // static imports and the lazy chunks from it. It is neither served nor precached.
      manifest: true,
      // Source maps for Sentry (OPS-04): written next to the build for the deploy to upload, never
      // referenced from the files, served (Caddy answers 404 for *.map) or precached.
      sourcemap: 'hidden',
      rolldownOptions: {
        output: {
          // Libraries change less often than app code: separate chunks stay cached (browser and
          // service worker) across app releases.
          codeSplitting: {
            groups: [
              {
                name: 'react',
                test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
                priority: 30,
              },
              { name: 'tanstack', test: /node_modules[\\/]@tanstack[\\/]/, priority: 20 },
              // Loaded only with a DSN (src/lib/monitoring.ts), and left out of the precache.
              { name: 'sentry', test: /node_modules[\\/]@sentry[\\/]/, priority: 20 },
              { name: 'i18n', test: /node_modules[\\/](i18next|react-i18next)[\\/]/, priority: 10 },
              // The shell's UI libraries (OPS-07): the Radix primitives it uses, with their
              // dependencies, sonner and the class helpers. Icons and the primitives only some pages
              // use (tabs, switch, popover, label) ship with those pages instead. The `radix-ui`
              // barrel is left out on purpose: as a group member it would pull in every primitive.
              // OPS-08: the app code the entry loads, in one chunk instead of about twenty small
              // ones. Each file costs a round trip, six at a time over HTTP/1.1.
              { name: 'app', test: /[\\/]src[\\/]/, tags: ['$initial'], priority: 5 },
              // OPS-08: the components, helpers and icons that two or more pages share, in one
              // chunk (about 22 KiB gzip) instead of dozens of 1–2 KiB files. Loaded with the first
              // page and cached for the others.
              {
                name: 'shared',
                test: /[\\/]src[\\/](components|lib)[\\/]|lucide-react/,
                minShareCount: 2,
                priority: 3,
              },
              {
                name: 'ui',
                test: /node_modules[\\/](@radix-ui[\\/]react-(?!tabs|switch|popover|label)[^\\/]+|sonner|cn|class-variance-authority)[\\/]/,
                priority: 10,
              },
            ],
          },
        },
      },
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
      // The production security headers and CSP (OPS-05), so the e2e suite runs under them. The dev
      // server has none: its React refresh preamble is an inline script.
      headers: previewSecurityHeaders(),
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'],
      restoreMocks: true,
    },
  }
})
