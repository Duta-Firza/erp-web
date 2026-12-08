import { useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowLeftIcon, CalendarDaysIcon, InfoIcon, LockIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  getGetLeaveSettingsQueryKey,
  useGetLeaveSettings,
  useUpdateLeaveSettings,
} from '@/api/generated/endpoints/leave/leave'
import type { LeaveSettings, UpdateLeaveSettings } from '@/api/generated/model'
import { problemMessage } from '@/api/problem-message'
import { useActiveCompany } from '@/app/navigation'
import { FormField } from '@/components/form-field'
import { PageHeader } from '@/components/page-header'
import { NoAccessState, QueryStates } from '@/components/query-states'
import { SegmentedControl } from '@/components/segmented-control'
import { StickyActionBar } from '@/components/sticky-action-bar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { pageHelp } from '@/modules/help/content/page-help'
import { useCan } from '@/modules/iam/permissions'

const FORM_ID = 'leave-settings-form'

type Draft = Pick<
  LeaveSettings,
  'leaveYearBasis' | 'leaveStartDate' | 'expiryWarningDays' | 'cancellationWindowDays'
>

/**
 * "Pengaturan umum cuti" (`/$company/settings/leave/general`, LEV-02): the leave year (locked once
 * balances exist), the start date (locked once grants exist), the expiry warning and the
 * cancellation window, with the cuti bersama notice and its link to "Hari libur".
 */
export function LeaveSettingsPage() {
  const { t } = useTranslation('leave')
  const { t: tc } = useTranslation()
  const company = useActiveCompany()
  const can = useCan()
  const queryClient = useQueryClient()
  const readable = Boolean(company && can('leave.type.read', company.id))
  const canManage = Boolean(company && can('leave.type.manage', company.id))
  const settings = useGetLeaveSettings({ query: { enabled: readable } })
  const [draft, setDraft] = useState<Draft>()
  const code = company?.code.toLowerCase() ?? ''
  const update = useUpdateLeaveSettings({
    mutation: {
      onSuccess: (saved) => {
        queryClient.setQueryData(getGetLeaveSettingsQueryKey(), saved)
        toast.success(t('settings.saved'))
      },
      onError: (error) => toast.error(problemMessage(tc, error)),
    },
  })
  useEffect(() => {
    if (settings.data) {
      const { leaveYearBasis, leaveStartDate, expiryWarningDays, cancellationWindowDays } =
        settings.data
      setDraft({ leaveYearBasis, leaveStartDate, expiryWarningDays, cancellationWindowDays })
    }
  }, [settings.data])

  if (!readable) {
    return (
      <>
        <PageHeader help={pageHelp.leaveSettings} title={t('settings.title')} />
        <NoAccessState />
      </>
    )
  }

  const data = settings.data
  const save = () => {
    if (!data || !draft) return
    const changes: UpdateLeaveSettings = {}
    if (draft.leaveYearBasis !== data.leaveYearBasis) changes.leaveYearBasis = draft.leaveYearBasis
    if (draft.leaveStartDate !== data.leaveStartDate) changes.leaveStartDate = draft.leaveStartDate
    if (draft.expiryWarningDays !== data.expiryWarningDays) {
      changes.expiryWarningDays = draft.expiryWarningDays
    }
    if (draft.cancellationWindowDays !== data.cancellationWindowDays) {
      changes.cancellationWindowDays = draft.cancellationWindowDays
    }
    update.mutate({ data: changes })
  }

  return (
    <>
      <Button variant="ghost" className="-ml-3 mb-2 text-muted-foreground" asChild>
        <Link to="/$company/settings/leave" params={{ company: code }}>
          <ArrowLeftIcon aria-hidden="true" />
          {t('settings.back')}
        </Link>
      </Button>
      <PageHeader
        help={pageHelp.leaveSettings}
        title={t('settings.title')}
        description={t('settings.description')}
      />
      <QueryStates
        query={settings}
        loading={<Skeleton className="h-80 w-full max-w-2xl rounded-xl" aria-busy="true" />}
      >
        {data && draft && (
          <form
            id={FORM_ID}
            className="grid max-w-2xl gap-6"
            onSubmit={(event) => {
              event.preventDefault()
              save()
            }}
          >
            <fieldset
              disabled={!canManage}
              className="grid gap-6 rounded-xl border bg-card p-4 md:p-5"
            >
              <div className="grid gap-2">
                <SegmentedControl
                  label={t('settings.basis')}
                  value={draft.leaveYearBasis}
                  options={[
                    { value: 'calendar', label: t('settings.basisOptions.calendar') },
                    { value: 'anniversary', label: t('settings.basisOptions.anniversary') },
                  ]}
                  onValueChange={(leaveYearBasis) =>
                    !data.basisLocked && setDraft({ ...draft, leaveYearBasis })
                  }
                />
                <p className="text-sm text-muted-foreground">{t('settings.basisHint')}</p>
                {data.basisLocked && (
                  <p className="flex items-start gap-2 text-sm text-muted-foreground">
                    <LockIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    {t('settings.basisLocked')}
                  </p>
                )}
              </div>
              <FormField
                label={t('settings.startDate')}
                description={
                  data.startDateLocked ? t('settings.startDateLocked') : t('settings.startDateHint')
                }
                className="md:max-w-xs"
              >
                <Input
                  type="date"
                  value={draft.leaveStartDate}
                  disabled={data.startDateLocked}
                  onChange={(event) => setDraft({ ...draft, leaveStartDate: event.target.value })}
                />
              </FormField>
              <FormField
                label={t('settings.expiryWarningDays')}
                description={t('settings.expiryWarningHint')}
                className="md:max-w-xs"
              >
                <Input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  max="90"
                  value={draft.expiryWarningDays}
                  onChange={(event) =>
                    setDraft({ ...draft, expiryWarningDays: Number(event.target.value) || 0 })
                  }
                />
              </FormField>
              <FormField label={t('settings.cancellationWindowDays')} className="md:max-w-xs">
                <Input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  max="90"
                  value={draft.cancellationWindowDays}
                  onChange={(event) =>
                    setDraft({ ...draft, cancellationWindowDays: Number(event.target.value) || 0 })
                  }
                />
              </FormField>
            </fieldset>
            <div className="grid gap-2 rounded-lg bg-info/12 px-3 py-3 text-sm text-info">
              <p className="flex items-start gap-2 font-medium">
                <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {t('settings.collective')}
              </p>
              <Link
                to="/$company/settings/holidays"
                params={{ company: code }}
                className="flex min-h-11 items-center gap-2 pl-6 font-medium underline underline-offset-4 lg:min-h-0"
              >
                <CalendarDaysIcon className="size-4" aria-hidden="true" />
                {t('settings.collectiveLink')}
              </Link>
            </div>
            {canManage && (
              <StickyActionBar>
                <Button type="submit" form={FORM_ID} disabled={update.isPending}>
                  {update.isPending ? tc('actions.saving') : tc('actions.save')}
                </Button>
              </StickyActionBar>
            )}
          </form>
        )}
      </QueryStates>
    </>
  )
}
