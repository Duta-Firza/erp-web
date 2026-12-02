import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { applyFieldErrors } from '@/api/field-errors'
import {
  getGetGroupCompanyQueryKey,
  getListCompaniesQueryKey,
  useCreateCompany,
  useGetGroupSettings,
  useListCompanies,
  useUpdateCompany,
} from '@/api/generated/endpoints/group/group'
import { getGetMeQueryKey } from '@/api/generated/endpoints/me/me'
import {
  type Company,
  type CreateCompanyRequest,
  Timezone,
  type UpdateCompanyRequest,
} from '@/api/generated/model'
import { problemMessage } from '@/api/problem-message'
import { FormDialog } from '@/components/form-dialog'
import { FormField } from '@/components/form-field'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import { normalizeTaxId } from '@/lib/npwp'
import { useCan } from '@/modules/iam/permissions'
import { LogoField } from '@/modules/platform/files/logo-field'

const FORM_ID = 'company-form'
const CODE_PATTERN = /^[A-Z][A-Z0-9]{1,9}$/
const COLOR_PATTERN = /^#[0-9A-Fa-f]{6}$/
const fields = [
  'logoFileId',
  'code',
  'legalName',
  'displayName',
  'parentCompanyId',
  'defaultTimezone',
  'brandColor',
  'address',
  'taxId',
] as const

interface CompanyFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Edit this company; create a new one when missing. */
  company?: Company
  /** Called with the created or updated company. */
  onSaved?: (company: Company) => void
  /** The saved logo's presigned URL expired: refetch the company. */
  onLogoError?: () => void
}

