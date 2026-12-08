import { useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { UsersIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useListDepartments } from '@/api/generated/endpoints/departments/departments'
import {
  createLeaveBulkGrant,
  previewLeaveBulkGrant,
  useListLeaveTypes,
} from '@/api/generated/endpoints/leave/leave'
import type {
  LeaveBulkGrantMode,
  LeaveBulkGrantPreview,
  LeaveBulkGrantPreviewInput,
  LeaveBulkGrantResult,
} from '@/api/generated/model'
import { problemMessage } from '@/api/problem-message'
import { useActiveCompany } from '@/app/navigation'
import { BiloSuccess } from '@/components/bilo/bilo-success'
import { ConfirmSheet } from '@/components/confirm-sheet'
import { EmptyState } from '@/components/empty-state'
import { FormField } from '@/components/form-field'
import { PageHeader } from '@/components/page-header'
import { NoAccessState } from '@/components/query-states'
import { SegmentedControl } from '@/components/segmented-control'
import { StatusBadge } from '@/components/status-badge'
import { Steps } from '@/components/steps'
import { StickyActionBar } from '@/components/sticky-action-bar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { YearSwitcher } from '@/components/year-switcher'
import { mediaQueries } from '@/lib/media'
import { useMediaQuery } from '@/lib/use-media-query'
import { uuidv7 } from '@/lib/uuid'
import { useCan } from '@/modules/iam/permissions'
import { buildTree, flattenTree } from '@/modules/org/departments/tree'
import { todayIn, useCompanyTimezone } from '@/modules/people/dates'
import { EmployeeSelectDialog, type PickedEmployee } from '@/modules/people/employee-picker'
import { formatDays } from '../leave-parts'
import { invalidateLeave, validDays } from './adjust-sheet'
import { ManageBackLink } from './employee-leave-page'

const MAX_EMPLOYEES = 1000
type Who = 'all' | 'department' | 'pick'

/**
 * "Beri hak cuti massal" (`/$company/leave/manage/bulk-grant`, LEV-08, `leave.balance.adjust`):
 * 1 the type, leave year and mode ("Sesuai kebijakan" or "Jumlah tetap"); 2 the employees (all
 * eligible, a department or a picker); 3 the preview with each employee's days or skip reason;
 * 4 a confirmation with a note; 5 the result.
 */
export function BulkGrantPage() {
  const { t, i18n } = useTranslation('leave')
  const { t: tc } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'id'
  const company = useActiveCompany()
  const can = useCan()
  const queryClient = useQueryClient()
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const today = todayIn(useCompanyTimezone())
  const allowed = Boolean(company && can('leave.balance.adjust', company.id))
  const types = useListLeaveTypes(undefined, { query: { enabled: allowed } })
  const departments = useListDepartments({}, { query: { enabled: allowed } })
  const departmentOptions = flattenTree(buildTree(departments.data?.data ?? []))
  const tracked = (types.data ?? []).filter((type) => type.policy.tracksBalance && !type.archived)
  const [step, setStep] = useState(0)
  const [typeId, setTypeId] = useState<string>()
  const [year, setYear] = useState(Number(today.slice(0, 4)))
  const [mode, setMode] = useState<LeaveBulkGrantMode>('policy')
  const [days, setDays] = useState('')
  const [who, setWho] = useState<Who>('all')
  const [departmentId, setDepartmentId] = useState('')
  const [picked, setPicked] = useState<PickedEmployee[]>([])
  const [picking, setPicking] = useState(false)
  const [preview, setPreview] = useState<LeaveBulkGrantPreview>()
  const [loading, setLoading] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [note, setNote] = useState('')
  const [result, setResult] = useState<LeaveBulkGrantResult>()
  const [key, setKey] = useState(uuidv7)
  const [daysError, setDaysError] = useState<string>()

  if (!allowed) {
    return (
      <>
        <ManageBackLink />
        <PageHeader title={t('manage.bulk.title')} />
        <NoAccessState />
      </>
    )
  }
  const leaveTypeId =
    typeId ?? tracked.find((type) => type.category === 'annual')?.id ?? tracked[0]?.id
  const input = (): LeaveBulkGrantPreviewInput | undefined => {
    if (!leaveTypeId) return undefined
    const amount = mode === 'fixed' ? validDays(days) : null
    if (mode === 'fixed' && amount === undefined) return undefined
    return {
      leaveTypeId,
      periodStart: `${year}-01-01`,
      mode,
      days: amount ?? null,
      ...(who === 'department' && departmentId && { departmentId }),
      ...(who === 'pick' && { employeeIds: picked.map((employee) => employee.id) }),
    }
  }
  const stepNames = [
    t('manage.bulk.steps.setup'),
    t('manage.bulk.steps.employees'),
    t('manage.bulk.steps.preview'),
    t('manage.bulk.steps.result'),
  ]
  const loadPreview = async () => {
    const body = input()
    if (!body) return
    setLoading(true)
    try {
      setPreview(await previewLeaveBulkGrant(body))
      setStep(2)
    } catch (error) {
      toast.error(problemMessage(tc, error))
    } finally {
      setLoading(false)
    }
  }
  const grant = async () => {
    const body = input()
    if (!body) return
    setLoading(true)
    try {
      const saved = await createLeaveBulkGrant(
        { ...body, note: note.trim() },
        { headers: { 'Idempotency-Key': key } },
      )
      setResult(saved)
      setConfirming(false)
      setStep(3)
      toast.success(t('manage.bulk.done', { granted: saved.granted, skipped: saved.skipped }))
      await invalidateLeave(queryClient)
    } catch (error) {
      toast.error(problemMessage(tc, error))
    } finally {
      setLoading(false)
    }
  }
  const restart = () => {
    setStep(0)
    setPreview(undefined)
    setResult(undefined)
    setNote('')
    setKey(uuidv7())
  }

  const nextButton = (label: string, onClick: () => void, disabled = false) => (
    <Button type="button" onClick={onClick} disabled={disabled || loading}>
      {loading ? t('manage.bulk.previewing') : label}
    </Button>
  )
  const backButton = (to: number) => (
    <Button type="button" variant="outline" onClick={() => setStep(to)} disabled={loading}>
      {t('manage.bulk.previous')}
    </Button>
  )

  return (
    <>
      <ManageBackLink />
      <PageHeader title={t('manage.bulk.title')} description={t('manage.bulk.description')} />
      <div className="grid max-w-3xl min-w-0 gap-6">
        <Steps label={t('manage.bulk.steps.label')} steps={stepNames} current={step} />

        {step === 0 && (
          <div className="grid gap-5">
            <FormField label={t('manage.bulk.type')} required>
              <NativeSelect
                className="w-full"
                value={leaveTypeId ?? ''}
                onChange={(event) => setTypeId(event.target.value)}
              >
                {tracked.map((type) => (
                  <NativeSelectOption key={type.id} value={type.id}>
                    {type.name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </FormField>
            <YearSwitcher
              label={t('manage.bulk.year')}
              year={year}
              max={Number(today.slice(0, 4)) + 1}
              onYearChange={setYear}
            />
            <div className="grid gap-2">
              <SegmentedControl
                label={t('manage.bulk.mode')}
                value={mode}
                options={[
                  { value: 'policy', label: t('manage.bulk.modes.policy') },
                  { value: 'fixed', label: t('manage.bulk.modes.fixed') },
                ]}
                onValueChange={setMode}
              />
              <p className="text-sm text-muted-foreground">{t(`manage.bulk.modeHints.${mode}`)}</p>
            </div>
            {mode === 'fixed' && (
              <FormField
                label={t('manage.bulk.days')}
                description={t('manage.adjust.daysHint')}
                error={daysError}
                required
              >
                <Input
                  inputMode="decimal"
                  className="tabular-nums sm:max-w-40"
                  value={days}
                  onChange={(event) => {
                    setDays(event.target.value)
                    setDaysError(undefined)
                  }}
                />
              </FormField>
            )}
            <StickyActionBar>
              {nextButton(
                t('manage.bulk.next'),
                () => {
                  if (mode === 'fixed' && validDays(days) === undefined) {
                    setDaysError(t('manage.adjust.daysInvalid'))
                    return
                  }
                  setStep(1)
                },
                !leaveTypeId,
              )}
            </StickyActionBar>
          </div>
        )}

        {step === 1 && (
          <div className="grid gap-5">
            <SegmentedControl
              label={t('manage.bulk.who')}
              value={who}
              options={[
                { value: 'all', label: t('manage.bulk.whoOptions.all') },
                { value: 'department', label: t('manage.bulk.whoOptions.department') },
                { value: 'pick', label: t('manage.bulk.whoOptions.pick') },
              ]}
              onValueChange={setWho}
            />
            {who === 'department' && (
              <FormField label={t('manage.bulk.department')} required>
                <NativeSelect
                  className="w-full"
                  value={departmentId}
                  onChange={(event) => setDepartmentId(event.target.value)}
                >
                  <NativeSelectOption value="">—</NativeSelectOption>
                  {departmentOptions.map(({ item, depth }) => (
                    <NativeSelectOption key={item.id} value={item.id}>
                      {`${' '.repeat(Math.min(depth, 4) * 2)}${item.name}`}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </FormField>
            )}
            {who === 'pick' && (
              <div className="grid gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="sm:justify-self-start"
                  onClick={() => setPicking(true)}
                >
                  <UsersIcon aria-hidden="true" />
                  {t('manage.bulk.pick')}
                </Button>
                {picked.length > 0 && (
                  <p className="text-sm text-muted-foreground">
                    {t('manage.bulk.picked', { count: picked.length })}:{' '}
                    {picked.map((employee) => employee.fullName).join(', ')}
                  </p>
                )}
                <EmployeeSelectDialog
                  open={picking}
                  onOpenChange={setPicking}
                  title={t('manage.bulk.pick')}
                  max={MAX_EMPLOYEES}
                  confirmLabel={t('manage.bulk.next')}
                  onConfirm={(employees) => {
                    setPicked(employees)
                    setPicking(false)
                  }}
                />
              </div>
            )}
            <StickyActionBar>
              {backButton(0)}
              {nextButton(
                t('manage.bulk.next'),
                () => void loadPreview(),
                (who === 'department' && !departmentId) || (who === 'pick' && picked.length === 0),
              )}
            </StickyActionBar>
          </div>
        )}

        {step === 2 && preview && (
          <div className="grid gap-4">
            <p className="text-sm font-medium" aria-live="polite">
              {t('manage.bulk.counts', { granted: preview.granted, skipped: preview.skipped })}
            </p>
            {preview.items.length === 0 ? (
              <EmptyState title={t('manage.bulk.none')} className="py-8" />
            ) : isDesktop ? (
              <div className="overflow-hidden rounded-xl border bg-card">
                <Table aria-label={t('manage.bulk.previewLabel')} className="table-fixed">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="px-4">
                        {t('manage.balances.columns.employee')}
                      </TableHead>
                      <TableHead className="w-48 px-4">{t('manage.bulk.days')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {preview.items.map((item) => (
                      <TableRow key={item.employeeId}>
                        <TableCell className="px-4 whitespace-normal">
                          <span className="font-medium">{item.fullName}</span>{' '}
                          <span className="text-xs text-muted-foreground">{item.employeeNo}</span>
                        </TableCell>
                        <TableCell className="px-4">
                          {item.skipReason ? (
                            <StatusBadge status="neutral">
                              {t(`manage.bulk.skipReasons.${item.skipReason}`)}
                            </StatusBadge>
                          ) : (
                            <span className="font-medium text-success tabular-nums">
                              {t('manage.bulk.grantDays', {
                                days: formatDays(item.days ?? 0, language),
                              })}
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <ul aria-label={t('manage.bulk.previewLabel')} className="grid gap-2">
                {preview.items.map((item) => (
                  <li
                    key={item.employeeId}
                    className="flex items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3"
                  >
                    <span className="grid min-w-0">
                      <span className="truncate text-sm font-medium">{item.fullName}</span>
                      <span className="text-xs text-muted-foreground">{item.employeeNo}</span>
                    </span>
                    {item.skipReason ? (
                      <StatusBadge status="neutral">
                        {t(`manage.bulk.skipReasons.${item.skipReason}`)}
                      </StatusBadge>
                    ) : (
                      <span className="text-sm font-medium text-success tabular-nums">
                        {t('manage.bulk.grantDays', { days: formatDays(item.days ?? 0, language) })}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {preview.granted > 0 && (
              <FormField label={t('manage.bulk.note')}>
                <Textarea rows={2} value={note} onChange={(event) => setNote(event.target.value)} />
              </FormField>
            )}
            <StickyActionBar>
              {backButton(1)}
              <Button
                type="button"
                disabled={preview.granted === 0 || loading}
                onClick={() => setConfirming(true)}
              >
                {t('manage.bulk.confirm')}
              </Button>
            </StickyActionBar>
            <ConfirmSheet
              open={confirming}
              onOpenChange={setConfirming}
              title={t('manage.bulk.confirmTitle', { count: preview.granted })}
              description={t('manage.bulk.confirmDescription')}
              confirmLabel={t('manage.bulk.confirm')}
              onConfirm={() => void grant()}
            />
          </div>
        )}

        {step === 3 && result && (
          // A result moment (BRD-01), like the opening-balance import's.
          <BiloSuccess
            className="rounded-xl border"
            title={t('manage.bulk.doneTitle')}
            description={t('manage.bulk.done', {
              granted: result.granted,
              skipped: result.skipped,
            })}
            actions={
              <>
                <Button type="button" variant="outline" onClick={restart}>
                  {t('manage.bulk.again')}
                </Button>
                <Button asChild>
                  <Link
                    to="/$company/leave/manage"
                    params={{ company: company?.code.toLowerCase() ?? '' }}
                  >
                    {t('manage.bulk.toManage')}
                  </Link>
                </Button>
              </>
            }
          />
        )}
        {types.isPending && <Skeleton className="h-40 w-full rounded-xl" aria-busy="true" />}
      </div>
    </>
  )
}
