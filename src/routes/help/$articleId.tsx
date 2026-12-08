import { createFileRoute } from '@tanstack/react-router'
import { HelpArticlePage } from '@/modules/help/help-article-page'

export const Route = createFileRoute('/help/$articleId')({
  component: HelpArticleRoute,
})

function HelpArticleRoute() {
  const { articleId } = Route.useParams()
  return <HelpArticlePage articleId={articleId} />
}
