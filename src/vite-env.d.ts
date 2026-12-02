/** The app version from package.json, injected at build time. */
declare const __APP_VERSION__: string

interface ImportMetaEnv {
  /** "true" enables the /dev/components showcase in a production build (used by e2e tests). */
  readonly VITE_ENABLE_SHOWCASE?: string
}
