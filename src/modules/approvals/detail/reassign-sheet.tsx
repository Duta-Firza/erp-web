import { UserPlusIcon, XIcon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ApprovalDetail } from '@/api/generated/model'
import { FormField } from '@/components/form-field'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { EmployeeSelectDialog, type PickedEmployee } from '@/modules/people/employee-picker'
import { REASON_MAX, REASON_MIN } from './decision-sheet'

const MAX_ASSIGNEES = 5

interface ReassignSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  detail: ApprovalDetail
  pending: boolean
  error?: string
  onSubmit: (input: { userIds: string[]; reason: string }) => void
}

/**
 * "Tugaskan ulang" (APR-01, for `approvals.request.manage`): the current approvers of the step, up
 * to five new ones (never the requester), and a required reason. A bottom sheet on phones.
 */
export function ReassignSheet({
  open,
  onOpenChange,
  detail,
  pending,
  error,
  onSubmit,
}: ReassignSheetProps) {
  const { t } = useTranslation('approvals')
  const { t: tc } = useTranslation()
  const formId = useId()
  const [picking, setPicking] = useState(false)
  const [people, setPeople] = useState<PickedEmployee[]>([])
  const [reason, setReason] = useState('')
  useEffect(() => {
    if (open) {
      setPeople([])
      setReason('')
    }
  }, [open])
  const current = detail.steps
    .find((step) => step.step === detail.currentStep)
    ?.assignees.filter((assignee) => assignee.status === 'pending')
  const length = reason.trim().length
  const valid = people.length > 0 && length >= REASON_MIN && length <= REASON_MAX

  return (
    <>
      <ResponsiveDialog
        open={open && !picking}
        onOpenChange={onOpenChange}
        title={t('reassign.title')}
        description={t('reassign.description', { number: detail.currentStep ?? 0 })}
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {tc('actions.cancel')}
            </Button>
            <Button type="submit" form={formId} disabled={!valid || pending}>
              {t('reassign.submit')}
            </Button>
          </>
        }
      >
        <form
          id={formId}
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            if (valid) {
              onSubmit({
                userIds: people.flatMap((person) => (person.userId ? [person.userId] : [])),
                reason: reason.trim(),
              })
            }
          }}
        >
          <div className="grid gap-1 text-sm">
            <p className="font-medium">{t('reassign.current')}</p>
            <p className="text-muted-foreground">
              {current && current.length > 0
                ? current.map((assignee) => assignee.fullName).join(', ')
                : t('reassign.nobody')}
            </p>
          </div>
          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-medium">
              {t('reassign.people')}
              <span aria-hidden="true" className="ml-1 text-destructive">
                *
              </span>
            </legend>
            {people.length > 0 && (
              <ul className="flex flex-wrap gap-2">
                {people.map((person) => (
                  <li
                    key={person.id}
                    className="flex items-center gap-1 rounded-full bg-muted py-1 pr-1 pl-3 text-sm"
                  >
                    {person.fullName}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-8 rounded-full"
                      aria-label={t('reassign.removePerson', { name: person.fullName })}
                      onClick={() =>
                        setPeople((list) => list.filter((other) => other.id !== person.id))
                      }
                    >
                      <XIcon aria-hidden="true" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <Button
              type="button"
              variant="outline"
              className="justify-self-start"
              disabled={people.length >= MAX_ASSIGNEES}
              onClick={() => setPicking(true)}
            >
              <UserPlusIcon aria-hidden="true" />
              {t('reassign.choose', { count: MAX_ASSIGNEES })}
            </Button>
          </fieldset>
          <FormField
            label={t('reassign.reason')}
            description={t('decision.counter', { count: length, max: REASON_MAX })}
            required
          >
            <Textarea
              value={reason}
              rows={3}
              maxLength={REASON_MAX}
              onChange={(event) => setReason(event.target.value)}
            />
          </FormField>
          {error && (
            <p role="alert" className="text-sm font-medium text-destructive">
              {error}
            </p>
          )}
        </form>
      </ResponsiveDialog>
      <EmployeeSelectDialog
        open={picking}
        onOpenChange={setPicking}
        title={t('reassign.people')}
        description={t('reassign.pickDescription')}
        max={MAX_ASSIGNEES}
        confirmLabel={t('reassign.pick')}
        onConfirm={(picked) => {
          // The requester cannot approve their own request.
          const allowed = picked.filter((person) => person.userId !== detail.requester.userId)
          setPeople((list) => {
            const merged = new Map(list.map((person) => [person.id, person]))
            for (const person of allowed) merged.set(person.id, person)
            return [...merged.values()].slice(0, MAX_ASSIGNEES)
          })
          setPicking(false)
        }}
      />
    </>
  )
}
