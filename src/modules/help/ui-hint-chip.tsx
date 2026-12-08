import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import type { UiHint } from './content/types'

/**
 * A non-interactive look-alike of a real control in a guide step (OPS-06): the button, tab, menu
 * item, field or switch, with its icon and its real label. Its kind is read out for screen readers.
 */
export function UiHintChip({ hint }: { hint: UiHint }) {
  const { t } = useTranslation()
  const { t: th } = useTranslation('help')
  const Icon = hint.icon
  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center gap-1.5 border px-2 py-1 align-middle text-xs font-medium text-foreground',
        hint.kind === 'button' && 'rounded-md bg-background shadow-xs',
        hint.kind === 'tab' && 'rounded-md border-transparent bg-muted',
        hint.kind === 'menu' && 'rounded-md border-dashed bg-background',
        hint.kind === 'field' && 'rounded-md bg-background',
        hint.kind === 'toggle' && 'rounded-full bg-background',
      )}
    >
      {Icon && <Icon className="size-3.5 shrink-0" aria-hidden="true" />}
      <span className="sr-only">{th(`article.hintKinds.${hint.kind}`)}: </span>
      {/* A key of another namespace, checked by the content test (help-content.test.ts); typed keys
          cannot express "a key of any core namespace", hence the cast. */}
      <span className="min-w-0 truncate">{t(hint.label as never)}</span>
    </span>
  )
}
