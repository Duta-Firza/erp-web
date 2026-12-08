import path from 'node:path'
import { defineConfig } from 'vite'

/**
 * Bundles the Lighthouse mock API (mock-server.ts) for Node with `vite build --ssr`, so the e2e
 * mocks and the shared fixtures run without a TypeScript loader:
 *
 *   pnpm lighthouse:build      # writes dist-lighthouse/mock-server.js
 */
const root = path.resolve(import.meta.dirname, '../..')

export default defineConfig({
  root,
  publicDir: false,
  resolve: { alias: { '@': path.join(root, 'src') } },
  build: {
    ssr: path.join(import.meta.dirname, 'mock-server.ts'),
    outDir: path.join(root, 'dist-lighthouse'),
    emptyOutDir: true,
    target: 'node24',
    rolldownOptions: { output: { entryFileNames: 'mock-server.js' } },
  },
})
