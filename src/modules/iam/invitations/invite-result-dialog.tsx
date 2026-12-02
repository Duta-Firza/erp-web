import type { TFunction } from 'i18next'
import { MailCheckIcon, UserCheckIcon, UserXIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { InvitationSkipReason, SendInvitationsResponse } from '@/api/generated/model'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { Button } from '@/components/ui/button'

interface InviteResultDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  result: SendInvitationsResponse | undefined
  /** Names of the people that were invited, by user ID, to name the skipped ones. */
  names: ReadonlyMap<string, string>
}

/**
 * What happened to a bulk invitation (IAM-03): how many activation links went out, how many
 * people already had an account and were told they were added, and who was skipped and why.
 */
export function InviteResultDialog({ open, onOpenChange, result, names }: InviteResultDialogProps) {
  const { t } = useTranslation('iam')
  const { t: tc } = useTranslation()
  if (!result) return null
  const { sent, notified, skipped } = result

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('invitations.resultTitle')}
      footer={
        <Button type="button" onClick={() => onOpenChange(false)}>
          {tc('actions.close')}
        </Button>
      }
    >
      <div className="grid gap-4">
        <ul className="grid gap-3">
          {sent > 0 && (
            <li className="flex items-start gap-3 text-sm">
              <MailCheckIcon className="mt-0.5 size-5 shrink-0 text-success" aria-hidden="true" />
              <span>{t('invitations.resultSent', { count: sent })}</span>
            </li>
          )}
          {notified > 0 && (
            <li className="flex items-start gap-3 text-sm">
              <UserCheckIcon className="mt-0.5 size-5 shrink-0 text-info" aria-hidden="true" />
              <span>{t('invitations.resultNotified', { count: notified })}</span>
            </li>
          )}
          {sent === 0 && notified === 0 && (
            <li className="flex items-start gap-3 text-sm">
              <UserXIcon className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden="true" />
              <span>{t('invitations.resultNone')}</span>
            </li>
          )}
        </ul>
        {skipped.length > 0 && (
          <section className="grid gap-2" aria-labelledby="invite-skipped">
            <h3 id="invite-skipped" className="text-sm font-semibold">
              {t('invitations.skippedTitle', { count: skipped.length })}
            </h3>
            <ul className="grid gap-2 rounded-lg bg-muted p-3">
              {skipped.map((entry) => (
                <li key={entry.userId} className="grid text-sm">
                  <span className="font-medium break-words">
                    {names.get(entry.userId) ?? t('invitations.unknownPerson')}
                  </span>
                  <span className="text-muted-foreground">{skipReason(t, entry.reason)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </ResponsiveDialog>
  )
}

/** A readable reason for a skipped invitation. */
export function skipReason(t: TFunction<'iam'>, reason: InvitationSkipReason): string {
  return t(`invitations.skipReasons.${reason}`)
}
