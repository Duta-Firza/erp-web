/**
 * The path to open after signing in. Only same-origin paths are accepted (IAM-01): anything else,
 * including protocol-relative (`//host`) and absolute URLs, falls back to `fallback`. The login page
 * itself is never a target, to avoid a loop.
 */
export function safeRedirect(target: unknown, fallback = '/'): string {
  if (typeof target !== 'string' || !target.startsWith('/')) return fallback
  let url: URL
  try {
    url = new URL(target, window.location.origin)
  } catch {
    return fallback
  }
  if (url.origin !== window.location.origin) return fallback
  if (url.pathname === '/login') return fallback
  return `${url.pathname}${url.search}${url.hash}`
}
