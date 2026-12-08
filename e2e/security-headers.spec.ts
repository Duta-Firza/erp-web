import { expect, test } from './support/test'

test.describe('security headers (OPS-05)', () => {
  test('the preview sends the production CSP and headers', async ({ page, api }) => {
    api.signOut()
    const response = await page.goto('/login')
    const headers = response?.headers() ?? {}
    const policy = headers['content-security-policy'] ?? ''
    expect(policy).toContain("default-src 'self'")
    expect(policy).toContain("script-src 'self';")
    expect(policy).toContain("frame-ancestors 'none'")
    expect(policy).toContain('https://storage.e2e.test')
    expect(headers['x-content-type-options']).toBe('nosniff')
    expect(headers['x-frame-options']).toBe('DENY')
    await expect(page.getByRole('heading', { level: 1, name: 'Masuk' })).toBeVisible()
  })

  test('the CSP guard catches a blocked inline script', async ({ page, api, cspViolations }) => {
    api.signOut()
    await page.goto('/login')
    await expect(page.getByRole('heading', { level: 1, name: 'Masuk' })).toBeVisible()
    await page.evaluate(() => {
      const script = document.createElement('script')
      script.textContent = 'window.injected = true'
      document.head.append(script)
    })

    await expect.poll(() => cspViolations.length).toBeGreaterThan(0)
    expect(cspViolations[0]).toMatch(/^script-src-elem blocked inline/)
    expect(await page.evaluate(() => Reflect.get(window, 'injected'))).toBeUndefined()
    // The guard did its job: clear it, so this test itself passes.
    cspViolations.length = 0
  })
})
