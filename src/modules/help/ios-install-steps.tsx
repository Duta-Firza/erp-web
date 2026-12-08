import { ErrorState } from '@/components/error-state'
import { Skeleton } from '@/components/ui/skeleton'
import { useLazyNamespace } from '@/i18n/lazy-namespaces'
import { StepList } from './article-view'
import { articleById } from './content'
import type { HelpStep } from './content/types'

/** The iPhone/iPad steps of "Pasang aplikasi" (`install-app`): the one place they are written. */
export function iosInstallSteps(): readonly HelpStep[] {
  for (const block of articleById('install-app').blocks) {
    if (block.kind !== 'platforms') continue
    const ios = block.tabs.find((tab) => tab.platform === 'ios')
    if (ios) return ios.steps
  }
  throw new Error('install-app has no iOS steps')
}

/**
 * The steps of PLT-04's install sheet (push on iPhone and iPad), taken from Bantuan's article so
 * they live in one place (OPS-06). The `help` strings load with this chunk.
 */
export default function IosInstallSteps() {
  const { state, retry } = useLazyNamespace('help')
  if (state === 'failed') return <ErrorState compact onRetry={retry} />
  if (state === 'loading') {
    return (
      <div className="grid gap-3" aria-busy="true">
        <Skeleton className="h-7 w-full" />
        <Skeleton className="h-7 w-full" />
        <Skeleton className="h-7 w-full" />
      </div>
    )
  }
  return <StepList steps={iosInstallSteps()} />
}
