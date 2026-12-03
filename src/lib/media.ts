/** Breakpoints from docs/03-design/responsive-layout.md, matching Tailwind's md and lg. */
export const mediaQueries = {
  /** Tablet and up (icon rail). Below this is mobile (bottom tab bar). */
  md: '(min-width: 768px)',
  /** Desktop (grouped sidebar). */
  lg: '(min-width: 1024px)',
  /** Wide desktop, for tables too wide for 1024 px (the attendance recap, ATT-10). */
  xl: '(min-width: 1280px)',
  prefersDark: '(prefers-color-scheme: dark)',
} as const
