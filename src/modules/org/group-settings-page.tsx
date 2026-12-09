import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useMemo } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { applyFieldErrors } from '@/api/field-errors'
import {
  getGetGroupSettingsQueryKey,
  useGetGroupSettings,
  useUpdateGroupSettings,
} from '@/api/generated/endpoints/group/group'
import { getGetBrandingQueryKey } from '@/api/generated/endpoints/org/org'
import {
  type GroupSettings,
  Locale,
  Timezone,
  type UpdateGroupSettingsRequest,
} from '@/api/generated/model'
import { problemMessage } from '@/api/problem-message'
import { FormField } from '@/components/form-field'
import { PageHeader } from '@/components/page-header'
import { QueryStates } from '@/components/query-states'
import { StickyActionBar } from '@/components/sticky-action-bar'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Skeleton } from '@/components/ui/skeleton'
import { useFormat } from '@/lib/format'
import { mediaQueries } from '@/lib/media'
import { refetchOnImageError } from '@/lib/presigned-image'
import { useMediaQuery } from '@/lib/use-media-query'
import { useCan } from '@/modules/iam/permissions'
import { LogoField } from '@/modules/platform/files/logo-field'

const FORM_ID = 'group-settings-form'

/** Group settings (ORG-01): the group name, the logo (PLT-02) and the defaults. */
export function GroupSettingsPage() {
  const { t } = useTranslation('org')
  const settings = useGetGroupSettings()

  if (settings.data) {
    return (
      <GroupSettingsForm settings={settings.data} onLogoError={refetchOnImageError(settings)} />
    )
  }
  return (
    <>
      <PageHeader title={t('groupSettings.title')} description={t('groupSettings.description')} />
      <QueryStates query={settings} loading={<SettingsSkeleton />}>
        {null}
      </QueryStates>
    </>
  )
}

function SettingsSkeleton() {
  return (
    <div className="grid max-w-2xl gap-4">
      <Skeleton className="h-48 w-full rounded-xl" />
      <Skeleton className="h-40 w-full rounded-xl" />
    </div>
  )
}

function valuesOf(settings: GroupSettings) {
  return {
    name: settings.name,
    logoFileId: settings.logoFileId,
    defaultTimezone: settings.defaultTimezone,
    defaultLocale: settings.defaultLocale,
  }
}

interface GroupSettingsFormProps {
  settings: GroupSettings
  /** The saved logo's presigned URL expired: refetch the settings. */
  onLogoError: () => void
}

