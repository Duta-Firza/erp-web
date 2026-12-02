/** Breakpoints from docs/03-design/responsive-layout.md, matching Tailwind's md and lg. */
export const mediaQueries = {
  /** Tablet and up (icon rail). Below this is mobile (bottom tab bar). */
  md: '(min-width: 768px)',
  /** Desktop (grouped sidebar). */
  lg: '(min-width: 1024px)',
  prefersDark: '(prefers-color-scheme: dark)',
} as const
