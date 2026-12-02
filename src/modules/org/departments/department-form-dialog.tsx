import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { applyFieldErrors } from '@/api/field-errors'
import {
  getListDepartmentsQueryKey,
  useCreateDepartment,
  useUpdateDepartment,
} from '@/api/generated/endpoints/departments/departments'
import type {
  CreateDepartmentRequest,
  Department,
  UpdateDepartmentRequest,
} from '@/api/generated/model'
import { problemMessage } from '@/api/problem-message'
import { useActiveCompany } from '@/app/navigation'
import { FormField } from '@/components/form-field'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { useCan } from '@/modules/iam/permissions'
import { EmployeePickerField, type PickedEmployee } from '@/modules/people/employee-picker'
import { buildTree, flattenTree, selfAndDescendantIds } from './tree'

const FORM_ID = 'department-form'
const CODE_PATTERN = /^[A-Z0-9-]{2,20}$/
const fields = ['name', 'code', 'parentId', 'headEmployeeId'] as const

export type DepartmentFormMode =
  | { mode: 'create'; parentId: string | null }
  | { mode: 'edit'; department: Department }

interface DepartmentFormDialogProps {
  /** Closed when missing. */
  form: DepartmentFormMode | undefined
  onClose: () => void
  /** Every department (active and archived), for the parent choices. */
  departments: readonly Department[]
  onSaved: (department: Department) => void
}

/**
 * Create or edit a department (ORG-05). Changing the parent moves the department with its whole
 * branch; a department cannot move under itself or its own sub-departments, so those are not
 * offered (the API answers DEPARTMENT_PARENT_CYCLE if it happens anyway). A bottom sheet on mobile,
 * a dialog from 768px.
 */
export function DepartmentFormDialog({
  form,
  onClose,
  departments,
  onSaved,
}: DepartmentFormDialogProps) {
  const { t } = useTranslation('org')
  const { t: tc } = useTranslation()
  const queryClient = useQueryClient()
  const create = useCreateDepartment()
  const update = useUpdateDepartment()
  const editing = form?.mode === 'edit' ? form.department : undefined

  // Active departments, in tree order, without the edited branch (no cycles).
  const parentOptions = useMemo(() => {
    const blocked = editing ? selfAndDescendantIds(departments, editing.id) : new Set<string>()
    const active = departments.filter((department) => !department.archivedAt)
    return flattenTree(buildTree(active)).filter((node) => !blocked.has(node.item.id))
  }, [departments, editing])

  const schema = useMemo(
    () =>
      z.object({
        name: z
          .string()
          .trim()
          .min(1, { error: t('departments.form.required') })
          .min(2, { error: t('departments.form.nameLength') })
          .max(100, { error: t('departments.form.nameLength') }),
        code: z
          .string()
          .trim()
          .min(1, { error: t('departments.form.required') })
          .transform((value) => value.toUpperCase())
          .pipe(z.string().regex(CODE_PATTERN, { error: t('departments.form.codeInvalid') })),
        parentId: z.string(),
        headEmployeeId: z.custom<PickedEmployee | null>().optional(),
      }),
    [t],
  )

  const defaults = useMemo(
    () => ({
      name: editing?.name ?? '',
      code: editing?.code ?? '',
      parentId: editing
        ? (editing.parentId ?? '')
        : form?.mode === 'create'
          ? (form.parentId ?? '')
          : '',
    }),
    [editing, form],
  )
  const company = useActiveCompany()
  // The head is chosen from the employees (PPL-01), so it needs the employee list.
  const can = useCan()
  const canPickHead = Boolean(company && can('people.employee.read', company.id))
  const {
    control,
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting, dirtyFields },
  } = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: defaults,
  })

  useEffect(() => {
    if (form) reset(defaults)
  }, [form, defaults, reset])

  const onSubmit = handleSubmit(async (values) => {
    const parentId = values.parentId === '' ? null : values.parentId
    try {
      let saved: Department
      if (editing) {
        const changes: UpdateDepartmentRequest = {}
        if (dirtyFields.name) changes.name = values.name
        if (dirtyFields.code) changes.code = values.code
        if (dirtyFields.parentId) changes.parentId = parentId
        if (dirtyFields.headEmployeeId) changes.headEmployeeId = values.headEmployeeId?.id ?? null
        saved = await update.mutateAsync({ id: editing.id, data: changes })
        toast.success(t('departments.form.saved', { name: saved.name }))
      } else {
        const body: CreateDepartmentRequest = { name: values.name, code: values.code, parentId }
        saved = await create.mutateAsync({ data: body })
        toast.success(t('departments.form.created', { name: saved.name }))
      }
      await queryClient.invalidateQueries({ queryKey: getListDepartmentsQueryKey() })
      onSaved(saved)
      onClose()
    } catch (error) {
      if (!applyFieldErrors(tc, error, fields, setError)) toast.error(problemMessage(tc, error))
    }
  })

  return (
    <ResponsiveDialog
      open={form !== undefined}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={
        editing
          ? t('departments.form.editTitle', { name: editing.name })
          : t('departments.form.createTitle')
      }
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose}>
            {tc('actions.cancel')}
          </Button>
          <Button type="submit" form={FORM_ID} disabled={isSubmitting}>
            {isSubmitting ? tc('actions.saving') : tc('actions.save')}
          </Button>
        </>
      }
    >
      <form id={FORM_ID} noValidate onSubmit={onSubmit} className="grid gap-5">
        <FormField label={t('departments.form.name')} error={errors.name?.message} required>
          <Input autoComplete="off" maxLength={100} {...register('name')} />
        </FormField>
        <FormField
          label={t('departments.form.code')}
          description={t('departments.form.codeHint')}
          error={errors.code?.message}
          required
        >
          <Input
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            maxLength={20}
            className="font-mono uppercase"
            {...register('code')}
          />
        </FormField>
        <FormField
          label={t('departments.form.parent')}
          description={editing ? t('departments.form.parentMoveHint') : undefined}
          error={errors.parentId?.message}
        >
          <NativeSelect {...register('parentId')}>
            <NativeSelectOption value="">{t('departments.form.parentNone')}</NativeSelectOption>
            {parentOptions.map(({ item, depth }) => (
              <NativeSelectOption key={item.id} value={item.id}>
                {`${' '.repeat(Math.min(depth, 4))}${item.name} (${item.code})`}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FormField>
        {editing && canPickHead && (
          <Controller
            control={control}
            name="headEmployeeId"
            render={({ field }) => (
              <EmployeePickerField
                label={t('departments.form.head')}
                description={t('departments.form.headHint')}
                error={errors.headEmployeeId?.message}
                value={field.value ?? null}
                onChange={field.onChange}
              />
            )}
          />
        )}
      </form>
    </ResponsiveDialog>
  )
}
