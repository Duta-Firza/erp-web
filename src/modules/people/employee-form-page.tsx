import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import {
  ArrowLeftIcon,
  InfoIcon,
  LoaderCircleIcon,
  LockIcon,
  PlusIcon,
  Trash2Icon,
  UserCheckIcon,
} from 'lucide-react'
import { useEffect, useId, useMemo, useState } from 'react'
import { Controller, useFieldArray, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { applyFieldErrors } from '@/api/field-errors'
import { useListDepartments } from '@/api/generated/endpoints/departments/departments'
import {
  getGetEmployeeQueryKey,
  getListEmployeesQueryKey,
  useCreateEmployee,
  useGetEmployee,
  useUpdateEmployee,
} from '@/api/generated/endpoints/employees/employees'
import { useListPositions } from '@/api/generated/endpoints/positions/positions'
import { useListWorkLocations } from '@/api/generated/endpoints/work-locations/work-locations'
import {
  type CreateEmployeeRequest,
  type Employee,
  EmploymentType,
  type UpdateEmployeeRequest,
  WorkArrangement,
} from '@/api/generated/model'
import { problemMessage } from '@/api/problem-message'
import { useActiveCompany } from '@/app/navigation'
import { FormField } from '@/components/form-field'
import { PageHeader } from '@/components/page-header'
import { NoAccessState, QueryStates } from '@/components/query-states'
import { StickyActionBar } from '@/components/sticky-action-bar'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Skeleton } from '@/components/ui/skeleton'
import { mediaQueries } from '@/lib/media'
import { useMediaQuery } from '@/lib/use-media-query'
import { useCan } from '@/modules/iam/permissions'
import { buildTree, flattenTree } from '@/modules/org/departments/tree'
import { isDay, todayIn, useCompanyTimezone } from './dates'
import { EmployeePickerField, type PickedEmployee } from './employee-picker'
import { emailLookupKey, useEmailLookup } from './use-email-lookup'

const FORM_ID = 'employee-form'
const CONTRACT_TYPES: readonly EmploymentType[] = ['contract', 'probation', 'intern']
const fields = [
  'email',
  'fullName',
  'phone',
  'employeeNo',
  'employmentType',
  'workArrangement',
  'joinDate',
  'contractEndDate',
  'departmentId',
  'managerEmployeeId',
  'workLocationId',
] as const

/** Create (no `employeeId`) or edit an employee (PPL-01): a full-screen page with sections. */
export function EmployeeFormPage({ employeeId }: { employeeId?: string }) {
  const { t } = useTranslation('people')
  const company = useActiveCompany()
  const can = useCan()
  const title = employeeId ? t('detail.edit') : t('form.createTitle')
  if (!company || !can('people.employee.manage', company.id)) {
    return (
      <>
        <PageHeader title={title} />
        <NoAccessState />
      </>
    )
  }
  if (!employeeId) return <EmployeeForm code={company.code.toLowerCase()} />
  return <EditLoader employeeId={employeeId} code={company.code.toLowerCase()} />
}

function EditLoader({ employeeId, code }: { employeeId: string; code: string }) {
  const { t } = useTranslation('people')
  const employee = useGetEmployee(employeeId)
  if (employee.data) return <EmployeeForm code={code} employee={employee.data} />
  return (
    <>
      <PageHeader title={t('detail.edit')} />
      <QueryStates query={employee} loading={<Skeleton className="h-96 w-full rounded-xl" />}>
        {null}
      </QueryStates>
    </>
  )
}

