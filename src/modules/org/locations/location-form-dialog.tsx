import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  LoaderCircleIcon,
  LocateFixedIcon,
  MapPinnedIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { applyFieldErrors } from '@/api/field-errors'
import { useReverseGeocode } from '@/api/generated/endpoints/attendance/attendance'
import {
  getListWorkLocationsQueryKey,
  useArchiveWorkLocation,
  useCreateWorkLocation,
  useRestoreWorkLocation,
  useUpdateWorkLocation,
} from '@/api/generated/endpoints/work-locations/work-locations'
import {
  type CreateWorkLocationRequest,
  Timezone,
  type UpdateWorkLocationRequest,
  type WorkLocation,
} from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import { ConfirmSheet } from '@/components/confirm-sheet'
import { FormDialog } from '@/components/form-dialog'
import { FormField } from '@/components/form-field'
import { LocationMap } from '@/components/map'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import { useCurrentPosition } from '@/lib/use-current-position'
import {
  formatCoordinate,
  isLatitude,
  isLongitude,
  parseCoordinatePair,
  parseDecimal,
  RADIUS_DEFAULT_M,
  RADIUS_MAX_M,
  RADIUS_MIN_M,
  roundCoordinate,
} from './coordinates'

const FORM_ID = 'work-location-form'
const CODE_PATTERN = /^[A-Z0-9-]{2,20}$/
const fields = ['name', 'code', 'address', 'latitude', 'longitude', 'radiusM', 'timezone'] as const

interface LocationFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Edit (or, read-only, view) this location; create a new one when missing. */
  location?: WorkLocation
  /** The company timezone, the default for new locations. */
  companyTimezone: Timezone
  /** Without `org.work_location.manage`: the fields are shown, nothing can be changed. */
  readOnly?: boolean
}

function valuesOf(location: WorkLocation | undefined, companyTimezone: Timezone) {
  return {
    name: location?.name ?? '',
    code: location?.code ?? '',
    address: location?.address ?? '',
    latitude: location ? formatCoordinate(location.latitude) : '',
    longitude: location ? formatCoordinate(location.longitude) : '',
    radiusM: String(location?.radiusM ?? RADIUS_DEFAULT_M),
    timezone: location?.timezone ?? companyTimezone,
  }
}

/**
 * Create, edit or view a work location (ORG-04). The pin can be set three ways: typing the
 * coordinates (a pasted "lat, lng" pair is split), tapping the map, or the device's location. A
 * full-screen form with the map on top on mobile, a dialog on tablets and a side panel on desktop.
 */
