import { useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowUpIcon,
  EllipsisIcon,
  InfoIcon,
  PencilIcon,
  PlusIcon,
  RotateCcwIcon,
  TrashIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  getGetApprovalFlowQueryKey,
  getListApprovalFlowsQueryKey,
  useGetApprovalFlow,
  useResetApprovalFlow,
  useSaveApprovalFlow,
} from '@/api/generated/endpoints/approvals/approvals'
import type { ApprovalFlow, ApprovalRequestType } from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import { useActiveCompany } from '@/app/navigation'
import { ConfirmSheet } from '@/components/confirm-sheet'
import { PageHeader } from '@/components/page-header'
import { NoAccessState, QueryStates } from '@/components/query-states'
import { StatusBadge } from '@/components/status-badge'
import { StickyActionBar } from '@/components/sticky-action-bar'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { useCan } from '@/modules/iam/permissions'
import { requestTypeLabel } from '../labels'
import { warningText } from './approval-flows-page'
import { FlowPreview } from './flow-preview'
import { type DraftStep, StepSheet } from './step-sheet'

const MAX_STEPS = 5

let keySeed = 0
const nextKey = () => {
  keySeed += 1
  return `step-${keySeed}`
}

function draftOf(flow: ApprovalFlow): DraftStep[] {
  return flow.steps.map((step) => ({ key: nextKey(), resolver: step.resolver, label: step.label }))
}

/** The step index (0-based) of a field error path such as `steps.1.resolver.positionId`. */
function errorStep(path: string): number | undefined {
  const match = /^steps\.(\d+)/.exec(path)
  return match ? Number(match[1]) : undefined
}

/**
 * The flow editor (`/$company/settings/approvals/$requestType`, APR-01): numbered steps with their
 * resolvers, moved and removed with 44 px buttons; "Tambah langkah"; the switch "Lewati penyetuju
 * yang sudah menyetujui"; "Kembalikan ke bawaan" in the overflow menu; a sticky "Simpan"; and
 * "Coba alur" below the steps, or beside them on desktop.
 */