function emptyToNull(value: string): string | null {
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

interface EmployeeFormProps {
  code: string
  employee?: Employee
}

function EmployeeForm({ code, employee }: EmployeeFormProps) {
  const { t } = useTranslation('people')
  const { t: tc } = useTranslation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const timezone = useCompanyTimezone()
  const create = useCreateEmployee()
  const update = useUpdateEmployee()
  const ids = {
    person: useId(),
    employment: useId(),
    placement: useId(),
    positions: useId(),
  }
  const editing = employee !== undefined
  const personLocked = editing && !employee.personDataEditable

  const departments = useListDepartments({})
  const departmentOptions = flattenTree(buildTree(departments.data?.data ?? []))
  const locations = useListWorkLocations({ limit: 100 })
  const positions = useListPositions({ limit: 100 }, { query: { enabled: !editing } })

  // The email lookup (create only) needs the typed email, which lives in the form below; a state
  // mirror lets the schema know whether the person fields count.
  const [emailValue, setEmailValue] = useState(employee?.person.email ?? '')
  const lookup = useEmailLookup(emailValue, { enabled: !editing })
  const linkedName =
    lookup.result?.status === 'existing_account' ? lookup.result.fullName : undefined
  const linking = lookup.result?.status === 'existing_account'
  const alreadyActive =
    lookup.result?.status === 'already_active'
      ? t('form.alreadyActive', { name: lookup.result.fullName ?? emailValue.trim() })
      : undefined

  const schema = useMemo(() => {
    const required = t('form.required')
    const optionalDay = z
      .string()
      .refine((value) => value === '' || isDay(value), { error: t('form.dateInvalid') })
    return z
      .object({
        email: z
          .string()
          .trim()
          .min(1, { error: required })
          .pipe(z.email({ error: t('form.emailInvalid') })),
        // Linking an existing account ignores the name and phone sent (the account's are kept).
        fullName: linking
          ? z.string()
          : z
              .string()
              .trim()
              .min(1, { error: required })
              .min(2, { error: t('form.fullNameLength') })
              .max(200, { error: t('form.fullNameLength') }),
        phone: linking
          ? z.string()
          : z
              .string()
              .trim()
              .refine((value) => value === '' || /^\+?[0-9 ()-]{6,20}$/.test(value), {
                error: t('form.phoneInvalid'),
              }),
        employeeNo: z
          .string()
          .trim()
          .min(1, { error: required })
          .max(30, { error: t('form.employeeNoLength') }),
        employmentType: z.enum(EmploymentType),
        workArrangement: z.enum(WorkArrangement),
        joinDate: z
          .string()
          .min(1, { error: required })
          .refine(isDay, { error: t('form.dateInvalid') }),
        contractEndDate: optionalDay,
        departmentId: z.string(),
        manager: z.custom<PickedEmployee | null>().optional(),
        workLocationId: z.string(),
        positions: z.array(z.object({ positionId: z.string(), isPrimary: z.boolean() })),
      })
      .refine(
        (values) =>
          values.contractEndDate === '' ||
          !isDay(values.joinDate) ||
          values.contractEndDate >= values.joinDate,
        { error: t('form.contractEndBeforeJoin'), path: ['contractEndDate'] },
      )
  }, [t, linking])

  const defaults = useMemo(
    () => ({
      email: employee?.person.email ?? '',
      fullName: employee?.person.fullName ?? '',
      phone: employee?.person.phone ?? '',
      employeeNo: employee?.employeeNo ?? '',
      employmentType: employee?.employmentType ?? ('permanent' as const),
      workArrangement: employee?.workArrangement ?? ('office' as const),
      joinDate: employee?.joinDate ?? todayIn(timezone),
      contractEndDate: employee?.contractEndDate ?? '',
      departmentId: employee?.departmentId ?? '',
      manager: employee?.manager
        ? {
            id: employee.manager.id,
            fullName: employee.manager.fullName,
            employeeNo: employee.manager.employeeNo,
          }
        : null,
      workLocationId: employee?.workLocationId ?? '',
      positions: [] as { positionId: string; isPrimary: boolean }[],
    }),
    [employee, timezone],
  )

  const {
    control,
    register,
    handleSubmit,
    reset,
    setError,
    setValue,
    watch,
    formState: { errors, isSubmitting, dirtyFields },
  } = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: defaults,
  })
  const positionRows = useFieldArray({ control, name: 'positions' })
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset only when the record changes
  useEffect(() => {
    reset(defaults)
  }, [employee])

  const employmentType = watch('employmentType')
  const showContractEnd = CONTRACT_TYPES.includes(employmentType) || watch('contractEndDate') !== ''

  const onSubmit = handleSubmit(async (values) => {
    if (alreadyActive) {
      setError('email', { message: alreadyActive }, { shouldFocus: true })
      return
    }
    const departmentId = emptyToNull(values.departmentId)
    const workLocationId = emptyToNull(values.workLocationId)
    const contractEndDate = emptyToNull(values.contractEndDate)
    try {
      if (employee) {
        const changes: UpdateEmployeeRequest = {}
        if (!personLocked && dirtyFields.fullName) changes.fullName = values.fullName
        if (!personLocked && dirtyFields.phone) changes.phone = emptyToNull(values.phone)
        if (dirtyFields.employeeNo) changes.employeeNo = values.employeeNo
        if (dirtyFields.employmentType) changes.employmentType = values.employmentType
        if (dirtyFields.workArrangement) changes.workArrangement = values.workArrangement
        if (dirtyFields.joinDate) changes.joinDate = values.joinDate
        if (dirtyFields.contractEndDate) changes.contractEndDate = contractEndDate
        if (dirtyFields.departmentId) changes.departmentId = departmentId
        if (dirtyFields.manager) changes.managerEmployeeId = values.manager?.id ?? null
        if (dirtyFields.workLocationId) changes.workLocationId = workLocationId
        const saved = await update.mutateAsync({ id: employee.id, data: changes })
        queryClient.setQueryData(getGetEmployeeQueryKey(saved.id), saved)
        toast.success(t('form.saved', { name: saved.person.fullName }))
        await queryClient.invalidateQueries({ queryKey: getListEmployeesQueryKey() })
        await navigate({
          to: '/$company/people/$employeeId',
          params: { company: code, employeeId: saved.id },
        })
        return
      }
      const body: CreateEmployeeRequest = {
        email: values.email,
        // Ignored by the API when it links an existing account; send the account's own name.
        fullName: linking ? (linkedName ?? values.fullName) : values.fullName,
        phone: linking ? null : emptyToNull(values.phone),
        employeeNo: values.employeeNo,
        employmentType: values.employmentType,
        workArrangement: values.workArrangement,
        joinDate: values.joinDate,
        contractEndDate,
        departmentId,
        managerEmployeeId: values.manager?.id ?? null,
        workLocationId,
        positions: values.positions
          .filter((row) => row.positionId !== '')
          .map((row) => ({ positionId: row.positionId, isPrimary: row.isPrimary })),
      }
      const created = await create.mutateAsync({ data: body })
      if (created.linkedExistingAccount) {
        toast.info(t('form.linkedTitle'), {
          description: t('form.linked', { email: created.person.email }),
          duration: 10_000,
        })
      } else {
        toast.success(t('form.created', { name: created.person.fullName }))
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getListEmployeesQueryKey() }),
        // The email now has an active employment here.
        queryClient.invalidateQueries({ queryKey: emailLookupKey }),
      ])
      await navigate({
        to: '/$company/people/$employeeId',
        params: { company: code, employeeId: created.id },
      })
    } catch (error) {
      if (
        !applyFieldErrors(tc, error, fields, (field, problem) => {
          if (field === 'managerEmployeeId') setError('manager', problem)
          else setError(field, problem)
        })
      ) {
        toast.error(problemMessage(tc, error))
      }
    }
  })

  const title = employee
    ? t('form.editTitle', { name: employee.person.fullName })
    : t('form.createTitle')
  const saveButton = (
    <Button type="submit" form={FORM_ID} disabled={isSubmitting}>
      {isSubmitting ? tc('actions.saving') : tc('actions.save')}
    </Button>
  )
  const backTo = employee
    ? ({
        to: '/$company/people/$employeeId',
        params: { company: code, employeeId: employee.id },
      } as const)
    : ({ to: '/$company/people', params: { company: code } } as const)
  const sections = [
    { id: ids.person, label: t('form.sections.person') },
    { id: ids.employment, label: t('form.sections.employment') },
    { id: ids.placement, label: t('form.sections.placement') },
    ...(editing ? [] : [{ id: ids.positions, label: t('form.sections.positions') }]),
  ]
  const positionOptions = positions.data?.data ?? []

  return (
    <>
      <Button variant="ghost" className="-ml-3 mb-2 text-muted-foreground" asChild>
        <Link {...backTo}>
          <ArrowLeftIcon aria-hidden="true" />
          {employee ? employee.person.fullName : t('detail.back')}
        </Link>
      </Button>
      <PageHeader title={title} actions={isDesktop ? saveButton : undefined} />
      <div className="grid gap-8 lg:grid-cols-[12rem_minmax(0,1fr)]">
        <nav aria-label={t('form.sectionNav')} className="hidden lg:block">
          <ul className="sticky top-(--sticky-top) grid gap-1">
            {sections.map((section) => (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  onClick={(event) => {
                    event.preventDefault()
                    document.getElementById(section.id)?.scrollIntoView({ block: 'start' })
                  }}
                  className="flex h-10 items-center rounded-md px-3 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                >
                  {section.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <form id={FORM_ID} noValidate onSubmit={onSubmit} className="grid max-w-2xl min-w-0 gap-8">
          <section aria-labelledby={ids.person} className="grid gap-3">
            <h2 id={ids.person} className="scroll-mt-8 text-base font-semibold">
              {t('form.sections.person')}
            </h2>
            <Card>
              <CardContent className="grid gap-5">
                {personLocked && (
                  <p className="flex items-start gap-2 rounded-lg bg-info/12 px-3 py-2.5 text-sm font-medium text-info">
                    <LockIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    {t('form.personLocked')}
                  </p>
                )}
                <div className="grid gap-3">
                  <FormField
                    label={t('form.email')}
                    description={editing ? t('form.emailFixed') : t('form.emailHint')}
                    error={errors.email?.message ?? alreadyActive}
                    required
                  >
                    <Input
                      type="email"
                      inputMode="email"
                      autoComplete="off"
                      spellCheck={false}
                      readOnly={editing}
                      {...register('email', {
                        onChange: (event: { target: { value: string } }) =>
                          setEmailValue(event.target.value),
                        onBlur: lookup.flush,
                      })}
                    />
                  </FormField>
                  {/* Announces the lookup's outcome; empty for a new email. */}
                  <div aria-live="polite" className="empty:hidden">
                    {lookup.checking && !lookup.result && (
                      <p className="flex items-center gap-2 text-sm text-muted-foreground">
                        <LoaderCircleIcon
                          className="size-4 shrink-0 animate-spin motion-reduce:animate-none"
                          aria-hidden="true"
                        />
                        {t('form.lookupChecking')}
                      </p>
                    )}
                    {linking && (
                      <div className="grid gap-1 rounded-lg bg-info/12 px-3 py-2.5 text-sm text-info">
                        <p className="flex items-start gap-2 font-semibold">
                          <UserCheckIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                          <span className="min-w-0 break-words">
                            {t('form.linkedTitleWithName', { name: linkedName ?? '' })}
                          </span>
                        </p>
                        <p className="pl-6 font-medium">{t('form.linkedHint')}</p>
                      </div>
                    )}
                  </div>
                </div>
                <FormField
                  label={t('form.fullName')}
                  description={linking ? t('form.linkedField') : undefined}
                  error={linking ? undefined : errors.fullName?.message}
                  required={!linking}
                >
                  {linking ? (
                    <Input value={linkedName ?? ''} disabled readOnly />
                  ) : (
                    <Input
                      autoComplete="off"
                      maxLength={200}
                      disabled={personLocked}
                      {...register('fullName')}
                    />
                  )}
                </FormField>
                <FormField
                  label={t('form.phone')}
                  description={linking ? t('form.linkedField') : t('form.phoneHint')}
                  error={linking ? undefined : errors.phone?.message}
                >
                  {linking ? (
                    <Input
                      type="tel"
                      value=""
                      placeholder={t('form.linkedPlaceholder')}
                      disabled
                      readOnly
                    />
                  ) : (
                    <Input
                      type="tel"
                      inputMode="tel"
                      autoComplete="off"
                      maxLength={20}
                      disabled={personLocked}
                      {...register('phone')}
                    />
                  )}
                </FormField>
              </CardContent>
            </Card>
          </section>

          <section aria-labelledby={ids.employment} className="grid gap-3">
            <h2 id={ids.employment} className="scroll-mt-8 text-base font-semibold">
              {t('form.sections.employment')}
            </h2>
            <Card>
              <CardContent className="grid gap-5">
                <FormField
                  label={t('form.employeeNo')}
                  description={t('form.employeeNoHint')}
                  error={errors.employeeNo?.message}
                  required
                >
                  <Input
                    autoComplete="off"
                    spellCheck={false}
                    maxLength={30}
                    {...register('employeeNo')}
                  />
                </FormField>
                <div className="grid gap-5 sm:grid-cols-2">
                  <FormField
                    label={t('form.employmentType')}
                    error={errors.employmentType?.message}
                    required
                  >
                    <NativeSelect {...register('employmentType')}>
                      {Object.values(EmploymentType).map((type) => (
                        <NativeSelectOption key={type} value={type}>
                          {t(`employmentType.${type}`)}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </FormField>
                  <FormField
                    label={t('form.workArrangement')}
                    error={errors.workArrangement?.message}
                    required
                  >
                    <NativeSelect {...register('workArrangement')}>
                      {Object.values(WorkArrangement).map((arrangement) => (
                        <NativeSelectOption key={arrangement} value={arrangement}>
                          {t(`workArrangement.${arrangement}`)}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </FormField>
                </div>
                <div className="grid gap-5 sm:grid-cols-2">
                  <FormField label={t('form.joinDate')} error={errors.joinDate?.message} required>
                    <Input type="date" {...register('joinDate')} />
                  </FormField>
                  {showContractEnd && (
                    <FormField
                      label={t('form.contractEndDate')}
                      description={t('form.contractEndDateHint')}
                      error={errors.contractEndDate?.message}
                    >
                      <Input type="date" {...register('contractEndDate')} />
                    </FormField>
                  )}
                </div>
              </CardContent>
            </Card>
          </section>

          <section aria-labelledby={ids.placement} className="grid gap-3">
            <h2 id={ids.placement} className="scroll-mt-8 text-base font-semibold">
              {t('form.sections.placement')}
            </h2>
            <Card>
              <CardContent className="grid gap-5">
                <FormField label={t('form.department')} error={errors.departmentId?.message}>
                  <NativeSelect {...register('departmentId')}>
                    <NativeSelectOption value="">{t('form.noDepartment')}</NativeSelectOption>
                    {employee?.department?.archived && (
                      <NativeSelectOption value={employee.department.id}>
                        {employee.department.name}
                      </NativeSelectOption>
                    )}
                    {departmentOptions.map(({ item, depth }) => (
                      <NativeSelectOption key={item.id} value={item.id}>
                        {`${' '.repeat(Math.min(depth, 4))}${item.name} (${item.code})`}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </FormField>
                <Controller
                  control={control}
                  name="manager"
                  render={({ field }) => (
                    <EmployeePickerField
                      label={t('form.manager')}
                      description={t('form.managerHint')}
                      error={errors.manager?.message}
                      value={field.value ?? null}
                      onChange={field.onChange}
                      excludeIds={employee ? [employee.id] : []}
                    />
                  )}
                />
                <FormField
                  label={t('form.workLocation')}
                  description={t('form.workLocationHint')}
                  error={errors.workLocationId?.message}
                >
                  <NativeSelect {...register('workLocationId')}>
                    <NativeSelectOption value="">{t('form.noWorkLocation')}</NativeSelectOption>
                    {employee?.workLocation?.archived && (
                      <NativeSelectOption value={employee.workLocation.id}>
                        {employee.workLocation.name}
                      </NativeSelectOption>
                    )}
                    {(locations.data?.data ?? []).map((location) => (
                      <NativeSelectOption key={location.id} value={location.id}>
                        {`${location.name} (${location.code})`}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </FormField>
              </CardContent>
            </Card>
          </section>

          {!editing && (
            <section aria-labelledby={ids.positions} className="grid gap-3">
              <h2 id={ids.positions} className="scroll-mt-8 text-base font-semibold">
                {t('form.sections.positions')}
              </h2>
              <Card>
                <CardContent className="grid gap-4">
                  <p className="flex items-start gap-2 text-sm text-muted-foreground">
                    <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    {t('form.positionsHint')}
                  </p>
                  {positionRows.fields.map((row, index) => (
                    <div key={row.id} className="grid gap-3 rounded-lg border p-3">
                      <FormField label={`${t('form.position')} ${index + 1}`}>
                        <NativeSelect {...register(`positions.${index}.positionId`)}>
                          <NativeSelectOption value="">
                            {t('form.choosePosition')}
                          </NativeSelectOption>
                          {positionOptions.map((position) => (
                            <NativeSelectOption key={position.id} value={position.id}>
                              {`${position.title} (${position.code})`}
                            </NativeSelectOption>
                          ))}
                        </NativeSelect>
                      </FormField>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Controller
                          control={control}
                          name={`positions.${index}.isPrimary`}
                          render={({ field }) => (
                            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium">
                              <input
                                type="checkbox"
                                className="size-5 accent-primary"
                                checked={field.value}
                                onChange={(event) => {
                                  // One primary position: picking one clears the others.
                                  if (event.target.checked) {
                                    positionRows.fields.forEach((_other, otherIndex) => {
                                      if (otherIndex !== index) {
                                        setValue(`positions.${otherIndex}.isPrimary`, false)
                                      }
                                    })
                                  }
                                  field.onChange(event.target.checked)
                                }}
                              />
                              {t('form.primary')}
                            </label>
                          )}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          className="text-destructive"
                          onClick={() => positionRows.remove(index)}
                        >
                          <Trash2Icon aria-hidden="true" />
                          {t('form.removePosition', {
                            name: `${t('form.position')} ${index + 1}`,
                          })}
                        </Button>
                      </div>
                    </div>
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    className="sm:justify-self-start"
                    onClick={() =>
                      positionRows.append({
                        positionId: '',
                        isPrimary: positionRows.fields.length === 0,
                      })
                    }
                  >
                    <PlusIcon aria-hidden="true" />
                    {t('form.addPosition')}
                  </Button>
                </CardContent>
              </Card>
            </section>
          )}
          {!isDesktop && <StickyActionBar>{saveButton}</StickyActionBar>}
        </form>
      </div>
    </>
  )
}
