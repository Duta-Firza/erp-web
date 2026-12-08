import { defineConfig, devices } from '@playwright/test'

// E2E_PORT runs a second suite next to one already serving on 4173 (several worktrees on one machine).
const PORT = Number(process.env.E2E_PORT ?? 4173)
const baseURL = `http://localhost:${PORT}`
const isCI = Boolean(process.env.CI)

/**
 * The three widths every route is checked at (docs/03-design/responsive-layout.md). Tests run
 * against the production build, served by `vite preview`.
 */
export const viewportProjects = [
  { name: 'mobile-360', viewport: { width: 360, height: 780 }, hasTouch: true },
  { name: 'tablet-768', viewport: { width: 768, height: 1024 }, hasTouch: true },
  { name: 'desktop-1280', viewport: { width: 1280, height: 800 }, hasTouch: false },
] as const

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  workers: isCI ? 2 : undefined,
  reporter: isCI
    ? [['github'], ['html', { open: 'never' }]]
    : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    locale: 'id-ID',
    timezoneId: 'Asia/Jakarta',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // Keep the service worker out of ordinary tests. The PWA spec opts back in.
    serviceWorkers: 'block',
  },
  projects: viewportProjects.map(({ name, viewport, hasTouch }) => ({
    name,
    use: { ...devices['Desktop Chrome'], viewport, hasTouch },
  })),
  webServer: {
    // CI builds in an earlier step and sets PLAYWRIGHT_SKIP_BUILD to avoid building twice. The
    // e2e build enables the component showcase, which the responsive spec covers.
    command: process.env.PLAYWRIGHT_SKIP_BUILD
      ? `pnpm preview --port ${PORT} --strictPort`
      : `pnpm build && pnpm preview --port ${PORT} --strictPort`,
    env: { VITE_ENABLE_SHOWCASE: 'true' },
    url: baseURL,
    reuseExistingServer: !isCI,
    timeout: 180_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
})
