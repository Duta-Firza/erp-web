import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { applyFieldErrors } from '@/api/field-errors'
import {
  getListJobLevelsQueryKey,
  useArchiveJobLevel,
  useCreateJobLevel,
  useRestoreJobLevel,
  useUpdateJobLevel,
} from '@/api/generated/endpoints/job-levels/job-levels'
import { getListPositionsQueryKey } from '@/api/generated/endpoints/positions/positions'
import type { JobLevel, UpdateJobLevelRequest } from '@/api/generated/model'
import { isApiProblem, problemNumber } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import { FormField } from '@/components/form-field'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ArchiveActions, InUseNotice } from './archive-actions'

const FORM_ID = 'job-level-form'
const fields = ['name', 'rank'] as const
export const RANK_MIN = 1
export const RANK_MAX = 99

interface JobLevelFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  jobLevel?: JobLevel
  readOnly: boolean
}

/** Create, edit, archive or restore a job level (ORG-06). */
export function JobLevelFormDialog({
  open,
  onOpenChange,
  jobLevel,
  readOnly,
}: JobLevelFormDialogProps) {
  const { t } = useTranslation('org')
  const { t: tc } = useTranslation()
  const queryClient = useQueryClient()
  const create = useCreateJobLevel()
  const update = useUpdateJobLevel()
  const archive = useArchiveJobLevel()
  const restore = useRestoreJobLevel()
  const [inUse, setInUse] = useState<string>()

  const schema = useMemo(
    () =>
      z.object({
        name: z
          .string()
          .trim()
          .min(1, { error: t('masterData.required') })
          .min(2, { error: t('jobLevels.form.nameLength') })
          .max(100, { error: t('jobLevels.form.nameLength') }),
        rank: z
          .string()
          .transform((value) => Number(value.trim()))
          .refine((value) => Number.isInteger(value) && value >= RANK_MIN && value <= RANK_MAX, {
            error: t('jobLevels.form.rankInvalid', { min: RANK_MIN, max: RANK_MAX }),
          }),
      }),
    [t],
  )
  const defaults = useMemo(
    () => ({ name: jobLevel?.name ?? '', rank: jobLevel ? String(jobLevel.rank) : '' }),
    [jobLevel],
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

  // Positions show their level: refresh both lists.
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: getListJobLevelsQueryKey() }),
      queryClient.invalidateQueries({ queryKey: getListPositionsQueryKey() }),
    ])

  const onSubmit = handleSubmit(async (values) => {
    try {
      if (jobLevel) {
        const changes: UpdateJobLevelRequest = {}
        if (dirtyFields.name) changes.name = values.name
        if (dirtyFields.rank) changes.rank = values.rank
        await update.mutateAsync({ id: jobLevel.id, data: changes })
        toast.success(t('masterData.saved', { name: values.name }))
      } else {
        await create.mutateAsync({ data: { name: values.name, rank: values.rank } })
        toast.success(t('masterData.created', { name: values.name }))
      }
      await refresh()
      onOpenChange(false)
    } catch (error) {
      if (!applyFieldErrors(tc, error, fields, setError)) toast.error(problemMessage(tc, error))
    }
  })

  const toggleArchive = async (action: 'archive' | 'restore') => {
    if (!jobLevel) return
    setInUse(undefined)
    try {
      if (action === 'archive') {
        await archive.mutateAsync({ id: jobLevel.id })
        toast.success(t('masterData.archived', { name: jobLevel.name }))
      } else {
        await restore.mutateAsync({ id: jobLevel.id })
        toast.success(t('masterData.restored', { name: jobLevel.name }))
      }
      await refresh()
      onOpenChange(false)
    } catch (error) {
      if (isApiProblem(error) && error.code === 'JOB_LEVEL_IN_USE') {
        setInUse(t('jobLevels.inUse', { count: problemNumber(error, 'activeEmployees') }))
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
          ? (jobLevel?.name ?? '')
          : jobLevel
            ? t('jobLevels.form.editTitle', { name: jobLevel.name })
            : t('jobLevels.form.createTitle')
      }
      footer={
        readOnly ? (
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {tc('actions.close')}
          </Button>
        ) : (
          <>
            {jobLevel && (
              <ArchiveActions
                archived={Boolean(jobLevel.archivedAt)}
                busy={busy}
                confirmTitle={t('masterData.archiveTitle', { name: jobLevel.name })}
                confirmDescription={t('jobLevels.archiveDescription')}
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
          <FormField label={t('jobLevels.form.name')} error={errors.name?.message} required>
            <Input autoComplete="off" maxLength={100} {...register('name')} />
          </FormField>
          <FormField
            label={t('jobLevels.form.rank')}
            description={t('jobLevels.form.rankHint', { min: RANK_MIN, max: RANK_MAX })}
            error={errors.rank?.message}
            required
          >
            <Input
              type="number"
              inputMode="numeric"
              min={RANK_MIN}
              max={RANK_MAX}
              step={1}
              className="tabular-nums"
              {...register('rank')}
            />
          </FormField>
        </fieldset>
      </form>
    </ResponsiveDialog>
  )
}
