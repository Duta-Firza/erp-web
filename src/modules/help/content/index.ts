import { helpArticles } from './articles'
import { helpTopics } from './topics'
import type { HelpArticle, HelpArticleId, HelpAudience, HelpTopic, HelpTopicId } from './types'

export { helpArticles } from './articles'
export { helpTopics } from './topics'

const byId = new Map<HelpArticleId, HelpArticle>(
  helpArticles.map((article) => [article.id, article]),
)

export function articleById(id: HelpArticleId): HelpArticle {
  const article = byId.get(id)
  if (!article) throw new Error(`Unknown help article: ${id}`)
  return article
}

export function topicById(id: HelpTopicId): HelpTopic {
  const topic = helpTopics.find((candidate) => candidate.id === id)
  if (!topic) throw new Error(`Unknown help topic: ${id}`)
  return topic
}

export function articlesOfTopic(topic: HelpTopicId): readonly HelpArticle[] {
  return helpArticles.filter((article) => article.topic === topic)
}

/** The audiences a topic serves: those of its articles. */
export function topicAudiences(topic: HelpTopicId): ReadonlySet<HelpAudience> {
  return new Set(articlesOfTopic(topic).flatMap((article) => article.audiences))
}

/** The topics for these audiences ("Untuk kamu"): every topic with an article for one of them. */
export function topicsFor(audiences: ReadonlySet<HelpAudience>): readonly HelpTopic[] {
  return helpTopics.filter((topic) =>
    [...topicAudiences(topic.id)].some((audience) => audiences.has(audience)),
  )
}
