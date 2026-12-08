import { CircleHelpIcon } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import type { HelpArticleId } from '@/modules/help/content/types'

const loadSheet = () => import('@/modules/help/help-sheet')
const HelpSheet = lazy(loadSheet)

/**
 * The "?" of a page with a guide (OPS-06): opens the article in a sheet over the page (a bottom
 * sheet on phones, a dialog on tablets, a side panel from 1024 px), so a form in progress stays as
 * it is. The sheet and the guides load on first use.
 */
export function HelpButton({ articleId }: { articleId: HelpArticleId }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const preload = () => void loadSheet()

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-11 shrink-0 lg:size-11"
        aria-label={t('help.pageButton')}
        aria-haspopup="dialog"
        onPointerEnter={preload}
        onFocus={preload}
        onClick={() => {
          setMounted(true)
          setOpen(true)
        }}
      >
        <CircleHelpIcon aria-hidden="true" />
      </Button>
      {mounted && (
        <Suspense fallback={null}>
          <HelpSheet articleId={articleId} open={open} onOpenChange={setOpen} />
        </Suspense>
      )}
    </>
  )
}
