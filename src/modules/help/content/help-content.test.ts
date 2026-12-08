import { describe, expect, it } from 'vitest'
import { biloPoses } from '@/components/bilo/poses'
import { i18n, supportedLanguages } from '@/i18n'
import { iosInstallSteps } from '../ios-install-steps'
import { helpArticles, helpTopics } from './index'
import { pageHelp } from './page-help'
import {
  type HelpAudience,
  type HelpBlock,
  type HelpStep,
  helpArticleIds,
  helpTopicIds,
  type UiHint,
} from './types'

function stepsOf(block: HelpBlock): readonly HelpStep[] {
  if (block.kind === 'steps') return block.items
  if (block.kind === 'platforms') return block.tabs.flatMap((tab) => tab.steps)
  return []
}

function textKeysOf(block: HelpBlock): string[] {
  switch (block.kind) {
    case 'paragraph':
    case 'tip':
    case 'note':
      return [block.text]
    case 'link':
      return [block.label]
    default:
      return stepsOf(block).map((step) => step.text)
  }
}

const allSteps = helpArticles.flatMap((article) => article.blocks.flatMap(stepsOf))
const allHints: UiHint[] = allSteps.flatMap((step) => step.hints ?? [])

describe('the help content (OPS-06)', () => {
  it('has every article once, in the order of helpArticleIds', () => {
    expect(helpArticles.map((article) => article.id)).toEqual([...helpArticleIds])
  })

  it('has every topic, each with at least one article', () => {
    expect(helpTopics.map((topic) => topic.id)).toEqual([...helpTopicIds])
    for (const topic of helpTopicIds) {
      expect(
        helpArticles.some((article) => article.topic === topic),
        topic,
      ).toBe(true)
    }
  })

  it.each(supportedLanguages)('has the title, summary, keywords and every text in %s', (lng) => {
    for (const article of helpArticles) {
      for (const field of ['title', 'summary', 'keywords']) {
        const key = `help:articles.${article.id}.${field}`
        expect(i18n.exists(key, { lng }), `${lng} ${key}`).toBe(true)
      }
      for (const key of article.blocks.flatMap(textKeysOf)) {
        expect(i18n.exists(`help:${key}`, { lng }), `${lng} ${key}`).toBe(true)
      }
    }
  })

  it.each(supportedLanguages)('names an existing UI string in every hint (%s)', (lng) => {
    expect(allHints.length).toBeGreaterThan(0)
    for (const hint of allHints) {
      const [namespace = '', key = ''] = hint.label.split(':')
      const value: unknown = i18n.getResource(lng, namespace, key)
      expect(typeof value, `${lng} ${hint.label}`).toBe('string')
    }
  })

  it('uses only poses of the BILO registry, at most one per step', () => {
    const poses: readonly string[] = biloPoses
    for (const article of helpArticles) {
      if (article.pose) expect(poses, article.id).toContain(article.pose)
    }
    for (const step of allSteps) {
      if (step.pose) expect(poses, step.text).toContain(step.pose)
    }
  })

  it('links only to existing articles, never to itself', () => {
    const ids: readonly string[] = helpArticleIds
    for (const article of helpArticles) {
      for (const related of article.related ?? []) {
        expect(ids, article.id).toContain(related)
        expect(related).not.toBe(article.id)
      }
    }
    for (const [page, id] of Object.entries(pageHelp)) expect(ids, page).toContain(id)
  })

  it('has at least one article for every audience', () => {
    const audiences: HelpAudience[] = ['employee', 'manager', 'hr', 'group_admin', 'everyone']
    for (const audience of audiences) {
      expect(
        helpArticles.some((article) => article.audiences.includes(audience)),
        audience,
      ).toBe(true)
    }
  })

  it('keeps the iPhone install steps for the PLT-04 install sheet', () => {
    expect(iosInstallSteps().length).toBeGreaterThanOrEqual(3)
  })
})
