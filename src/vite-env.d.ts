/** The app version from package.json, injected at build time. */
declare const __APP_VERSION__: string

/** The release for error reports (`erp-web@<git SHA>`), injected at build time (OPS-04). */
declare const __APP_RELEASE__: string

interface ImportMetaEnv {
  /** "true" enables the /dev/components showcase in a production build (used by e2e tests). */
  readonly VITE_ENABLE_SHOWCASE?: string
}
