/**
 * The product's name, in one place (BRD-01, ADR 0014). The name may still change (someone else owns
 * the BILO domain): a rename is a change to this file, plus erp-api's
 * `src/platform/branding/product.ts`. The PWA manifest, `index.html`, the push fallback title and
 * the i18n default variables `{{appName}}` and `{{appFullName}}` read it.
 *
 * Plain constants with no imports: `vite.config.ts` and the service worker read this file too.
 */
export const APP_NAME = 'BILO'
export const APP_BYLINE = 'by Duta Firza'
export const APP_FULL_NAME = `${APP_NAME} ${APP_BYLINE}`
/** The brand message, for the manifest and the page description (Indonesian, the default language). */
export const APP_DESCRIPTION = 'Satu platform untuk menghubungkan seluruh aktivitas perusahaan.'
