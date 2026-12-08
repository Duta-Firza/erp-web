import { describe, expect, it } from 'vitest'
import { i18n } from '@/i18n'
import { APP_BYLINE, APP_FULL_NAME, APP_NAME } from './brand'

describe('product name', () => {
  it('is BILO by Duta Firza, from one place', () => {
    expect(APP_NAME).toBe('BILO')
    expect(APP_BYLINE).toBe('by Duta Firza')
    expect(APP_FULL_NAME).toBe('BILO by Duta Firza')
  })

  it('reaches every string through the i18n default variables', async () => {
    expect(i18n.t('app.name')).toBe(APP_FULL_NAME)
    expect(i18n.t('app.shortName')).toBe(APP_NAME)
    expect(i18n.t('app.tagline')).toBe('Teman kerja andalanmu')
    await i18n.changeLanguage('en')
    expect(i18n.t('app.name')).toBe(APP_FULL_NAME)
    expect(i18n.t('app.tagline')).toBe('Your go-to work buddy')
  })
})