export function LocationFormDialog({
  open,
  onOpenChange,
  location,
  companyTimezone,
  readOnly = false,
}: LocationFormDialogProps) {
  const { t } = useTranslation('org')
  const { t: tc } = useTranslation()
  const queryClient = useQueryClient()
  const create = useCreateWorkLocation()
  const update = useUpdateWorkLocation()
  const archive = useArchiveWorkLocation()
  const restore = useRestoreWorkLocation()
  const position = useCurrentPosition()
  const [confirmArchive, setConfirmArchive] = useState(false)
  const editing = location !== undefined
  const archived = Boolean(location?.archivedAt)

  const schema = useMemo(() => {
    const required = t('locations.form.required')
    return z.object({
      name: z
        .string()
        .trim()
        .min(1, { error: required })
        .min(2, { error: t('locations.form.nameLength') })
        .max(100, { error: t('locations.form.nameLength') }),
      code: z
        .string()
        .trim()
        .min(1, { error: required })
        .transform((value) => value.toUpperCase())
        .pipe(z.string().regex(CODE_PATTERN, { error: t('locations.form.codeInvalid') })),
      address: z.string().max(500, { error: t('locations.form.addressLength') }),
      latitude: z
        .string()
        .min(1, { error: t('locations.form.coordinatesRequired') })
        .transform(parseDecimal)
        .refine(isLatitude, { error: t('locations.form.latitudeInvalid') }),
      longitude: z
        .string()
        .min(1, { error: t('locations.form.coordinatesRequired') })
        .transform(parseDecimal)
        .refine(isLongitude, { error: t('locations.form.longitudeInvalid') }),
      radiusM: z
        .string()
        .transform((value) => Number(value.trim()))
        .refine(
          (value) => Number.isInteger(value) && value >= RADIUS_MIN_M && value <= RADIUS_MAX_M,
          { error: t('locations.form.radiusInvalid', { min: RADIUS_MIN_M, max: RADIUS_MAX_M }) },
        ),
      timezone: z.enum(Timezone),
    })
  }, [t])

  const defaults = useMemo(() => valuesOf(location, companyTimezone), [location, companyTimezone])
  const {
    control,
    register,
    handleSubmit,
    reset,
    setError,
    setValue,
    formState: { errors, isSubmitting, dirtyFields },
  } = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: defaults,
  })

  const resetPosition = position.reset
  useEffect(() => {
    if (open) {
      reset(defaults)
      resetPosition()
      setAddressHint(undefined)
    }
  }, [open, defaults, reset, resetPosition])

  // The map follows the fields: a valid pair of coordinates shows the pin and circle.
  const [latText, lngText, radiusText] = useWatch({
    control,
    name: ['latitude', 'longitude', 'radiusM'],
  })
  const latitude = parseDecimal(latText)
  const longitude = parseDecimal(lngText)
  const radius = Number(radiusText)
  const pin =
    isLatitude(latitude) && isLongitude(longitude)
      ? {
          latitude,
          longitude,
          radiusM:
            Number.isFinite(radius) && radius >= RADIUS_MIN_M && radius <= RADIUS_MAX_M
              ? radius
              : RADIUS_DEFAULT_M,
        }
      : undefined

  const setPoint = (point: { latitude: number; longitude: number }) => {
    const options = { shouldDirty: true, shouldValidate: true }
    setValue('latitude', formatCoordinate(point.latitude), options)
    setValue('longitude', formatCoordinate(point.longitude), options)
  }

  // "Use my current location": put the fix in the fields once it arrives.
  const fix = position.state
  useEffect(() => {
    if (fix.status === 'success') {
      const options = { shouldDirty: true, shouldValidate: true }
      setValue('latitude', formatCoordinate(fix.latitude), options)
      setValue('longitude', formatCoordinate(fix.longitude), options)
    }
  }, [fix, setValue])

  // "Isi alamat dari pin" (ATT-05): a suggested address from the pin, to edit before saving.
  const reverse = useReverseGeocode()
  const [addressHint, setAddressHint] = useState<string>()
  const fillAddress = async () => {
    if (!pin) return
    setAddressHint(undefined)
    try {
      const { address } = await reverse.mutateAsync({
        data: {
          latitude: roundCoordinate(pin.latitude),
          longitude: roundCoordinate(pin.longitude),
        },
      })
      if (address) {
        setValue('address', address, { shouldDirty: true, shouldValidate: true })
      } else {
        setAddressHint(t('locations.form.noAddressFound'))
      }
    } catch (error) {
      setAddressHint(
        isApiProblem(error) && error.code === 'GEOCODING_UNAVAILABLE'
          ? t('locations.form.geocodingUnavailable')
          : problemMessage(tc, error),
      )
    }
  }

  const refresh = () => queryClient.invalidateQueries({ queryKey: getListWorkLocationsQueryKey() })

  const onSubmit = handleSubmit(async (values) => {
    const address = values.address.trim() === '' ? null : values.address.trim()
    const latitudeValue = roundCoordinate(values.latitude)
    const longitudeValue = roundCoordinate(values.longitude)
    try {
      if (location) {
        const changes: UpdateWorkLocationRequest = {}
        if (dirtyFields.name) changes.name = values.name
        if (dirtyFields.code) changes.code = values.code
        if (dirtyFields.address) changes.address = address
        if (dirtyFields.latitude) changes.latitude = latitudeValue
        if (dirtyFields.longitude) changes.longitude = longitudeValue
        if (dirtyFields.radiusM) changes.radiusM = values.radiusM
        if (dirtyFields.timezone) changes.timezone = values.timezone
        await update.mutateAsync({ id: location.id, data: changes })
        toast.success(t('locations.form.saved', { name: values.name }))
      } else {
        const body: CreateWorkLocationRequest = {
          name: values.name,
          code: values.code,
          address,
          latitude: latitudeValue,
          longitude: longitudeValue,
          radiusM: values.radiusM,
          timezone: values.timezone,
        }
        await create.mutateAsync({ data: body })
        toast.success(t('locations.form.created', { name: values.name }))
      }
      await refresh()
      onOpenChange(false)
    } catch (error) {
      if (!applyFieldErrors(tc, error, fields, setError)) toast.error(problemMessage(tc, error))
    }
  })

  const toggleArchive = async (action: 'archive' | 'restore') => {
    if (!location) return
    try {
      if (action === 'archive') {
        await archive.mutateAsync({ id: location.id })
        toast.success(t('locations.archived', { name: location.name }))
      } else {
        await restore.mutateAsync({ id: location.id })
        toast.success(t('locations.restored', { name: location.name }))
      }
      await refresh()
      onOpenChange(false)
    } catch (error) {
      toast.error(problemMessage(tc, error))
    }
  }

  const title = readOnly
    ? (location?.name ?? '')
    : editing
      ? t('locations.form.editTitle', { name: location.name })
      : t('locations.form.createTitle')
  const busy = isSubmitting || archive.isPending || restore.isPending

  return (
    <>
      <FormDialog
        open={open}
        onOpenChange={onOpenChange}
        title={title}
        layout="panel"
        footer={
          readOnly ? (
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {tc('actions.close')}
            </Button>
          ) : (
            <>
              {location && !archived && (
                <Button
                  type="button"
                  variant="ghost"
                  className="text-destructive md:mr-auto"
                  disabled={busy}
                  onClick={() => setConfirmArchive(true)}
                >
                  <ArchiveIcon aria-hidden="true" />
                  {t('locations.archive')}
                </Button>
              )}
              {location && archived && (
                <Button
                  type="button"
                  variant="outline"
                  className="md:mr-auto"
                  disabled={busy}
                  onClick={() => void toggleArchive('restore')}
                >
                  <ArchiveRestoreIcon aria-hidden="true" />
                  {t('locations.restore')}
                </Button>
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
          {archived && (
            <div>
              <StatusBadge status="neutral" icon={ArchiveIcon}>
                {t('locations.archivedBadge')}
              </StatusBadge>
            </div>
          )}
          <div className="grid gap-3">
            <LocationMap
              label={t('locations.form.map')}
              value={pin}
              onPick={readOnly ? undefined : setPoint}
            />
            {!readOnly && (
              <>
                <p className="text-sm text-muted-foreground">{t('locations.form.mapHint')}</p>
                <div className="grid gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="sm:justify-self-start"
                    disabled={fix.status === 'locating'}
                    onClick={() => void position.locate()}
                  >
                    <LocateFixedIcon aria-hidden="true" />
                    {fix.status === 'locating'
                      ? t('locations.form.locating')
                      : t('locations.form.useCurrentLocation')}
                  </Button>
                  <p aria-live="polite" className="text-sm empty:hidden">
                    {fix.status === 'success' && (
                      <span className="flex items-start gap-1.5">
                        {fix.accuracyM > (pin?.radiusM ?? RADIUS_DEFAULT_M) && (
                          <TriangleAlertIcon
                            className="mt-0.5 size-4 shrink-0 text-warning"
                            aria-hidden="true"
                          />
                        )}
                        <span>
                          {t('locations.form.accuracy', { meters: Math.round(fix.accuracyM) })}
                          {fix.accuracyM > (pin?.radiusM ?? RADIUS_DEFAULT_M) &&
                            ` ${t('locations.form.accuracyLow')}`}
                        </span>
                      </span>
                    )}
                    {fix.status === 'error' && (
                      <span className="font-medium text-destructive">
                        {t(`locations.form.positionErrors.${fix.reason}`)}
                      </span>
                    )}
                  </p>
                </div>
              </>
            )}
          </div>

          <fieldset disabled={readOnly} className="grid min-w-0 gap-5">
            <div className="grid grid-cols-2 gap-3">
              <FormField
                label={t('locations.form.latitude')}
                error={errors.latitude?.message}
                required
              >
                <Input
                  inputMode="decimal"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="-6.175392"
                  className="tabular-nums"
                  {...register('latitude', {
                    onChange: (event: { target: { value: string } }) => {
                      // A pasted "lat, lng" pair from a map app fills both fields.
                      const pair = parseCoordinatePair(event.target.value)
                      if (pair) setPoint(pair)
                    },
                  })}
                />
              </FormField>
              <FormField
                label={t('locations.form.longitude')}
                error={errors.longitude?.message}
                required
              >
                <Input
                  inputMode="decimal"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="106.827153"
                  className="tabular-nums"
                  {...register('longitude')}
                />
              </FormField>
            </div>
            <FormField
              label={t('locations.form.radius')}
              description={t('locations.form.radiusHint', { min: RADIUS_MIN_M, max: RADIUS_MAX_M })}
              error={errors.radiusM?.message}
              required
            >
              <Input
                type="number"
                inputMode="numeric"
                min={RADIUS_MIN_M}
                max={RADIUS_MAX_M}
                step={5}
                className="tabular-nums"
                {...register('radiusM')}
              />
            </FormField>
            <FormField label={t('locations.form.name')} error={errors.name?.message} required>
              <Input autoComplete="off" maxLength={100} {...register('name')} />
            </FormField>
            <FormField
              label={t('locations.form.code')}
              description={t('locations.form.codeHint')}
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
            <div className="grid gap-1">
              <FormField
                label={t('locations.form.address')}
                description={t('locations.form.addressHint')}
                error={errors.address?.message}
              >
                <Textarea maxLength={500} rows={3} {...register('address')} />
              </FormField>
              {!readOnly && (
                <div className="grid gap-1">
                  <Button
                    type="button"
                    variant="link"
                    className="h-11 justify-self-start px-0 lg:h-9 lg:px-0"
                    disabled={!pin || reverse.isPending}
                    onClick={() => void fillAddress()}
                  >
                    {reverse.isPending ? (
                      <LoaderCircleIcon className="animate-spin" aria-hidden="true" />
                    ) : (
                      <MapPinnedIcon aria-hidden="true" />
                    )}
                    {t('locations.form.fillAddress')}
                  </Button>
                  <p aria-live="polite" className="text-sm empty:hidden">
                    {addressHint && <span className="font-medium text-warning">{addressHint}</span>}
                  </p>
                </div>
              )}
            </div>
            <FormField
              label={t('locations.form.timezone')}
              description={t('locations.form.timezoneHint')}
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
          </fieldset>
        </form>
      </FormDialog>
      {location && (
        <ConfirmSheet
          open={confirmArchive}
          onOpenChange={setConfirmArchive}
          title={t('locations.archiveTitle', { name: location.name })}
          description={t('locations.archiveDescription')}
          confirmLabel={t('locations.archive')}
          destructive
          onConfirm={() => void toggleArchive('archive')}
        />
      )}
    </>
  )
}
