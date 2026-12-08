import { describe, expect, it } from 'vitest'
import { supportedLanguages } from './index'
import { lazyNamespaces } from './lazy-namespaces'
import { resources } from './resources'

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

  it('registers every namespace file in the bundled resources or as a lazy namespace', () => {
    for (const language of supportedLanguages) {
      const bundled = Object.keys(resources[language])
      const lazy: readonly string[] = lazyNamespaces
      expect(bundled.filter((namespace) => lazy.includes(namespace))).toEqual([])
      expect([...bundled, ...lazy].sort()).toEqual(Object.keys(source).sort())
    }
  })
})
