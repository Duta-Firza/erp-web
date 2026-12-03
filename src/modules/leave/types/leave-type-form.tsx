import { type ReactNode, useId } from 'react'
import { useTranslation } from 'react-i18next'
import {
  LeavePolicyEligibleEmploymentTypesItem as EmploymentTypes,
  type LeaveCategory,
  type LeaveColor,
  type LeavePolicy,
  type LeavePolicyEligibleEmploymentTypesItem,
} from '@/api/generated/model'
import { FormField } from '@/components/form-field'
import { SegmentedControl } from '@/components/segmented-control'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/native-select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { CATEGORY_ORDER, LEAVE_COLORS, leaveColorValue } from '../leave-parts'

/** The type fields of the form (LEV-01). */
export interface TypeDraft {
  name: string
  code: string
  category: LeaveCategory
  color: LeaveColor
  paid: boolean
  description: string
}

/** The defaults of a custom type's policy (LEV-02). */
export const DEFAULT_POLICY: LeavePolicy = {
  counting: 'working_days',
  tracksBalance: false,
  accrualMethod: 'none',
  entitlementDays: null,
  eligibilityMonths: 0,
  milestoneYears: null,
  firstYearProration: true,
  carryOverMaxDays: 0,
  carryOverExpiryMonths: null,
  negativeLimitDays: 0,
  allowHalfDay: false,
  minNoticeDays: 0,
  maxBackdateDays: 0,
  maxDaysPerRequest: null,
  periodLimitDays: null,
  periodLimitUnit: null,
  attachmentMode: 'optional',
  attachmentRequiredFromDays: null,
  eligibleEmploymentTypes: Object.values(EmploymentTypes),
  eligibleGender: 'any',
  selfService: true,
}

/** A number input's value, or null when empty. */
function numberOrNull(value: string): number | null {
  if (value.trim() === '') return null
  const parsed = Number(value.replace(',', '.'))
  return Number.isFinite(parsed) ? parsed : null
}

function SwitchField({
  label,
  hint,
  checked,
  onCheckedChange,
  disabled,
}: {
  label: string
  hint?: string
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  disabled?: boolean
}) {
  const id = useId()
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="grid min-w-0 gap-1">
        <Label htmlFor={id}>{label}</Label>
        {hint && (
          <p id={`${id}-hint`} className="text-sm text-muted-foreground">
            {hint}
          </p>
        )}
      </div>
      <div className="flex min-h-11 shrink-0 items-center lg:min-h-0">
        <Switch
          id={id}
          aria-describedby={hint ? `${id}-hint` : undefined}
          checked={checked}
          disabled={disabled}
          onCheckedChange={onCheckedChange}
        />
      </div>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="grid gap-5 rounded-xl border bg-card p-4 md:p-5">
      <h2 id={id} className="text-base font-semibold">
        {title}
      </h2>
      {children}
    </section>
  )
}

interface LeaveTypeFormProps {
  formId: string
  type: TypeDraft
  onTypeChange: (type: TypeDraft) => void
  policy: LeavePolicy
  onPolicyChange: (policy: LeavePolicy) => void
  /** Field errors from the API, by path (`name`, `code`, `entitlementDays`, …). */
  errors: Record<string, string>
  disabled: boolean
  onSubmit: () => void
}

/**
 * The leave type form (LEV-01, LEV-02): "Jenis", then the policy in sections ("Saldo", "Sisa cuti",
 * "Pengajuan", "Lampiran", "Yang berhak"), with help text under each field. Fields that do not
 * apply are hidden, so the policy cannot become inconsistent: without a balance there is no
 * accrual, carry-over or negative limit; a type has notice or backdating, not both.
 */
