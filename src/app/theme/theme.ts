import { mediaQueries } from '@/lib/media'
import { readStorage, storageKeys, writeStorage } from '@/lib/storage'

/*
 * Theme logic. public/theme-init.js repeats the first part in plain JavaScript and runs before the
 * app loads, so the right theme is applied before the first paint. Keep the two in step (a unit
 * test runs the init script against these rules).
 */

export const themePreferences = ['light', 'dark', 'system'] as const
export type ThemePreference = (typeof themePreferences)[number]
export type ResolvedTheme = 'light' | 'dark'

/** Every device starts light until the person picks another theme (PPL-05, 2026-12-09). */
export const defaultThemePreference: ThemePreference = 'light'

/** Browser UI colour (status bar, title bar) per theme: the --background token. */
export const themeColors: Record<ResolvedTheme, string> = {
  light: '#ffffff',
  dark: '#1e1e21',
}

export function isThemePreference(value: unknown): value is ThemePreference {
  return typeof value === 'string' && (themePreferences as readonly string[]).includes(value)
}

export function readThemePreference(): ThemePreference {
  const stored = readStorage(storageKeys.theme)
  return isThemePreference(stored) ? stored : defaultThemePreference
}

export function storeThemePreference(preference: ThemePreference): void {
  writeStorage(storageKeys.theme, preference)
}

export function systemTheme(): ResolvedTheme {
  return window.matchMedia(mediaQueries.prefersDark).matches ? 'dark' : 'light'
}

export function resolveTheme(preference: ThemePreference, system: ResolvedTheme): ResolvedTheme {
  return preference === 'system' ? system : preference
}

/** Applies a theme to the document: the `dark` class, `color-scheme` and the theme-color meta. */
export function applyTheme(theme: ResolvedTheme): void {
  const root = document.documentElement
  root.classList.toggle('dark', theme === 'dark')
  root.style.colorScheme = theme
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    meta.content = themeColors[theme]
  }
}
