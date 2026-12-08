import type { TFunction } from 'i18next'

/**
 * "Terlalu banyak percobaan. Coba lagi dalam 15 menit, ya." for a `429 TOO_MANY_ATTEMPTS` with its
 * `Retry-After` (OPS-05: the second-factor lock and the shared password lock), in whole minutes.
 */
export function lockMessage(t: TFunction, retryAfterSeconds: number | undefined): string {
  if (!retryAfterSeconds) return t('errors.TOO_MANY_ATTEMPTS')
  return t('mfaLock', { count: Math.max(1, Math.ceil(retryAfterSeconds / 60)) })
}
