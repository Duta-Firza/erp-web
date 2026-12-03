import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  ArrowLeftIcon,
  BadgeCheckIcon,
  EllipsisIcon,
  InfoIcon,
  ShieldAlertIcon,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { problemFieldErrors } from '@/api/field-errors'
import {
  getGetLeaveTypeQueryKey,
  getListLeaveTypesQueryKey,
  useArchiveLeaveType,
  useCreateLeaveType,
  useGetLeaveType,
  useMarkLeaveTypeReviewed,
  useRestoreLeaveType,
  useUpdateLeavePolicy,
  useUpdateLeaveType,
} from '@/api/generated/endpoints/leave/leave'
import type { LeavePolicy, LeavePolicyPatch, LeaveType } from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import { useActiveCompany } from '@/app/navigation'
import { ConfirmSheet } from '@/components/confirm-sheet'
import { EmptyState } from '@/components/empty-state'
import { PageHeader } from '@/components/page-header'
import { NoAccessState, QueryStates } from '@/components/query-states'
import { StickyActionBar } from '@/components/sticky-action-bar'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { useFormat } from '@/lib/format'
import { useCan } from '@/modules/iam/permissions'
import { LeaveColorDot } from '../leave-parts'
import { DEFAULT_POLICY, LeaveTypeForm, type TypeDraft } from './leave-type-form'

const FORM_ID = 'leave-type-form'

function draftOf(type: LeaveType): TypeDraft {
  return {
    name: type.name,
    code: type.code,
    category: type.category,
    color: type.color,
    paid: type.paid,
    description: type.description ?? '',
  }
}

/** The policy fields that changed, for `PATCH /leave-types/{id}/policy`. */
function policyChanges(before: LeavePolicy, after: LeavePolicy): LeavePolicyPatch {
  const changes: Record<string, unknown> = {}
  for (const key of Object.keys(after) as (keyof LeavePolicy)[]) {
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) changes[key] = after[key]
  }
  return changes as LeavePolicyPatch
}

/** The API's field errors in the user's language, by field (policy codes have their own text). */
function useFieldErrors() {
  const { t } = useTranslation('leave')
  const { t: tc } = useTranslation()
  return (error: unknown): Record<string, string> => {
    const known = [
      'entitlement_required',
      'balance_required',
      'milestone_required',
      'period_limit_incomplete',
      'notice_and_backdate',
      'attachment_threshold_mode',
    ] as const
    const byPath = problemFieldErrors(error)
    const messages: Record<string, string> = {}
    for (const [path, problem] of Object.entries(byPath)) {
      const field = path.replace(/^policy\./, '')
      const code = known.find((candidate) => candidate === problem.code)
      messages[field] = code
        ? t(`policy.errors.${code}`)
        : problem.code === 'LEAVE_TYPE_CODE_TAKEN'
          ? tc('errors.LEAVE_TYPE_CODE_TAKEN')
          : tc('errors.FIELD_INVALID')
    }
    return messages
  }
}

/**
 * A leave type's page (`/$company/settings/leave/$leaveTypeId`, LEV-01, LEV-02): its fields and
 * policy, "Tandai sudah diverifikasi" under the review banner, archive and restore in the overflow
 * menu, and a sticky "Simpan".
 */
