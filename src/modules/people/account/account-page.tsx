import { zodResolver } from '@hookform/resolvers/zod'
import { ShieldCheckIcon } from 'lucide-react'
import { useId, useMemo } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { applyFieldErrors } from '@/api/field-errors'
import { useUpdateMe } from '@/api/generated/endpoints/me/me'
import type { MeUser, UpdateMeRequest } from '@/api/generated/model'
import { problemMessage } from '@/api/problem-message'
import { FormField } from '@/components/form-field'
import { List, ListItem } from '@/components/list'
import { PageHeader } from '@/components/page-header'
import { StickyActionBar } from '@/components/sticky-action-bar'
import { ThemeSwitcher } from '@/components/theme-switcher'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Switch } from '@/components/ui/switch'
import { applyUserLanguage, i18n, supportedLanguages } from '@/i18n'
import { mediaQueries } from '@/lib/media'
import { useMediaQuery } from '@/lib/use-media-query'
import { pageHelp } from '@/modules/help/content/page-help'
import { useMeQuery } from '@/modules/iam/session'
import { accountSections } from './account-sections'
import { ProfilePhoto } from './profile-photo'
import { useApplySavedUser } from './use-apply-saved-user'

const FORM_ID = 'account-profile-form'
const PHONE = /^\+?[0-9 ()-]{6,20}$/
const FIELDS = ['fullName', 'phone', 'locale', 'showPhoneInDirectory'] as const

function emptyToNull(value: string): string | null {
  return value === '' ? null : value
}

/**
 * "Akun saya" (PPL-05): the person's photo (saved as soon as it is picked), their name, phone,
 * language and the directory setting (saved with Save), the theme of this device, and on smaller
 * screens the links to the other account pages (on desktop they are in the section menu).
 */
export function AccountPage() {
  const { t } = useTranslation('people')
  const me = useMeQuery()
  const user = me.data?.user
  return (
    <>
      <PageHeader
        help={pageHelp.account}
        title={t('account.title')}
        description={t('account.description')}
      />
      {user && <AccountForms user={user} onImageError={me} />}
    </>
  )
}

interface AccountFormsProps {
  user: MeUser
  /** The `/me` query, refetched when the photo's presigned URL has expired. */
  onImageError: Parameters<typeof ProfilePhoto>[0]['meQuery']
}