export function LeaveTypeForm({
  formId,
  type,
  onTypeChange,
  policy,
  onPolicyChange,
  errors,
  disabled,
  onSubmit,
}: LeaveTypeFormProps) {
  const { t } = useTranslation('leave')
  const { t: tp } = useTranslation('people')
  const set = (changes: Partial<LeavePolicy>) => onPolicyChange({ ...policy, ...changes })
  const timing =
    policy.minNoticeDays > 0 ? 'notice' : policy.maxBackdateDays > 0 ? 'backdate' : 'none'
  const toggleEmployment = (item: LeavePolicyEligibleEmploymentTypesItem, checked: boolean) => {
    const next = checked
      ? [...new Set([...policy.eligibleEmploymentTypes, item])]
      : policy.eligibleEmploymentTypes.filter((candidate) => candidate !== item)
    if (next.length > 0) set({ eligibleEmploymentTypes: next })
  }

  return (
    <form
      id={formId}
      className="grid gap-6"
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit()
      }}
    >
      <fieldset disabled={disabled} className="grid min-w-0 gap-6">
        <Section title={t('type.sectionType')}>
          <div className="grid gap-5 md:grid-cols-2">
            <FormField label={t('type.name')} error={errors.name} required>
              <Input
                value={type.name}
                maxLength={80}
                onChange={(event) => onTypeChange({ ...type, name: event.target.value })}
              />
            </FormField>
            <FormField
              label={t('type.code')}
              description={t('type.codeHint')}
              error={errors.code}
              required
            >
              <Input
                value={type.code}
                maxLength={20}
                autoCapitalize="characters"
                onChange={(event) =>
                  onTypeChange({
                    ...type,
                    code: event.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ''),
                  })
                }
              />
            </FormField>
            <FormField label={t('type.category')} error={errors.category}>
              <NativeSelect
                value={type.category}
                onChange={(event) =>
                  onTypeChange({ ...type, category: event.target.value as LeaveCategory })
                }
              >
                {CATEGORY_ORDER.map((category) => (
                  <option key={category} value={category}>
                    {t(`categories.${category}`)}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <fieldset className="grid gap-2">
              <legend className="mb-2 text-sm font-medium">{t('type.color')}</legend>
              <div className="flex flex-wrap gap-2">
                {LEAVE_COLORS.map((color) => (
                  <label
                    key={color}
                    className="relative flex size-11 cursor-pointer items-center justify-center rounded-full has-checked:ring-2 has-checked:ring-primary has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring lg:size-9"
                  >
                    <input
                      type="radio"
                      name={`${formId}-color`}
                      className="sr-only"
                      checked={type.color === color}
                      onChange={() => onTypeChange({ ...type, color })}
                    />
                    <span
                      aria-hidden="true"
                      className="size-6 rounded-full ring-1 ring-foreground/15"
                      style={{ backgroundColor: leaveColorValue(color) }}
                    />
                    <span className="sr-only">{t(`colors.${color}`)}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
          <SwitchField
            label={t('type.paid')}
            hint={t('type.paidHint')}
            checked={type.paid}
            onCheckedChange={(paid) => onTypeChange({ ...type, paid })}
          />
          <FormField
            label={t('type.descriptionLabel')}
            description={t('type.descriptionHint')}
            error={errors.description}
          >
            <Textarea
              value={type.description}
              maxLength={500}
              rows={2}
              onChange={(event) => onTypeChange({ ...type, description: event.target.value })}
            />
          </FormField>
        </Section>

        <Section title={t('policy.sectionBalance')}>
          <SwitchField
            label={t('policy.tracksBalance')}
            hint={t('policy.tracksBalanceHint')}
            checked={policy.tracksBalance}
            onCheckedChange={(tracksBalance) =>
              set(
                tracksBalance
                  ? { tracksBalance }
                  : {
                      tracksBalance,
                      accrualMethod: 'none',
                      entitlementDays: null,
                      milestoneYears: null,
                      carryOverMaxDays: 0,
                      carryOverExpiryMonths: null,
                      negativeLimitDays: 0,
                    },
              )
            }
          />
          {policy.tracksBalance && (
            <div className="grid gap-5 md:grid-cols-2">
              <FormField label={t('policy.accrualMethod')} error={errors.accrualMethod}>
                <NativeSelect
                  value={policy.accrualMethod}
                  onChange={(event) => {
                    const accrualMethod = event.target.value as LeavePolicy['accrualMethod']
                    set({
                      accrualMethod,
                      ...(accrualMethod === 'none' && { entitlementDays: null }),
                      ...(accrualMethod !== 'milestone' && { milestoneYears: null }),
                    })
                  }}
                >
                  {(['upfront', 'monthly', 'milestone', 'none'] as const).map((method) => (
                    <option key={method} value={method}>
                      {t(`policy.accrual.${method}`)}
                    </option>
                  ))}
                </NativeSelect>
              </FormField>
              {policy.accrualMethod !== 'none' && (
                <FormField
                  label={
                    policy.accrualMethod === 'milestone'
                      ? t('policy.entitlementDaysMilestone')
                      : t('policy.entitlementDays')
                  }
                  error={errors.entitlementDays}
                  required
                >
                  <Input
                    type="number"
                    inputMode="decimal"
                    step="0.5"
                    min="0.5"
                    max="365"
                    value={policy.entitlementDays ?? ''}
                    onChange={(event) => set({ entitlementDays: numberOrNull(event.target.value) })}
                  />
                </FormField>
              )}
              {policy.accrualMethod === 'milestone' && (
                <FormField
                  label={t('policy.milestoneYears')}
                  error={errors.milestoneYears}
                  required
                >
                  <Input
                    type="number"
                    inputMode="numeric"
                    min="1"
                    max="20"
                    value={policy.milestoneYears ?? ''}
                    onChange={(event) => set({ milestoneYears: numberOrNull(event.target.value) })}
                  />
                </FormField>
              )}
            </div>
          )}
          <FormField
            label={t('policy.eligibilityMonths')}
            description={t('policy.eligibilityMonthsHint')}
            error={errors.eligibilityMonths}
            className="md:max-w-xs"
          >
            <Input
              type="number"
              inputMode="numeric"
              min="0"
              max="120"
              value={policy.eligibilityMonths}
              onChange={(event) =>
                set({ eligibilityMonths: numberOrNull(event.target.value) ?? 0 })
              }
            />
          </FormField>
          {policy.tracksBalance && policy.accrualMethod === 'upfront' && (
            <SwitchField
              label={t('policy.firstYearProration')}
              hint={t('policy.firstYearProrationHint')}
              checked={policy.firstYearProration}
              onCheckedChange={(firstYearProration) => set({ firstYearProration })}
            />
          )}
        </Section>

        {policy.tracksBalance && (
          <Section title={t('policy.sectionCarry')}>
            <SwitchField
              label={t('policy.carryOverUnlimited')}
              checked={policy.carryOverMaxDays === null}
              onCheckedChange={(unlimited) => set({ carryOverMaxDays: unlimited ? null : 0 })}
            />
            {policy.carryOverMaxDays !== null && (
              <FormField
                label={t('policy.carryOverMaxDays')}
                description={t('policy.carryOverHint')}
                error={errors.carryOverMaxDays}
                className="md:max-w-xs"
              >
                <Input
                  type="number"
                  inputMode="decimal"
                  step="0.5"
                  min="0"
                  max="365"
                  value={policy.carryOverMaxDays}
                  onChange={(event) =>
                    set({ carryOverMaxDays: numberOrNull(event.target.value) ?? 0 })
                  }
                />
              </FormField>
            )}
            <SwitchField
              label={t('policy.carryOverNeverExpires')}
              checked={policy.carryOverExpiryMonths === null}
              onCheckedChange={(never) => set({ carryOverExpiryMonths: never ? null : 6 })}
            />
            {policy.carryOverExpiryMonths !== null && (
              <FormField
                label={t('policy.carryOverExpiryMonths')}
                error={errors.carryOverExpiryMonths}
                className="md:max-w-xs"
              >
                <Input
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max="24"
                  value={policy.carryOverExpiryMonths}
                  onChange={(event) =>
                    set({ carryOverExpiryMonths: numberOrNull(event.target.value) ?? 1 })
                  }
                />
              </FormField>
            )}
          </Section>
        )}

        <Section title={t('policy.sectionRequest')}>
          <SegmentedControl
            label={t('policy.counting')}
            value={policy.counting}
            options={[
              { value: 'working_days', label: t('policy.countingOptions.working_days') },
              { value: 'calendar_days', label: t('policy.countingOptions.calendar_days') },
            ]}
            onValueChange={(counting) => set({ counting })}
          />
          <p className="-mt-3 text-sm text-muted-foreground">{t('policy.countingHint')}</p>
          <SwitchField
            label={t('policy.allowHalfDay')}
            hint={t('policy.allowHalfDayHint')}
            checked={policy.allowHalfDay}
            onCheckedChange={(allowHalfDay) => set({ allowHalfDay })}
          />
          <SegmentedControl
            label={t('policy.timing')}
            value={timing}
            options={[
              { value: 'none', label: t('policy.timingOptions.none') },
              { value: 'notice', label: t('policy.timingOptions.notice') },
              { value: 'backdate', label: t('policy.timingOptions.backdate') },
            ]}
            onValueChange={(next) =>
              set({
                minNoticeDays: next === 'notice' ? Math.max(policy.minNoticeDays, 1) : 0,
                maxBackdateDays: next === 'backdate' ? Math.max(policy.maxBackdateDays, 1) : 0,
              })
            }
          />
          {timing === 'notice' && (
            <FormField
              label={t('policy.minNoticeDays')}
              error={errors.minNoticeDays}
              className="md:max-w-xs"
            >
              <Input
                type="number"
                inputMode="numeric"
                min="1"
                max="90"
                value={policy.minNoticeDays}
                onChange={(event) => set({ minNoticeDays: numberOrNull(event.target.value) ?? 0 })}
              />
            </FormField>
          )}
          {timing === 'backdate' && (
            <FormField
              label={t('policy.maxBackdateDays')}
              error={errors.maxBackdateDays}
              className="md:max-w-xs"
            >
              <Input
                type="number"
                inputMode="numeric"
                min="1"
                max="60"
                value={policy.maxBackdateDays}
                onChange={(event) =>
                  set({ maxBackdateDays: numberOrNull(event.target.value) ?? 0 })
                }
              />
            </FormField>
          )}
          <SwitchField
            label={t('policy.noMaximum')}
            hint={t('policy.maxDaysPerRequest')}
            checked={policy.maxDaysPerRequest === null}
            onCheckedChange={(none) => set({ maxDaysPerRequest: none ? null : 1 })}
          />
          {policy.maxDaysPerRequest !== null && (
            <FormField
              label={t('policy.maxDaysPerRequest')}
              error={errors.maxDaysPerRequest}
              className="md:max-w-xs"
            >
              <Input
                type="number"
                inputMode="decimal"
                step="0.5"
                min="0.5"
                max="366"
                value={policy.maxDaysPerRequest}
                onChange={(event) => set({ maxDaysPerRequest: numberOrNull(event.target.value) })}
              />
            </FormField>
          )}
          <SwitchField
            label={t('policy.periodLimit')}
            checked={policy.periodLimitDays !== null}
            onCheckedChange={(on) =>
              set(
                on
                  ? { periodLimitDays: 1, periodLimitUnit: 'month' }
                  : { periodLimitDays: null, periodLimitUnit: null },
              )
            }
          />
          {policy.periodLimitDays !== null && (
            <div className="grid gap-5 md:grid-cols-2">
              <FormField label={t('policy.periodLimitDays')} error={errors.periodLimitDays}>
                <Input
                  type="number"
                  inputMode="decimal"
                  step="0.5"
                  min="0.5"
                  max="366"
                  value={policy.periodLimitDays}
                  onChange={(event) => set({ periodLimitDays: numberOrNull(event.target.value) })}
                />
              </FormField>
              <FormField label={t('policy.periodLimitUnit')} error={errors.periodLimitUnit}>
                <NativeSelect
                  value={policy.periodLimitUnit ?? 'month'}
                  onChange={(event) =>
                    set({ periodLimitUnit: event.target.value as LeavePolicy['periodLimitUnit'] })
                  }
                >
                  {(['month', 'leave_year', 'employment'] as const).map((unit) => (
                    <option key={unit} value={unit}>
                      {t(`policy.periodUnits.${unit}`)}
                    </option>
                  ))}
                </NativeSelect>
              </FormField>
            </div>
          )}
          {policy.tracksBalance && (
            <FormField
              label={t('policy.negativeLimitDays')}
              description={t('policy.negativeLimitHint')}
              error={errors.negativeLimitDays}
              className="md:max-w-xs"
            >
              <Input
                type="number"
                inputMode="decimal"
                step="0.5"
                min="0"
                max="30"
                value={policy.negativeLimitDays}
                onChange={(event) =>
                  set({ negativeLimitDays: numberOrNull(event.target.value) ?? 0 })
                }
              />
            </FormField>
          )}
        </Section>

        <Section title={t('policy.sectionAttachment')}>
          <SegmentedControl
            label={t('policy.attachmentMode')}
            value={policy.attachmentMode}
            options={(['none', 'optional', 'required'] as const).map((mode) => ({
              value: mode,
              label: t(`policy.attachmentModes.${mode}`),
            }))}
            onValueChange={(attachmentMode) =>
              set({
                attachmentMode,
                ...(attachmentMode !== 'optional' && { attachmentRequiredFromDays: null }),
              })
            }
          />
          {policy.attachmentMode === 'optional' && (
            <FormField
              label={t('policy.attachmentThreshold')}
              description={t('policy.attachmentThresholdHint')}
              error={errors.attachmentRequiredFromDays}
              className="md:max-w-xs"
            >
              <Input
                type="number"
                inputMode="numeric"
                min="1"
                max="366"
                value={policy.attachmentRequiredFromDays ?? ''}
                onChange={(event) =>
                  set({ attachmentRequiredFromDays: numberOrNull(event.target.value) })
                }
              />
            </FormField>
          )}
        </Section>

        <Section title={t('policy.sectionEligible')}>
          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-medium">{t('policy.employmentTypes')}</legend>
            <div className="flex flex-wrap gap-2">
              {Object.values(EmploymentTypes).map((item) => (
                <label
                  key={item}
                  className={cn(
                    'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-3 text-sm font-medium transition-colors select-none hover:bg-accent has-checked:border-primary has-checked:bg-primary/10 has-checked:text-primary has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring lg:min-h-9',
                  )}
                >
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={policy.eligibleEmploymentTypes.includes(item)}
                    onChange={(event) => toggleEmployment(item, event.target.checked)}
                  />
                  {tp(`employmentType.${item}`)}
                </label>
              ))}
            </div>
          </fieldset>
          <FormField
            label={t('policy.gender')}
            description={t('policy.genderHint')}
            className="md:max-w-xs"
          >
            <NativeSelect
              value={policy.eligibleGender}
              onChange={(event) =>
                set({ eligibleGender: event.target.value as LeavePolicy['eligibleGender'] })
              }
            >
              {(['any', 'female', 'male'] as const).map((gender) => (
                <option key={gender} value={gender}>
                  {t(`policy.genders.${gender}`)}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <SwitchField
            label={t('policy.selfService')}
            hint={t('policy.selfServiceHint')}
            checked={policy.selfService}
            onCheckedChange={(selfService) => set({ selfService })}
          />
        </Section>
      </fieldset>
    </form>
  )
}
