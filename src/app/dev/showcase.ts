/**
 * The component showcase (/dev/components) is for development and automated tests only. It is on in
 * the dev server and in builds made with VITE_ENABLE_SHOWCASE=true (the e2e build), and off in
 * production builds.
 */
export const showcaseEnabled: boolean =
  import.meta.env.DEV || import.meta.env.VITE_ENABLE_SHOWCASE === 'true'