function AccountForms({ user, onImageError }: AccountFormsProps) {
  const { t } = useTranslation('people')
  const { t: tc } = useTranslation()
  const update = useUpdateMe()
  const applySavedUser = useApplySavedUser()
  const isTablet = useMediaQuery(mediaQueries.md)
  const showPhoneId = useId()

  const schema = useMemo(
    () =>
      z.object({
        fullName: z
          .string()
          .trim()
          .min(1, { error: t('account.fullNameRequired') })
          .min(2, { error: t('account.fullNameLength') })
          .max(120, { error: t('account.fullNameLength') }),
        phone: z
          .string()
          .trim()
          .refine((value) => value === '' || PHONE.test(value), {
            error: t('form.phoneInvalid'),
          }),
        locale: z.enum(supportedLanguages),
        showPhoneInDirectory: z.boolean(),
      }),
    [t],
  )
  type Values = z.output<typeof schema>
  const valuesOf = (saved: MeUser): Values => ({
    fullName: saved.fullName,
    phone: saved.phone ?? '',
    locale: saved.locale,
    showPhoneInDirectory: saved.showPhoneInDirectory,
  })
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting, isDirty, dirtyFields },
  } = useForm<z.input<typeof schema>, unknown, Values>({
    resolver: zodResolver(schema),
    defaultValues: valuesOf(user),
  })

  const onSubmit = handleSubmit(async (values) => {
    const changes: UpdateMeRequest = {}
    if (dirtyFields.fullName) changes.fullName = values.fullName
    if (dirtyFields.phone) changes.phone = emptyToNull(values.phone)
    if (dirtyFields.locale) changes.locale = values.locale
    if (dirtyFields.showPhoneInDirectory) {
      changes.showPhoneInDirectory = values.showPhoneInDirectory
    }
    let saved: MeUser
    try {
      saved = await update.mutateAsync({ data: changes })
    } catch (error) {
      if (!applyFieldErrors(tc, error, FIELDS, setError)) toast.error(problemMessage(tc, error))
      return
    }
    applySavedUser(saved)
    // The new language applies right away, and the confirmation is already in it.
    await applyUserLanguage(saved.locale)
    reset(valuesOf(saved))
    toast.success(i18n.getFixedT(saved.locale, 'people')('account.saved'))
  })

  const saveButton = (
    <Button type="submit" form={FORM_ID} disabled={isSubmitting || !isDirty}>
      {isSubmitting ? tc('actions.saving') : tc('actions.save')}
    </Button>
  )
  const links = accountSections.filter((section) => section.id !== 'profile')

  return (
    <div className="grid max-w-2xl gap-8">
      <ProfilePhoto user={user} meQuery={onImageError} />

      <form
        id={FORM_ID}
        noValidate
        onSubmit={onSubmit}
        aria-labelledby={`${FORM_ID}-title`}
        className="grid gap-3"
      >
        <h2 id={`${FORM_ID}-title`} className="text-base font-semibold">
          {t('account.profile')}
        </h2>
        <Card>
          <CardContent className="grid gap-5">
            <FormField label={t('account.fullName')} error={errors.fullName?.message} required>
              <Input autoComplete="name" maxLength={120} {...register('fullName')} />
            </FormField>
            <FormField label={t('account.email')} description={t('account.emailHint')}>
              <Input
                type="email"
                value={user.email}
                readOnly
                className="bg-muted/60 text-muted-foreground"
              />
            </FormField>
            <FormField
              label={t('account.phone')}
              description={t('form.phoneHint')}
              error={errors.phone?.message}
            >
              <Input
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                maxLength={20}
                {...register('phone')}
              />
            </FormField>
            <FormField
              label={t('account.language')}
              description={t('account.languageHint')}
              error={errors.locale?.message}
            >
              <NativeSelect {...register('locale')}>
                {supportedLanguages.map((language) => (
                  <NativeSelectOption key={language} value={language} lang={language}>
                    {tc(`language.${language}`)}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </FormField>
            <Controller
              control={control}
              name="showPhoneInDirectory"
              render={({ field }) => (
                <div className="flex items-start justify-between gap-4">
                  <div className="grid min-w-0 gap-1.5">
                    <Label htmlFor={showPhoneId}>{t('account.showPhone')}</Label>
                    <p id={`${showPhoneId}-hint`} className="text-sm text-muted-foreground">
                      {errors.showPhoneInDirectory?.message ?? t('account.showPhoneHint')}
                    </p>
                  </div>
                  <div className="flex min-h-11 shrink-0 items-center lg:min-h-0">
                    <Switch
                      id={showPhoneId}
                      ref={field.ref}
                      name={field.name}
                      aria-describedby={`${showPhoneId}-hint`}
                      checked={field.value}
                      onCheckedChange={field.onChange}
                      onBlur={field.onBlur}
                    />
                  </div>
                </div>
              )}
            />
          </CardContent>
        </Card>
        {/* From 768 px Save sits right under the fields; on phones it is sticky (below). */}
        {isTablet && <div className="mt-2 flex justify-end">{saveButton}</div>}
      </form>

      <section aria-labelledby="account-appearance" className="grid gap-3">
        <h2 id="account-appearance" className="text-base font-semibold">
          {t('account.appearance')}
        </h2>
        <Card>
          <CardContent className="grid gap-2">
            <ThemeSwitcher />
            <p className="text-sm text-muted-foreground">{t('account.themeHint')}</p>
          </CardContent>
        </Card>
      </section>

      {links.length > 0 && (
        <section aria-labelledby="account-more" className="grid gap-3 lg:hidden">
          <h2 id="account-more" className="text-base font-semibold">
            {t('account.more')}
          </h2>
          <List>
            {links.map((section) => (
              <ListItem
                key={section.id}
                leading={<section.icon />}
                title={tc(`accountArea.items.${section.id}`)}
                description={tc(`accountArea.descriptions.${section.id}`)}
                to={section.to}
              />
            ))}
          </List>
        </section>
      )}
      <section aria-labelledby="account-privacy" className="grid gap-3">
        <h2 id="account-privacy" className="text-base font-semibold">
          {t('account.privacy')}
        </h2>
        <List>
          <ListItem
            leading={<ShieldCheckIcon />}
            title={tc('privacyNotice.title')}
            description={tc('privacyNotice.description')}
            to="/privacy"
          />
        </List>
      </section>
      {!isTablet && <StickyActionBar>{saveButton}</StickyActionBar>}
    </div>
  )
}