function emptyToNull(value: string): string | null {
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

/**
 * Create or edit a company (ORG-02). The code is set once and shown read-only when editing. A
 * full-screen form on mobile, a dialog from 768px.
 */
export function CompanyFormDialog({
  open,
  onOpenChange,
  company,
  onSaved,
  onLogoError,
}: CompanyFormDialogProps) {
  const { t } = useTranslation('org')
  const { t: tc } = useTranslation()
  const queryClient = useQueryClient()
  const can = useCan()
  const editing = company !== undefined
  const create = useCreateCompany()
  const update = useUpdateCompany()
  const groupSettings = useGetGroupSettings({
    query: { enabled: open && !editing && can('org.group_settings.read') },
  })
  // Parent candidates: active companies, except this one.
  const parents = useListCompanies({ status: 'active', limit: 100 }, { query: { enabled: open } })
  const parentOptions = (parents.data?.data ?? []).filter(
    (candidate) => candidate.id !== company?.id,
  )

  const schema = useMemo(() => {
    const required = t('companies.form.required')
    return z.object({
      logoFileId: z.string().nullable(),
      code: editing
        ? z.string()
        : z
            .string()
            .trim()
            .min(1, { error: required })
            .transform((value) => value.toUpperCase())
            .pipe(z.string().regex(CODE_PATTERN, { error: tc('errors.COMPANY_CODE_INVALID') })),
      legalName: z
        .string()
        .trim()
        .min(1, { error: required })
        .min(2, { error: t('companies.form.legalNameLength') })
        .max(200, { error: t('companies.form.legalNameLength') }),
      displayName: z
        .string()
        .trim()
        .min(1, { error: required })
        .min(2, { error: t('companies.form.displayNameLength') })
        .max(60, { error: t('companies.form.displayNameLength') }),
      parentCompanyId: z.string(),
      defaultTimezone: z.union([z.literal(''), z.enum(Timezone)]),
      brandColor: z
        .string()
        .trim()
        .refine((value) => value === '' || COLOR_PATTERN.test(value), {
          error: t('companies.form.brandColorInvalid'),
        }),
      address: z.string().max(500, { error: t('companies.form.addressLength') }),
      taxId: z
        .string()
        .refine((value) => value.trim() === '' || /^\d{15,16}$/.test(normalizeTaxId(value)), {
          error: t('companies.form.taxIdInvalid'),
        }),
    })
  }, [t, tc, editing])

  const defaults = useMemo(
    () => ({
      logoFileId: company?.logoFileId ?? null,
      code: company?.code ?? '',
      legalName: company?.legalName ?? '',
      displayName: company?.displayName ?? '',
      parentCompanyId: company?.parentCompanyId ?? '',
      defaultTimezone: company?.defaultTimezone ?? ('' as const),
      brandColor: company?.brandColor ?? '',
      address: company?.address ?? '',
      taxId: company?.taxId ?? '',
    }),
    [company],
  )

  const {
    control,
    register,
    handleSubmit,
    reset,
    setError,
    watch,
    formState: { errors, isSubmitting, dirtyFields },
  } = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: defaults,
  })

  useEffect(() => {
    if (open) reset(defaults)
  }, [open, defaults, reset])

  const onSubmit = handleSubmit(async (values) => {
    const optional = {
      parentCompanyId: values.parentCompanyId === '' ? null : values.parentCompanyId,
      brandColor: emptyToNull(values.brandColor)?.toUpperCase() ?? null,
      address: emptyToNull(values.address),
      taxId: emptyToNull(values.taxId) === null ? null : normalizeTaxId(values.taxId),
    }
    try {
      let saved: Company
      if (company) {
        const changes: UpdateCompanyRequest = {}
        if (dirtyFields.logoFileId) changes.logoFileId = values.logoFileId
        if (dirtyFields.legalName) changes.legalName = values.legalName
        if (dirtyFields.displayName) changes.displayName = values.displayName
        if (dirtyFields.parentCompanyId) changes.parentCompanyId = optional.parentCompanyId
        if (dirtyFields.defaultTimezone && values.defaultTimezone !== '') {
          changes.defaultTimezone = values.defaultTimezone
        }
        if (dirtyFields.brandColor) changes.brandColor = optional.brandColor
        if (dirtyFields.address) changes.address = optional.address
        if (dirtyFields.taxId) changes.taxId = optional.taxId
        saved = await update.mutateAsync({ id: company.id, data: changes })
        toast.success(t('companies.form.saved'))
      } else {
        const body: CreateCompanyRequest = {
          code: values.code,
          legalName: values.legalName,
          displayName: values.displayName,
          ...optional,
          ...(values.defaultTimezone !== '' && { defaultTimezone: values.defaultTimezone }),
        }
        saved = await create.mutateAsync({ data: body })
        toast.success(t('companies.form.created', { name: saved.displayName }))
      }
      queryClient.setQueryData(getGetGroupCompanyQueryKey(saved.id), saved)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getListCompaniesQueryKey() }),
        // A super admin sees every company in /me.
        queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() }),
      ])
      onOpenChange(false)
      onSaved?.(saved)
    } catch (error) {
      if (!applyFieldErrors(tc, error, fields, setError)) toast.error(problemMessage(tc, error))
    }
  })

  const groupTimezone = groupSettings.data?.defaultTimezone

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={
        company
          ? t('companies.form.editTitle', { name: company.displayName })
          : t('companies.form.createTitle')
      }
      footer={
        <>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {tc('actions.cancel')}
          </Button>
          <Button type="submit" form={FORM_ID} disabled={isSubmitting}>
            {isSubmitting ? tc('actions.saving') : tc('actions.save')}
          </Button>
        </>
      }
    >
      <form id={FORM_ID} noValidate onSubmit={onSubmit} className="grid gap-5">
        {company ? (
          <Controller
            control={control}
            name="logoFileId"
            render={({ field }) => (
              <LogoField
                label={t('companies.form.logo')}
                name={watch('displayName') || company.displayName}
                initials={company.code.slice(0, 4)}
                purpose="company_logo"
                companyId={company.id}
                savedFileId={company.logoFileId}
                savedUrl={company.logoUrl}
                value={field.value}
                onChange={field.onChange}
                onImageError={onLogoError}
                error={errors.logoFileId?.message}
              />
            )}
          />
        ) : (
          <p className="text-sm text-muted-foreground">{t('companies.form.logoLater')}</p>
        )}
        {company ? (
          <div className="grid gap-1">
            <p className="text-sm font-medium">{t('companies.form.code')}</p>
            <p className="font-mono text-base">{company.code}</p>
            <p className="text-sm text-muted-foreground">{t('companies.form.codeFixed')}</p>
          </div>
        ) : (
          <FormField
            label={t('companies.form.code')}
            description={t('companies.form.codeHint')}
            error={errors.code?.message}
            required
          >
            <Input
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              maxLength={10}
              className="font-mono uppercase"
              {...register('code')}
            />
          </FormField>
        )}
        <FormField
          label={t('companies.form.legalName')}
          description={t('companies.form.legalNameHint')}
          error={errors.legalName?.message}
          required
        >
          <Input autoComplete="organization" maxLength={200} {...register('legalName')} />
        </FormField>
        <FormField
          label={t('companies.form.displayName')}
          description={t('companies.form.displayNameHint')}
          error={errors.displayName?.message}
          required
        >
          <Input autoComplete="off" maxLength={60} {...register('displayName')} />
        </FormField>
        <FormField
          label={t('companies.form.parent')}
          description={t('companies.form.parentHint')}
          error={errors.parentCompanyId?.message}
        >
          <NativeSelect {...register('parentCompanyId')}>
            <NativeSelectOption value="">{t('companies.form.parentNone')}</NativeSelectOption>
            {/* Keep an archived current parent selectable, so editing does not drop it. */}
            {company?.parent && company.parent.status === 'archived' && (
              <NativeSelectOption value={company.parent.id}>
                {t('companies.parentArchived', {
                  name: `${company.parent.code} · ${company.parent.displayName}`,
                })}
              </NativeSelectOption>
            )}
            {parentOptions.map((candidate) => (
              <NativeSelectOption key={candidate.id} value={candidate.id}>
                {candidate.code} · {candidate.displayName}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FormField>
        <FormField
          label={t('companies.form.timezone')}
          error={errors.defaultTimezone?.message}
          required={editing}
        >
          <NativeSelect {...register('defaultTimezone')}>
            {!editing && (
              <NativeSelectOption value="">
                {groupTimezone
                  ? `${t('companies.form.timezoneGroupDefault')}: ${tc(`timezones.${groupTimezone}`)}`
                  : t('companies.form.timezoneGroupDefault')}
              </NativeSelectOption>
            )}
            {Object.values(Timezone).map((zone) => (
              <NativeSelectOption key={zone} value={zone}>
                {tc(`timezones.${zone}`)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FormField>
        <FormField
          label={t('companies.form.brandColor')}
          description={t('companies.form.brandColorHint')}
          error={errors.brandColor?.message}
        >
          <Input
            autoComplete="off"
            spellCheck={false}
            placeholder="#16A34A"
            maxLength={7}
            className="font-mono"
            {...register('brandColor')}
          />
        </FormField>
        <FormField
          label={t('companies.form.taxId')}
          description={t('companies.form.taxIdHint')}
          error={errors.taxId?.message}
        >
          <Input inputMode="numeric" autoComplete="off" maxLength={32} {...register('taxId')} />
        </FormField>
        <FormField label={t('companies.form.address')} error={errors.address?.message}>
          <Textarea maxLength={500} rows={3} {...register('address')} />
        </FormField>
      </form>
    </FormDialog>
  )
}
