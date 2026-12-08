import { describe, expect, it } from 'vitest'
import { i18n, loadAllResources, supportedLanguages } from './index'
import { coreNamespaces, lazyNamespaces, resources } from './resources'

type Json = string | number | boolean | null | Json[] | { [key: string]: Json }

const files = import.meta.glob<Json>('./locales/*/*.json', { eager: true, import: 'default' })

/** `{ "<lang>": { "<namespace>": json } }`, read from disk so new files are always checked. */
function localesOnDisk(): Record<string, Record<string, Json>> {
  const byLanguage: Record<string, Record<string, Json>> = {}
  for (const [path, json] of Object.entries(files)) {
    const [, language, namespace] = /^\.\/locales\/([^/]+)\/([^/]+)\.json$/.exec(path) ?? []
    if (!language || !namespace) throw new Error(`Unexpected locale file path: ${path}`)
    byLanguage[language] = { ...byLanguage[language], [namespace]: json }
  }
  return byLanguage
}

/** Flattens nested keys to dotted paths, e.g. `notFound.title`. */
function flattenKeys(value: Json, prefix = ''): string[] {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return [prefix]
  return Object.entries(value).flatMap(([key, child]) =>
    flattenKeys(child, prefix ? `${prefix}.${key}` : key),
  )
}

function emptyValues(value: Json, prefix = ''): string[] {
  if (typeof value === 'string') return value.trim() === '' ? [prefix] : []
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return []
  return Object.entries(value).flatMap(([key, child]) =>
    emptyValues(child, prefix ? `${prefix}.${key}` : key),
  )
}

describe('locales', () => {
  const disk = localesOnDisk()
  const source = disk.id ?? {}

  it('has a folder for every supported language and nothing else', () => {
    expect(Object.keys(disk).sort()).toEqual([...supportedLanguages].sort())
  })

  it.each(supportedLanguages)('%s has the same namespaces as id', (language) => {
    expect(Object.keys(disk[language] ?? {}).sort()).toEqual(Object.keys(source).sort())
  })

  it.each(supportedLanguages)(
    '%s has exactly the same keys as id in every namespace',
    (language) => {
      for (const [namespace, json] of Object.entries(source)) {
        const other = disk[language]?.[namespace] ?? {}
        expect(flattenKeys(other).sort(), `${language}/${namespace}.json`).toEqual(
          flattenKeys(json).sort(),
        )
      }
    },
  )

  it.each(supportedLanguages)('%s has no empty translations', (language) => {
    for (const [namespace, json] of Object.entries(disk[language] ?? {})) {
      expect(emptyValues(json), `${language}/${namespace}.json`).toEqual([])
    }
  })

  it('registers every namespace file as a core or a lazy namespace', () => {
    expect([...coreNamespaces, ...lazyNamespaces].sort()).toEqual(Object.keys(source).sort())
  })

  it('bundles only the core namespaces in id (OPS-07)', () => {
    expect(Object.keys(resources)).toEqual(['id'])
    expect(Object.keys(resources.id).sort()).toEqual([...coreNamespaces].sort())
  })

  it('loads every namespace file in every language on demand', async () => {
    await loadAllResources()
    for (const language of supportedLanguages) {
      for (const [namespace, json] of Object.entries(disk[language] ?? {})) {
        expect(i18n.getResourceBundle(language, namespace), `${language}/${namespace}`).toEqual(
          json,
        )
      }
    }
  })
})