export function LeaveTypePage({ leaveTypeId }: { leaveTypeId: string }) {
  const { t } = useTranslation('leave')
  const { t: tc } = useTranslation()
  const company = useActiveCompany()
  const can = useCan()
  const format = useFormat()
  const queryClient = useQueryClient()
  const fieldErrors = useFieldErrors()
  const readable = Boolean(company && can('leave.type.read', company.id))
  const canManage = Boolean(company && can('leave.type.manage', company.id))
  const query = useGetLeaveType(leaveTypeId, { query: { enabled: readable } })
  const [type, setType] = useState<TypeDraft>()
  const [policy, setPolicy] = useState<LeavePolicy>(DEFAULT_POLICY)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [archiving, setArchiving] = useState(false)
  const code = company?.code.toLowerCase() ?? ''
  const data = query.data

  useEffect(() => {
    if (data) {
      setType(draftOf(data))
      setPolicy(data.policy)
    }
  }, [data])

  const refresh = async (saved: LeaveType) => {
    queryClient.setQueryData(getGetLeaveTypeQueryKey(leaveTypeId), saved)
    await queryClient.invalidateQueries({ queryKey: getListLeaveTypesQueryKey() })
  }
  const update = useUpdateLeaveType()
  const updatePolicy = useUpdateLeavePolicy()
  const review = useMarkLeaveTypeReviewed({
    mutation: {
      onSuccess: async (saved) => {
        await refresh(saved)
        toast.success(t('type.markedReviewed'))
      },
      onError: (error) => toast.error(problemMessage(tc, error)),
    },
  })
  const archive = useArchiveLeaveType({
    mutation: {
      onSuccess: async (saved) => {
        await refresh(saved)
        toast.success(t('type.archived', { name: saved.name }))
      },
      onError: (error) => toast.error(problemMessage(tc, error)),
    },
  })
  const restore = useRestoreLeaveType({
    mutation: {
      onSuccess: async (saved) => {
        await refresh(saved)
        toast.success(t('type.restored', { name: saved.name }))
      },
      onError: (error) => toast.error(problemMessage(tc, error)),
    },
  })

  if (!readable) {
    return (
      <>
        <PageHeader title={t('types.title')} />
        <NoAccessState />
      </>
    )
  }

  const save = async () => {
    if (!data || !type) return
    setErrors({})
    try {
      const before = draftOf(data)
      const typePatch = Object.fromEntries(
        (Object.keys(type) as (keyof TypeDraft)[])
          .filter((key) => type[key] !== before[key])
          .map((key) => [key, key === 'description' ? type.description.trim() || null : type[key]]),
      )
      let saved = data
      if (Object.keys(typePatch).length > 0) {
        saved = await update.mutateAsync({ id: leaveTypeId, data: typePatch })
      }
      const changes = policyChanges(data.policy, policy)
      if (Object.keys(changes).length > 0) {
        saved = await updatePolicy.mutateAsync({ id: leaveTypeId, data: changes })
      }
      await refresh(saved)
      toast.success(t('type.saved'))
    } catch (error) {
      const messages = fieldErrors(error)
      setErrors(messages)
      if (Object.keys(messages).length === 0) toast.error(problemMessage(tc, error))
      else toast.error(tc('errors.VALIDATION_FAILED'))
    }
  }

  const back = (
    <Button variant="ghost" className="-ml-3 mb-2 text-muted-foreground" asChild>
      <Link to="/$company/settings/leave" params={{ company: code }}>
        <ArrowLeftIcon aria-hidden="true" />
        {t('type.back')}
      </Link>
    </Button>
  )

  if (isApiProblem(query.error) && query.error.status === 404) {
    return (
      <>
        {back}
        <PageHeader title={t('type.notFound')} />
        <EmptyState icon={InfoIcon} title={t('type.notFound')} />
      </>
    )
  }

  return (
    <>
      {back}
      <QueryStates
        query={query}
        loading={<Skeleton className="h-96 w-full rounded-xl" aria-busy="true" />}
      >
        {data && type && (
          <div className="grid min-w-0 gap-6">
            <PageHeader
              className="mb-0 md:mb-0"
              title={data.name}
              description={data.ruleLine}
              actions={
                canManage && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        aria-label={tc('actions.moreActions')}
                      >
                        <EllipsisIcon aria-hidden="true" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {data.archived ? (
                        <DropdownMenuItem onSelect={() => restore.mutate({ id: leaveTypeId })}>
                          <ArchiveRestoreIcon aria-hidden="true" />
                          {t('type.restore')}
                        </DropdownMenuItem>
                      ) : (
                        <DropdownMenuItem onSelect={() => setArchiving(true)}>
                          <ArchiveIcon aria-hidden="true" />
                          {t('type.archive')}
                        </DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )
              }
            />
            <p className="-mt-3 flex items-center gap-2 text-sm text-muted-foreground">
              <LeaveColorDot color={data.color} />
              {data.code} · {t(`categories.${data.category}`)}
            </p>
            {data.archived && (
              <p className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2.5 text-sm font-medium">
                <ArchiveIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {t('type.archivedNotice')}
              </p>
            )}
            {!data.reviewed && !data.archived && (
              <div className="grid gap-3 rounded-lg bg-warning/12 px-3 py-3 sm:flex sm:items-center sm:justify-between">
                <p className="flex items-start gap-2 text-sm font-medium text-warning">
                  <ShieldAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  {t('type.reviewBanner')}
                </p>
                {canManage && (
                  <Button
                    type="button"
                    variant="outline"
                    className="shrink-0"
                    disabled={review.isPending}
                    onClick={() => review.mutate({ id: leaveTypeId })}
                  >
                    <BadgeCheckIcon aria-hidden="true" />
                    {t('type.markReviewed')}
                  </Button>
                )}
              </div>
            )}
            {data.reviewed && data.reviewedAt && (
              <p className="flex items-center gap-2 text-sm text-success">
                <BadgeCheckIcon className="size-4" aria-hidden="true" />
                {t('type.reviewedOn', { date: format.date(data.reviewedAt) })}
              </p>
            )}
            {!canManage && (
              <p className="flex items-start gap-2 rounded-lg bg-info/12 px-3 py-2.5 text-sm font-medium text-info">
                <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {t('type.readOnly')}
              </p>
            )}
            <LeaveTypeForm
              formId={FORM_ID}
              type={type}
              onTypeChange={setType}
              policy={policy}
              onPolicyChange={setPolicy}
              errors={errors}
              disabled={!canManage}
              onSubmit={() => void save()}
            />
            {canManage && (
              <StickyActionBar>
                <Button
                  type="submit"
                  form={FORM_ID}
                  disabled={update.isPending || updatePolicy.isPending}
                >
                  {update.isPending || updatePolicy.isPending
                    ? tc('actions.saving')
                    : tc('actions.save')}
                </Button>
              </StickyActionBar>
            )}
            <ConfirmSheet
              open={archiving}
              onOpenChange={setArchiving}
              title={t('type.archiveTitle', { name: data.name })}
              description={[
                t('type.archiveDescription'),
                data.pendingRequestCount > 0
                  ? t('type.archivePending', { count: data.pendingRequestCount })
                  : '',
              ]
                .filter(Boolean)
                .join(' ')}
              confirmLabel={t('type.archive')}
              destructive
              onConfirm={() => archive.mutate({ id: leaveTypeId })}
            />
          </div>
        )}
      </QueryStates>
    </>
  )
}

/** "Buat baru" (`/$company/settings/leave/new`, LEV-01): a custom type with the policy defaults. */
export function NewLeaveTypePage() {
  const { t } = useTranslation('leave')
  const { t: tc } = useTranslation()
  const company = useActiveCompany()
  const can = useCan()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const fieldErrors = useFieldErrors()
  const canManage = Boolean(company && can('leave.type.manage', company.id))
  const code = company?.code.toLowerCase() ?? ''
  const [type, setType] = useState<TypeDraft>({
    name: '',
    code: '',
    category: 'other',
    color: 'blue',
    paid: true,
    description: '',
  })
  const [policy, setPolicy] = useState<LeavePolicy>(DEFAULT_POLICY)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const create = useCreateLeaveType({
    mutation: {
      onSuccess: async (created) => {
        await queryClient.invalidateQueries({ queryKey: getListLeaveTypesQueryKey() })
        toast.success(t('type.created'))
        void navigate({
          to: '/$company/settings/leave/$leaveTypeId',
          params: { company: code, leaveTypeId: created.id },
          replace: true,
        })
      },
      onError: (error) => {
        const messages = fieldErrors(error)
        setErrors(messages)
        toast.error(problemMessage(tc, error))
      },
    },
  })

  if (!canManage) {
    return (
      <>
        <PageHeader title={t('type.newTitle')} />
        <NoAccessState />
      </>
    )
  }

  return (
    <>
      <Button variant="ghost" className="-ml-3 mb-2 text-muted-foreground" asChild>
        <Link to="/$company/settings/leave" params={{ company: code }}>
          <ArrowLeftIcon aria-hidden="true" />
          {t('type.back')}
        </Link>
      </Button>
      <PageHeader title={t('type.newTitle')} />
      <LeaveTypeForm
        formId={FORM_ID}
        type={type}
        onTypeChange={setType}
        policy={policy}
        onPolicyChange={setPolicy}
        errors={errors}
        disabled={create.isPending}
        onSubmit={() =>
          create.mutate({
            data: {
              code: type.code,
              name: type.name.trim(),
              category: type.category,
              color: type.color,
              paid: type.paid,
              description: type.description.trim() || null,
              policy,
            },
          })
        }
      />
      <StickyActionBar>
        <Button type="submit" form={FORM_ID} disabled={create.isPending}>
          {create.isPending ? tc('actions.saving') : tc('actions.save')}
        </Button>
      </StickyActionBar>
    </>
  )
}
