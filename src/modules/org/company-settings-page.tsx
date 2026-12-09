import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useMemo } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { applyFieldErrors } from '@/api/field-errors'
import {
  getGetCompanyQueryKey,
  getGetCompanySettingsQueryKey,
  useGetCompanySettings,
  useUpdateCompanySettings,
} from '@/api/generated/endpoints/company/company'
import {
  type CompanySettings,
  Locale,
  Timezone,
  type UpdateCompanySettingsRequest,
} from '@/api/generated/model'
import { problemMessage } from '@/api/problem-message'
import { useActiveCompany } from '@/app/navigation'
import { FormField } from '@/components/form-field'
import { PageHeader } from '@/components/page-header'
import { NoAccessState, QueryStates } from '@/components/query-states'
import { StickyActionBar } from '@/components/sticky-action-bar'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Skeleton } from '@/components/ui/skeleton'
import { isoWeekdays, WeekdayPicker } from '@/components/weekday-picker'
import { mediaQueries } from '@/lib/media'
import { useMediaQuery } from '@/lib/use-media-query'
import { useCan } from '@/modules/iam/permissions'

const FORM_ID = 'company-settings-form'

/**
 * Company settings (ORG-07): the work week, timezone and default language of the active company.
 * Readable with `org.company_settings.read`; editable with `org.company_settings.update`.
 */
export function CompanySettingsPage() {
  const { t } = useTranslation('org')
  const company = useActiveCompany()
  const can = useCan()

  if (!company || !can('org.company_settings.read', company.id)) {
    return (
      <>
        <PageHeader title={t('companySettings.title')} />
        <NoAccessState />
      </>
    )
  }
  return <CompanySettingsLoader canUpdate={can('org.company_settings.update', company.id)} />
}

function CompanySettingsLoader({ canUpdate }: { canUpdate: boolean }) {
  const { t } = useTranslation('org')
  const settings = useGetCompanySettings()

  if (settings.data) return <CompanySettingsForm settings={settings.data} canUpdate={canUpdate} />
  return (
    <>
      <PageHeader
        title={t('companySettings.title')}
        description={t('companySettings.description')}
      />
      <QueryStates
        query={settings}
        loading={
          <div className="grid max-w-2xl gap-4" aria-busy="true">
            <Skeleton className="h-40 w-full rounded-xl" />
            <Skeleton className="h-48 w-full rounded-xl" />
          </div>
        }
      >
        {null}
      </QueryStates>
    </>
  )
}

function valuesOf(settings: CompanySettings) {
  return {
    workWeek: [...settings.workWeek],
    timezone: settings.timezone,
    defaultLocale: settings.defaultLocale,
  }
}

function sameDays(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((day, index) => day === b[index])
}

interface CompanySettingsFormProps {
  settings: CompanySettings
  canUpdate: boolean
}

function CompanySettingsForm({ settings, canUpdate }: CompanySettingsFormProps) {
  const { t } = useTranslation('org')
  const { t: tc } = useTranslation()
  const queryClient = useQueryClient()
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const update = useUpdateCompanySettings()
  const workWeekId = useId()
  const regionId = useId()

  const schema = useMemo(
    () =>
      z.object({
        workWeek: z.array(z.literal(isoWeekdays)).min(1, { error: tc('errors.WORK_WEEK_EMPTY') }),
        timezone: z.enum(Timezone),
        defaultLocale: z.enum(Locale),
      }),
    [tc],
  )

  const {
    control,
    register,
    handleSubmit,
    reset,
    setError,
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
    const changes: UpdateCompanySettingsRequest = {}
    if (dirtyFields.workWeek && !sameDays(values.workWeek, settings.workWeek)) {
      changes.workWeek = values.workWeek
    }
    if (dirtyFields.timezone) changes.timezone = values.timezone
    if (dirtyFields.defaultLocale) changes.defaultLocale = values.defaultLocale
    try {
      const updated = await update.mutateAsync({ data: changes })
      queryClient.setQueryData(getGetCompanySettingsQueryKey(), updated)
      // The company profile shows the timezone (one source of truth: the company).
      void queryClient.invalidateQueries({ queryKey: getGetCompanyQueryKey() })
      reset(valuesOf(updated))
      toast.success(t('companySettings.saved'))
    } catch (error) {
      const fields = ['workWeek', 'timezone', 'defaultLocale'] as const
      if (!applyFieldErrors(tc, error, fields, setError)) toast.error(problemMessage(tc, error))
    }
  })

  const saveButton = canUpdate && (
    <Button type="submit" form={FORM_ID} disabled={!isDirty || isSubmitting}>
      {isSubmitting ? tc('actions.saving') : tc('actions.save')}
    </Button>
  )
  const sections = [
    { id: workWeekId, label: t('companySettings.sections.workWeek') },
    { id: regionId, label: t('companySettings.sections.region') },
  ]

  return (
    <>
      <PageHeader
        title={t('companySettings.title')}
        description={t('companySettings.description')}
        actions={isDesktop ? saveButton : undefined}
      />
      <div className="grid gap-8 lg:grid-cols-[12rem_minmax(0,1fr)]">
        <nav aria-label={t('companySettings.sectionNav')} className="hidden lg:block">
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

        <form id={FORM_ID} noValidate onSubmit={onSubmit} className="grid max-w-2xl gap-8">
          {!canUpdate && (
            <p className="rounded-lg bg-info/12 px-3 py-2.5 text-sm font-medium text-info">
              {t('companySettings.readOnly')}
            </p>
          )}
          <fieldset disabled={!canUpdate} className="grid min-w-0 gap-8">
            <section aria-labelledby={workWeekId} className="grid gap-3">
              <h2 id={workWeekId} className="scroll-mt-8 text-base font-semibold">
                {t('companySettings.sections.workWeek')}
              </h2>
              <Card>
                <CardContent>
                  <Controller
                    control={control}
                    name="workWeek"
                    render={({ field }) => (
                      <WeekdayPicker
                        label={t('companySettings.workWeek')}
                        description={t('companySettings.workWeekHint')}
                        error={errors.workWeek?.message}
                        value={field.value}
                        onChange={field.onChange}
                        disabled={!canUpdate}
                      />
                    )}
                  />
                </CardContent>
              </Card>
            </section>

            <section aria-labelledby={regionId} className="grid gap-3">
              <h2 id={regionId} className="scroll-mt-8 text-base font-semibold">
                {t('companySettings.sections.region')}
              </h2>
              <Card>
                <CardContent className="grid gap-6">
                  <FormField
                    label={t('companySettings.timezone')}
                    description={t('companySettings.timezoneHint')}
                    error={errors.timezone?.message}
                    required
                  >
                    <NativeSelect {...register('timezone')}>
                      {Object.values(Timezone).map((zone) => (
                        <NativeSelectOption key={zone} value={zone}>
                          {tc(`timezones.${zone}`)}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </FormField>
                  <FormField
                    label={t('companySettings.defaultLocale')}
                    description={t('companySettings.defaultLocaleHint')}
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
            </section>
          </fieldset>
          {!isDesktop && saveButton && <StickyActionBar>{saveButton}</StickyActionBar>}
        </form>
      </div>
    </>
  )
}