export function FlowEditorPage({ requestType }: { requestType: ApprovalRequestType }) {
  const { t } = useTranslation('approvals')
  const { t: tc } = useTranslation()
  const company = useActiveCompany()
  const can = useCan()
  const queryClient = useQueryClient()
  const skipId = useId()
  const readable = Boolean(company && can('approvals.flow.read', company.id))
  const canManage = Boolean(company && can('approvals.flow.manage', company.id))
  const flow = useGetApprovalFlow(requestType, { query: { enabled: readable } })
  const [steps, setSteps] = useState<DraftStep[]>([])
  const [skip, setSkip] = useState(true)
  const [dirty, setDirty] = useState(false)
  const [sheet, setSheet] = useState<{ index?: number }>()
  const [confirmReset, setConfirmReset] = useState(false)
  const [stepErrors, setStepErrors] = useState<Record<number, string>>({})
  const code = company?.code.toLowerCase() ?? ''
  const typeLabel = requestTypeLabel(t, requestType)

  // The saved flow fills the form until the admin changes it.
  useEffect(() => {
    if (flow.data && !dirty) {
      setSteps(draftOf(flow.data))
      setSkip(flow.data.skipRepeatedApprover)
    }
  }, [flow.data, dirty])

  const refresh = async (saved: ApprovalFlow) => {
    queryClient.setQueryData(getGetApprovalFlowQueryKey(requestType), saved)
    await queryClient.invalidateQueries({ queryKey: getListApprovalFlowsQueryKey() })
    setDirty(false)
    setStepErrors({})
    setSteps(draftOf(saved))
    setSkip(saved.skipRepeatedApprover)
  }
  const save = useSaveApprovalFlow({
    mutation: {
      onSuccess: async (saved) => {
        await refresh(saved)
        toast.success(t('editor.saved'))
      },
      onError: (error) => {
        if (isApiProblem(error) && error.problem.errors?.length) {
          const next: Record<number, string> = {}
          for (const fieldError of error.problem.errors) {
            const index = errorStep(fieldError.path)
            if (index !== undefined) next[index] = problemMessage(tc, error)
          }
          setStepErrors(next)
        }
        toast.error(problemMessage(tc, error))
      },
    },
  })
  const reset = useResetApprovalFlow({
    mutation: {
      onSuccess: async (saved) => {
        await refresh(saved)
        toast.success(t('editor.resetDone'))
      },
      onError: (error) => toast.error(problemMessage(tc, error)),
    },
  })

  if (!readable) {
    return (
      <>
        <PageHeader title={t('flows.title')} />
        <NoAccessState />
      </>
    )
  }

  const change = (next: DraftStep[]) => {
    setSteps(next)
    setDirty(true)
    setStepErrors({})
  }
  const move = (index: number, by: -1 | 1) => {
    const next = [...steps]
    const [moved] = next.splice(index, 1)
    if (moved) next.splice(index + by, 0, moved)
    change(next)
  }
  const editing = sheet?.index === undefined ? undefined : steps[sheet.index]
  const warnings = dirty ? [] : (flow.data?.warnings ?? [])

  return (
    <>
      <Button variant="ghost" className="-ml-3 mb-2 text-muted-foreground" asChild>
        <Link to="/$company/settings/approvals" params={{ company: code }}>
          <ArrowLeftIcon aria-hidden="true" />
          {t('editor.back')}
        </Link>
      </Button>
      <PageHeader
        title={t('editor.titleFor', { type: typeLabel })}
        description={t('editor.description')}
        actions={
          canManage &&
          flow.data &&
          !flow.data.isDefault && (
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
                <DropdownMenuItem onSelect={() => setConfirmReset(true)}>
                  <RotateCcwIcon aria-hidden="true" />
                  {t('editor.reset')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )
        }
      />
      <QueryStates
        query={flow}
        loading={<Skeleton className="h-64 w-full rounded-xl" aria-busy="true" />}
      >
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <div className="grid min-w-0 gap-5">
            {!canManage && (
              <p className="flex items-start gap-2 rounded-lg bg-info/12 px-3 py-2.5 text-sm font-medium text-info">
                <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {t('editor.readOnly')}
              </p>
            )}
            <section aria-labelledby={`${skipId}-steps`} className="grid gap-3">
              <h2 id={`${skipId}-steps`} className="text-base font-semibold">
                {t('editor.stepsLabel')}
              </h2>
              <ol className="grid gap-2">
                {steps.map((step, index) => {
                  const number = index + 1
                  const stepWarnings = warnings.filter((warning) => warning.step === number)
                  return (
                    <li key={step.key} className="grid gap-2 rounded-xl border bg-card p-3">
                      <div className="flex items-center gap-3">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-semibold tabular-nums">
                          {number}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-pretty">{step.label}</p>
                          <p className="text-sm text-muted-foreground">
                            {t('editor.stepNumber', { number })}
                          </p>
                        </div>
                        {canManage && (
                          <div className="flex shrink-0 flex-wrap justify-end">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={t('editor.edit', { number })}
                              onClick={() => setSheet({ index })}
                            >
                              <PencilIcon aria-hidden="true" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={t('editor.moveUp', { number })}
                              disabled={index === 0}
                              onClick={() => move(index, -1)}
                            >
                              <ArrowUpIcon aria-hidden="true" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={t('editor.moveDown', { number })}
                              disabled={index === steps.length - 1}
                              onClick={() => move(index, 1)}
                            >
                              <ArrowDownIcon aria-hidden="true" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={t('editor.remove', { number })}
                              disabled={steps.length === 1}
                              onClick={() => change(steps.filter((_, other) => other !== index))}
                            >
                              <TrashIcon aria-hidden="true" />
                            </Button>
                          </div>
                        )}
                      </div>
                      {stepWarnings.map((warning) => (
                        <p
                          key={warning.code}
                          className="flex items-start gap-2 text-sm font-medium text-warning"
                        >
                          <TriangleAlertIcon
                            className="mt-0.5 size-4 shrink-0"
                            aria-hidden="true"
                          />
                          {warningText(t, warning)}
                        </p>
                      ))}
                      {stepErrors[index] && (
                        <p role="alert" className="text-sm font-medium text-destructive">
                          {stepErrors[index]}
                        </p>
                      )}
                    </li>
                  )
                })}
              </ol>
              {canManage && (
                <div className="grid justify-items-start gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={steps.length >= MAX_STEPS}
                    onClick={() => setSheet({})}
                  >
                    <PlusIcon aria-hidden="true" />
                    {t('editor.add')}
                  </Button>
                  {steps.length >= MAX_STEPS && (
                    <p className="text-sm text-muted-foreground">{t('editor.maxSteps')}</p>
                  )}
                </div>
              )}
            </section>

            <div className="flex items-start justify-between gap-4 rounded-xl border bg-card p-4">
              <div className="grid min-w-0 gap-1.5">
                <Label htmlFor={skipId}>{t('editor.skipRepeated')}</Label>
                <p id={`${skipId}-hint`} className="text-sm text-muted-foreground">
                  {t('editor.skipRepeatedHint')}
                </p>
              </div>
              <div className="flex min-h-11 shrink-0 items-center lg:min-h-0">
                <Switch
                  id={skipId}
                  aria-describedby={`${skipId}-hint`}
                  checked={skip}
                  disabled={!canManage}
                  onCheckedChange={(checked) => {
                    setSkip(checked)
                    setDirty(true)
                  }}
                />
              </div>
            </div>
            <p className="flex items-start gap-2 text-sm text-muted-foreground">
              <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {t('editor.fallbackNote')}
            </p>
            {flow.data?.isDefault && !dirty && (
              <StatusBadge status="neutral" className="justify-self-start">
                {t('flows.default')}
              </StatusBadge>
            )}
          </div>

          {canManage && (
            <FlowPreview
              requestType={requestType}
              steps={steps}
              skipRepeatedApprover={skip}
              className="lg:sticky lg:top-(--sticky-top)"
            />
          )}
        </div>

        {canManage && (
          <StickyActionBar>
            <Button
              type="button"
              disabled={!dirty || save.isPending}
              onClick={() =>
                save.mutate({
                  requestType,
                  data: {
                    steps: steps.map((step) => ({ resolver: step.resolver })),
                    skipRepeatedApprover: skip,
                  },
                })
              }
            >
              {save.isPending ? tc('actions.saving') : tc('actions.save')}
            </Button>
          </StickyActionBar>
        )}
      </QueryStates>

      <StepSheet
        open={sheet !== undefined}
        onOpenChange={(open) => {
          if (!open) setSheet(undefined)
        }}
        step={editing}
        number={sheet?.index === undefined ? steps.length + 1 : sheet.index + 1}
        taken={steps.filter((_, index) => index !== sheet?.index).map((step) => step.resolver)}
        onApply={(next) => {
          if (sheet?.index === undefined) change([...steps, { key: nextKey(), ...next }])
          else
            change(
              steps.map((step, index) => (index === sheet.index ? { ...step, ...next } : step)),
            )
        }}
      />
      <ConfirmSheet
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title={t('editor.resetTitle')}
        description={t('editor.resetDescription')}
        confirmLabel={t('editor.reset')}
        onConfirm={() => reset.mutate({ requestType })}
      />
    </>
  )
}