function GroupSettingsForm({ settings, onLogoError }: GroupSettingsFormProps) {
  const { t } = useTranslation('org')
  const { t: tc } = useTranslation()
  const format = useFormat()
  const queryClient = useQueryClient()
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const canUpdate = useCan()('org.group_settings.update')
  const update = useUpdateGroupSettings()
  const profileId = useId()
  const defaultsId = useId()

  const schema = useMemo(
    () =>
      z.object({
        name: z
          .string()
          .trim()
          .min(1, { error: t('groupSettings.nameRequired') })
          .min(2, { error: t('groupSettings.nameLength') })
          .max(100, { error: t('groupSettings.nameLength') }),
        logoFileId: z.string().nullable(),
        defaultTimezone: z.enum(Timezone),
        defaultLocale: z.enum(Locale),
      }),
    [t],
  )

  const {
    control,
    register,
    handleSubmit,
    reset,
    setError,
    watch,
    formState: { errors, isDirty, isSubmitting, dirtyFields },
  } = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: valuesOf(settings),
  })

  // Another tab or admin changed the settings: show the new values unless the user is editing.
  useEffect(() => {
    if (!isDirty) reset(valuesOf(settings))
  }, [settings, isDirty, reset])

  const onSubmit = handleSubmit(async (values) => {
    const changes: UpdateGroupSettingsRequest = {}
    if (dirtyFields.name) changes.name = values.name
    if (dirtyFields.logoFileId) changes.logoFileId = values.logoFileId
    if (dirtyFields.defaultTimezone) changes.defaultTimezone = values.defaultTimezone
    if (dirtyFields.defaultLocale) changes.defaultLocale = values.defaultLocale
    try {
      const updated = await update.mutateAsync({ data: changes })
      queryClient.setQueryData(getGetGroupSettingsQueryKey(), updated)
      // The login page shows the group name, logo and language.
      void queryClient.invalidateQueries({ queryKey: getGetBrandingQueryKey() })
      reset(valuesOf(updated))
      toast.success(t('groupSettings.saved'))
    } catch (error) {
      const fields = ['name', 'logoFileId', 'defaultTimezone', 'defaultLocale'] as const
      if (!applyFieldErrors(tc, error, fields, setError)) toast.error(problemMessage(tc, error))
    }
  })

  const saveButton = canUpdate && (
    <Button type="submit" form={FORM_ID} disabled={!isDirty || isSubmitting}>
      {isSubmitting ? tc('actions.saving') : tc('actions.save')}
    </Button>
  )
  const name = watch('name')

  return (
    <>
      <PageHeader
        title={t('groupSettings.title')}
        description={t('groupSettings.description')}
        actions={isDesktop ? saveButton : undefined}
      />
      <div className="grid gap-8 lg:grid-cols-[12rem_minmax(0,1fr)]">
        <nav aria-label={t('groupSettings.sectionNav')} className="hidden lg:block">
          <ul className="sticky top-(--sticky-top) grid gap-1">
            {[
              { id: profileId, label: t('groupSettings.sections.profile') },
              { id: defaultsId, label: t('groupSettings.sections.defaults') },
            ].map((section) => (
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

        <form id={FORM_ID} noValidate onSubmit={onSubmit} className="grid max-w-2xl gap-8">
          {!canUpdate && (
            <p className="rounded-lg bg-info/12 px-3 py-2.5 text-sm font-medium text-info">
              {t('groupSettings.readOnly')}
            </p>
          )}
          <fieldset disabled={!canUpdate} className="grid min-w-0 gap-8">
            <section aria-labelledby={profileId} className="grid gap-3">
              <h2 id={profileId} className="scroll-mt-8 text-base font-semibold">
                {t('groupSettings.sections.profile')}
              </h2>
              <Card>
                <CardContent className="grid gap-6">
                  <Controller
                    control={control}
                    name="logoFileId"
                    render={({ field }) => (
                      <LogoField
                        label={t('groupSettings.logo')}
                        name={name || settings.name}
                        purpose="group_logo"
                        savedFileId={settings.logoFileId}
                        savedUrl={settings.logoUrl}
                        value={field.value}
                        onChange={field.onChange}
                        onImageError={onLogoError}
                        disabled={!canUpdate}
                        error={errors.logoFileId?.message}
                      />
                    )}
                  />
                  <FormField
                    label={t('groupSettings.name')}
                    description={t('groupSettings.nameHint')}
                    error={errors.name?.message}
                    required
                  >
                    <Input autoComplete="organization" maxLength={100} {...register('name')} />
                  </FormField>
                </CardContent>
              </Card>
            </section>

            <section aria-labelledby={defaultsId} className="grid gap-3">
              <h2 id={defaultsId} className="scroll-mt-8 text-base font-semibold">
                {t('groupSettings.sections.defaults')}
              </h2>
              <Card>
                <CardContent className="grid gap-6">
                  <FormField
                    label={t('groupSettings.defaultTimezone')}
                    description={t('groupSettings.defaultTimezoneHint')}
                    error={errors.defaultTimezone?.message}
                    required
                  >
                    <NativeSelect {...register('defaultTimezone')}>
                      {Object.values(Timezone).map((zone) => (
                        <NativeSelectOption key={zone} value={zone}>
                          {tc(`timezones.${zone}`)}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </FormField>
                  <FormField
                    label={t('groupSettings.defaultLocale')}
                    description={t('groupSettings.defaultLocaleHint')}
                    error={errors.defaultLocale?.message}
                    required
                  >
                    <NativeSelect {...register('defaultLocale')}>
                      {Object.values(Locale).map((locale) => (
                        <NativeSelectOption key={locale} value={locale} lang={locale}>
                          {tc(`language.${locale}`)}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </FormField>
                </CardContent>
              </Card>
              <p className="text-sm text-muted-foreground">
                {tc('states.lastUpdated', { date: format.dateTime(settings.updatedAt) })}
              </p>
            </section>
          </fieldset>
          {!isDesktop && saveButton && <StickyActionBar>{saveButton}</StickyActionBar>}
        </form>
      </div>
    </>
  )
}
