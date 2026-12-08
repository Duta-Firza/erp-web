/**
 * The web's security headers and Content-Security-Policy (OPS-05). Production gets them from Caddy
 * (`infra/caddy/security.caddy` in the superproject, wired at OPS-01). `vite preview`, which the
 * e2e suite runs against, sends the same policy (`vite.config.ts`), so a change that the policy
 * would block fails in CI long before a server exists (the e2e fixture fails on any
 * `securitypolicyviolation`).
 *
 * Keep this file in step with `security.caddy`. Plain constants and functions with no imports:
 * `vite.config.ts` reads it in Node.
 */

/** Where presigned uploads and downloads go in local use: the Garage of the superproject's infra. */
export const LOCAL_STORAGE_ORIGIN = 'http://localhost:3900'
/** The object storage the e2e mock API answers for (`e2e/support/mock-files.ts`). */
export const E2E_STORAGE_ORIGIN = 'https://storage.e2e.test'
/** Map tiles (ATT-04). */
export const MAP_TILE_ORIGIN = 'https://tile.openstreetmap.org'

export interface ContentSecurityPolicyOptions {
  /** Object storage origins as browsers reach them: presigned images (`img-src`) and `PUT` uploads. */
  storageOrigins: readonly string[]
  /** The Sentry ingest host of the browser DSN (OPS-04), when error tracking is on. */
  sentryIngestOrigin?: string
  /** Where browsers report violations (Sentry's security endpoint). Left out without Sentry. */
  reportUri?: string
  /**
   * `upgrade-insecure-requests`, on behind HTTPS. Off for the local preview, which is plain HTTP:
   * it would upgrade the same-origin `/api` calls and the local Garage to `https://` and break them.
   */
  upgradeInsecureRequests: boolean
}

/**
 * The CSP, directive by directive (the reasons are in the OPS-05 spec, "The Caddy policy"):
 * - `style-src 'unsafe-inline'`: sonner and react-remove-scroll insert `<style>` elements at runtime.
 *   Scripts stay strict; the pre-paint theme script is the external `/theme-init.js`;
 * - `img-src data:`: the 2FA QR code (an SVG data URL from the API) and inline icons;
 * - `blob:`: local previews of picked images;
 * - Web Push and the geocoder need no source.
 */
export function contentSecurityPolicy(options: ContentSecurityPolicyOptions): string {
  const storage = options.storageOrigins
  const sentry = options.sentryIngestOrigin ? [options.sentryIngestOrigin] : []
  const directives: [string, ...string[]][] = [
    ['default-src', "'self'"],
    ['script-src', "'self'"],
    ['style-src', "'self'", "'unsafe-inline'"],
    ['img-src', "'self'", 'data:', 'blob:', MAP_TILE_ORIGIN, ...storage],
    ['font-src', "'self'"],
    ['connect-src', "'self'", ...storage, ...sentry],
    ['worker-src', "'self'"],
    ['manifest-src', "'self'"],
    ['frame-src', "'none'"],
    ['frame-ancestors', "'none'"],
    ['object-src', "'none'"],
    ['base-uri', "'self'"],
    ['form-action', "'self'"],
  ]
  if (options.upgradeInsecureRequests) directives.push(['upgrade-insecure-requests'])
  if (options.reportUri) directives.push(['report-uri', options.reportUri])
  return directives.map((directive) => directive.join(' ')).join('; ')
}

/**
 * Every header of the Caddy policy except HSTS, which only means something over HTTPS. The local
 * preview uses the local Garage and the e2e storage origins, without Sentry.
 */
export function previewSecurityHeaders(): Record<string, string> {
  return {
    'Content-Security-Policy': contentSecurityPolicy({
      storageOrigins: [LOCAL_STORAGE_ORIGIN, E2E_STORAGE_ORIGIN],
      upgradeInsecureRequests: false,
    }),
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy':
      'geolocation=(self), camera=(self), microphone=(), payment=(), usb=(), serial=(), bluetooth=(), browsing-topics=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
  }
}
