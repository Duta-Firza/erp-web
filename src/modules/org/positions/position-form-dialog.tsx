import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { applyFieldErrors } from '@/api/field-errors'
import { useListDepartments } from '@/api/generated/endpoints/departments/departments'
import { useListJobLevels } from '@/api/generated/endpoints/job-levels/job-levels'
import {
  getListPositionsQueryKey,
  useArchivePosition,
  useCreatePosition,
  useRestorePosition,
  useUpdatePosition,
} from '@/api/generated/endpoints/positions/positions'
import type { CreatePositionRequest, Position, UpdatePositionRequest } from '@/api/generated/model'
import { isApiProblem, problemNumber } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import { FormField } from '@/components/form-field'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { buildTree, flattenTree } from '../departments/tree'
import { ArchiveActions, InUseNotice } from './archive-actions'

const FORM_ID = 'position-form'
const CODE_PATTERN = /^[A-Z0-9-]{2,20}$/
const fields = ['title', 'code', 'departmentId', 'jobLevelId'] as const

interface PositionFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Edit (or view) this position; create one when missing. */
  position?: Position
  readOnly: boolean
}

/** Create, edit, archive or restore a position (ORG-06). Bottom sheet on mobile, dialog from 768px. */
export function PositionFormDialog({
  open,
  onOpenChange,
  position,
  readOnly,
}: PositionFormDialogProps) {
  const { t } = useTranslation('org')
  const { t: tc } = useTranslation()
  const queryClient = useQueryClient()
  const create = useCreatePosition()
  const update = useUpdatePosition()
  const archive = useArchivePosition()
  const restore = useRestorePosition()
  const [inUse, setInUse] = useState<string>()
  const departments = useListDepartments({}, { query: { enabled: open } })
  const levels = useListJobLevels({}, { query: { enabled: open } })
  const departmentOptions = flattenTree(buildTree(departments.data?.data ?? []))
  const levelOptions = levels.data?.data ?? []

  const schema = useMemo(
    () =>
      z.object({
        title: z
          .string()
          .trim()
          .min(1, { error: t('masterData.required') })
          .min(2, { error: t('positions.form.titleLength') })
          .max(100, { error: t('positions.form.titleLength') }),
        code: z
          .string()
          .trim()
          .min(1, { error: t('masterData.required') })
          .transform((value) => value.toUpperCase())
          .pipe(z.string().regex(CODE_PATTERN, { error: t('masterData.codeInvalid') })),
        departmentId: z.string(),
        jobLevelId: z.string(),
      }),
    [t],
  )
  const defaults = useMemo(
    () => ({
      title: position?.title ?? '',
      code: position?.code ?? '',
      departmentId: position?.departmentId ?? '',
      jobLevelId: position?.jobLevelId ?? '',
    }),
    [position],
  )
  const {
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
    if (open) {
      reset(defaults)
      setInUse(undefined)
    }
  }, [open, defaults, reset])

  const refresh = () => queryClient.invalidateQueries({ queryKey: getListPositionsQueryKey() })

  const onSubmit = handleSubmit(async (values) => {
    const departmentId = values.departmentId === '' ? null : values.departmentId
    const jobLevelId = values.jobLevelId === '' ? null : values.jobLevelId
    try {
      if (position) {
        const changes: UpdatePositionRequest = {}
        if (dirtyFields.title) changes.title = values.title
        if (dirtyFields.code) changes.code = values.code
        if (dirtyFields.departmentId) changes.departmentId = departmentId
        if (dirtyFields.jobLevelId) changes.jobLevelId = jobLevelId
        await update.mutateAsync({ id: position.id, data: changes })
        toast.success(t('masterData.saved', { name: values.title }))
      } else {
        const body: CreatePositionRequest = {
          title: values.title,
          code: values.code,
          departmentId,
          jobLevelId,
        }
        await create.mutateAsync({ data: body })
        toast.success(t('masterData.created', { name: values.title }))
      }
      await refresh()
      onOpenChange(false)
    } catch (error) {
      if (!applyFieldErrors(tc, error, fields, setError)) toast.error(problemMessage(tc, error))
    }
  })

  const toggleArchive = async (action: 'archive' | 'restore') => {
    if (!position) return
    setInUse(undefined)
    try {
      if (action === 'archive') {
        await archive.mutateAsync({ id: position.id })
        toast.success(t('masterData.archived', { name: position.title }))
      } else {
        await restore.mutateAsync({ id: position.id })
        toast.success(t('masterData.restored', { name: position.title }))
      }
      await refresh()
      onOpenChange(false)
    } catch (error) {
      if (isApiProblem(error) && error.code === 'POSITION_IN_USE') {
        setInUse(t('positions.inUse', { count: problemNumber(error, 'activeEmployees') }))
      } else {
        toast.error(problemMessage(tc, error))
      }
    }
  }

  const busy = isSubmitting || archive.isPending || restore.isPending
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={
        readOnly
          ? (position?.title ?? '')
          : position
            ? t('positions.form.editTitle', { name: position.title })
            : t('positions.form.createTitle')
      }
      footer={
        readOnly ? (
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {tc('actions.close')}
          </Button>
        ) : (
          <>
            {position && (
              <ArchiveActions
                archived={Boolean(position.archivedAt)}
                busy={busy}
                confirmTitle={t('masterData.archiveTitle', { name: position.title })}
                confirmDescription={t('positions.archiveDescription')}
                onArchive={() => void toggleArchive('archive')}
                onRestore={() => void toggleArchive('restore')}
              />
            )}
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {tc('actions.cancel')}
            </Button>
            <Button type="submit" form={FORM_ID} disabled={busy}>
              {isSubmitting ? tc('actions.saving') : tc('actions.save')}
            </Button>
          </>
        )
      }
    >
      <form id={FORM_ID} noValidate onSubmit={onSubmit} className="grid gap-5">
        <InUseNotice message={inUse} />
        <fieldset disabled={readOnly} className="grid min-w-0 gap-5">
          <FormField label={t('positions.form.title')} error={errors.title?.message} required>
            <Input autoComplete="off" maxLength={100} {...register('title')} />
          </FormField>
          <FormField
            label={t('masterData.code')}
            description={t('masterData.codeHint')}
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
            label={t('positions.form.department')}
            description={t('positions.form.departmentHint')}
            error={errors.departmentId?.message}
          >
            <NativeSelect {...register('departmentId')}>
              <NativeSelectOption value="">{t('positions.form.noDepartment')}</NativeSelectOption>
              {/* Keep an archived current department selectable, so editing does not drop it. */}
              {position?.department?.archived && (
                <NativeSelectOption value={position.department.id}>
                  {t('masterData.archivedOption', { name: position.department.name })}
                </NativeSelectOption>
              )}
              {departmentOptions.map(({ item, depth }) => (
                <NativeSelectOption key={item.id} value={item.id}>
                  {`${' '.repeat(Math.min(depth, 4))}${item.name} (${item.code})`}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </FormField>
          <FormField
            label={t('positions.form.jobLevel')}
            description={t('positions.form.jobLevelHint')}
            error={errors.jobLevelId?.message}
          >
            <NativeSelect {...register('jobLevelId')}>
              <NativeSelectOption value="">{t('positions.form.noJobLevel')}</NativeSelectOption>
              {position?.jobLevel?.archived && (
                <NativeSelectOption value={position.jobLevel.id}>
                  {t('masterData.archivedOption', { name: position.jobLevel.name })}
                </NativeSelectOption>
              )}
              {levelOptions.map((level) => (
                <NativeSelectOption key={level.id} value={level.id}>
                  {t('jobLevels.option', { name: level.name, rank: level.rank })}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </FormField>
        </fieldset>
      </form>
    </ResponsiveDialog>
  )
}
