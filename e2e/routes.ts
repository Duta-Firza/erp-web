/**
 * Every route of the app, checked by the responsive spec at all three widths. Add each new route
 * here when you create it.
 */
export interface AppRoute {
  /** Used in test titles and screenshot file names. */
  name: string
  path: string
}

export const appRoutes: readonly AppRoute[] = [
  { name: 'home', path: '/' },
  { name: 'not-found', path: '/this-page-does-not-exist' },
]
