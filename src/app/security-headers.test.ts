import { describe, expect, it } from 'vitest'
import { contentSecurityPolicy, previewSecurityHeaders } from './security-headers'

/** The policy of `infra/caddy/security.caddy` (OPS-05), with its environment placeholders. */
const CADDY_POLICY =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://tile.openstreetmap.org {$STORAGE_ORIGIN}; font-src 'self'; connect-src 'self' {$STORAGE_ORIGIN} {$SENTRY_INGEST_ORIGIN}; worker-src 'self'; manifest-src 'self'; frame-src 'none'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'; upgrade-insecure-requests; report-uri {$CSP_REPORT_URI}"

describe('contentSecurityPolicy', () => {
  it('builds the same policy as the Caddy snippet', () => {
    expect(
      contentSecurityPolicy({
        storageOrigins: ['{$STORAGE_ORIGIN}'],
        sentryIngestOrigin: '{$SENTRY_INGEST_ORIGIN}',
        reportUri: '{$CSP_REPORT_URI}',
        upgradeInsecureRequests: true,
      }),
    ).toBe(CADDY_POLICY)
  })

  it('leaves out Sentry, the report URI and the HTTPS upgrade when they are not given', () => {
    const policy = contentSecurityPolicy({
      storageOrigins: ['https://s3.example.test'],
      upgradeInsecureRequests: false,
    })
    expect(policy).toContain("connect-src 'self' https://s3.example.test;")
    expect(policy).not.toContain('upgrade-insecure-requests')
    expect(policy).not.toContain('report-uri')
  })
})

describe('previewSecurityHeaders', () => {
  it('allows the local Garage and the e2e storage, and keeps scripts strict', () => {
    const headers = previewSecurityHeaders()
    const policy = headers['Content-Security-Policy'] ?? ''
    expect(policy).toContain("script-src 'self';")
    expect(policy).toContain('http://localhost:3900')
    expect(policy).toContain('https://storage.e2e.test')
    expect(headers['X-Frame-Options']).toBe('DENY')
    expect(headers).not.toHaveProperty('Strict-Transport-Security')
  })
})
