import { useQueryClient } from '@tanstack/react-query'
import { TriangleAlertIcon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { adjustLeaveBalance } from '@/api/generated/endpoints/leave/leave'
import type { LeaveAdjustmentReasonCode, LeaveBalance, LeaveType } from '@/api/generated/model'
import { problemMessage } from '@/api/problem-message'
import { FormField } from '@/components/form-field'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { SegmentedControl } from '@/components/segmented-control'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import { uuidv7 } from '@/lib/uuid'
import { formatDays } from '../leave-parts'

export const NOTE_MIN = 10
export const NOTE_MAX = 500

/** Days in steps of 0.5, more than 0, at most 365. */
export function validDays(value: string): number | undefined {
  const days = Number(value.replace(',', '.'))
  if (!Number.isFinite(days) || days <= 0 || days > 365 || !Number.isInteger(days * 2)) {
    return undefined
  }
  return days
}

/** After an adjustment or a recorded leave: every leave query of the company. */
export function invalidateLeave(queryClient: ReturnType<typeof useQueryClient>): Promise<void> {
  return queryClient.invalidateQueries({
    predicate: (query) => {
      const [url] = query.queryKey
      return (
        typeof url === 'string' &&
        (url.startsWith('/api/v1/leave') || url.startsWith('/api/v1/me/leave'))
      )
    },
  })
}

interface AdjustSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  employee: { id: string; fullName: string; ended: boolean }
  /** The employee's current balances, one per tracked type. */
  balances: readonly LeaveBalance[]
  /** The company's types, for the negative limit of each. */
  types: readonly LeaveType[]
}

const REASONS: readonly LeaveAdjustmentReasonCode[] = [
  'correction',
  'extra_grant',
  'payout',
  'opening_balance',
  'other',
]

/**
 * "Sesuaikan saldo" (LEV-08): a tracked type, the leave year (this one or the next), "Tambah" or
 * "Kurangi", days in steps of 0.5, a reason code and a note, with the balance after. A balance
 * below the type's negative limit asks for a confirmation first. A bottom sheet on phones.
 */
export function AdjustSheet({ open, onOpenChange, employee, balances, types }: AdjustSheetProps) {
  const { t, i18n } = useTranslation('leave')
  const { t: tc } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'id'
  const queryClient = useQueryClient()
  const formId = useId()
  const [typeId, setTypeId] = useState(balances[0]?.leaveType.id ?? '')
  const [next, setNext] = useState(false)
  const [direction, setDirection] = useState<'add' | 'subtract'>('add')
  const [days, setDays] = useState('')
  const [reason, setReason] = useState<LeaveAdjustmentReasonCode>(
    employee.ended ? 'payout' : 'correction',
  )
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<{ days?: string; note?: string }>({})
  const [confirming, setConfirming] = useState(false)
  const [saving, setSaving] = useState(false)
  const [key, setKey] = useState(uuidv7)

  // biome-ignore lint/correctness/useExhaustiveDependencies: reset each time it opens
  useEffect(() => {
    if (!open) return
    setTypeId(balances[0]?.leaveType.id ?? '')
    setNext(false)
    setDirection(employee.ended ? 'subtract' : 'add')
    setDays('')
    setReason(employee.ended ? 'payout' : 'correction')
    setNote('')
    setErrors({})
    setConfirming(false)
    setKey(uuidv7())
  }, [open])

  const balance = balances.find((item) => item.leaveType.id === typeId)
  const limit = types.find((type) => type.id === typeId)?.policy.negativeLimitDays ?? 0
  const amount = validDays(days)
  const signed = amount === undefined ? 0 : direction === 'add' ? amount : -amount
  const after = balance ? balance.balance + signed : undefined
  const periodStart = balance
    ? next
      ? `${Number(balance.period.start.slice(0, 4)) + 1}${balance.period.start.slice(4)}`
      : balance.period.start
    : ''
  const reasons = employee.ended
    ? REASONS.filter((code) => code === 'payout' || code === 'correction')
    : REASONS

  const save = async (confirmed: boolean) => {
    const nextErrors = {
      days: amount === undefined ? t('manage.adjust.daysInvalid') : undefined,
      note:
        note.trim().length < NOTE_MIN
          ? t('manage.adjust.noteTooShort', { min: NOTE_MIN })
          : undefined,
    }
    setErrors(nextErrors)
    if (nextErrors.days || nextErrors.note || !balance) return
    if (!confirmed && !next && after !== undefined && after < -limit) {
      setConfirming(true)
      return
    }
    setSaving(true)
    try {
      await adjustLeaveBalance(
        employee.id,
        { leaveTypeId: typeId, periodStart, days: signed, reasonCode: reason, note: note.trim() },
        { headers: { 'Idempotency-Key': key } },
      )
      toast.success(t('manage.adjust.saved', { name: employee.fullName }))
      onOpenChange(false)
      await invalidateLeave(queryClient)
    } catch (error) {
      toast.error(problemMessage(tc, error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('manage.adjust.title')}
      description={t('manage.adjust.description', { name: employee.fullName })}
      footer={
        <>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {tc('actions.cancel')}
          </Button>
          <Button type="submit" form={formId} disabled={saving}>
            {saving
              ? tc('actions.saving')
              : confirming
                ? t('manage.adjust.confirmBelow')
                : t('manage.adjust.save')}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        className="grid gap-5"
        onSubmit={(event) => {
          event.preventDefault()
          void save(confirming)
        }}
      >
        {employee.ended && (
          <p className="text-sm text-muted-foreground">{t('manage.adjust.endedOnly')}</p>
        )}
        <FormField label={t('manage.adjust.type')} required>
          <NativeSelect
            className="w-full"
            value={typeId}
            onChange={(event) => {
              setTypeId(event.target.value)
              setConfirming(false)
            }}
          >
            {balances.map((item) => (
              <NativeSelectOption key={item.leaveType.id} value={item.leaveType.id}>
                {item.leaveType.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FormField>
        {balance && !employee.ended && (
          <FormField label={t('manage.adjust.year')} required>
            <NativeSelect
              className="w-full"
              value={next ? 'next' : 'current'}
              onChange={(event) => {
                setNext(event.target.value === 'next')
                setConfirming(false)
              }}
            >
              <NativeSelectOption value="current">
                {t('manage.adjust.years.current', { year: balance.period.start.slice(0, 4) })}
              </NativeSelectOption>
              <NativeSelectOption value="next">
                {t('manage.adjust.years.next', {
                  year: Number(balance.period.start.slice(0, 4)) + 1,
                })}
              </NativeSelectOption>
            </NativeSelect>
          </FormField>
        )}
        <SegmentedControl
          label={t('manage.adjust.direction')}
          value={direction}
          options={[
            { value: 'add', label: t('manage.adjust.add') },
            { value: 'subtract', label: t('manage.adjust.subtract') },
          ]}
          onValueChange={(value) => {
            setDirection(value)
            setConfirming(false)
          }}
        />
        <FormField
          label={t('manage.adjust.days')}
          description={t('manage.adjust.daysHint')}
          error={errors.days}
          required
        >
          <Input
            inputMode="decimal"
            className="tabular-nums sm:max-w-40"
            value={days}
            onChange={(event) => {
              setDays(event.target.value)
              setErrors((current) => ({ ...current, days: undefined }))
              setConfirming(false)
            }}
          />
        </FormField>
        <FormField label={t('manage.adjust.reason')} required>
          <NativeSelect
            className="w-full"
            value={reason}
            onChange={(event) => setReason(event.target.value as LeaveAdjustmentReasonCode)}
          >
            {reasons.map((code) => (
              <NativeSelectOption key={code} value={code}>
                {t(`manage.adjust.reasons.${code}`)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FormField>
        <FormField
          label={t('manage.adjust.note')}
          description={t('manage.adjust.noteHint', {
            count: note.length,
            max: NOTE_MAX,
            min: NOTE_MIN,
          })}
          error={errors.note}
          required
        >
          <Textarea
            rows={3}
            maxLength={NOTE_MAX}
            value={note}
            onChange={(event) => {
              setNote(event.target.value)
              setErrors((current) => ({ ...current, note: undefined }))
            }}
          />
        </FormField>
        {after !== undefined && amount !== undefined && !next && (
          <p className="text-sm font-medium tabular-nums" aria-live="polite">
            {t('manage.adjust.after', { days: formatDays(after, language) })}
          </p>
        )}
        {confirming && after !== undefined && (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-lg bg-warning/12 px-3 py-2.5 text-sm font-medium text-warning"
          >
            <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {t('manage.adjust.belowLimit', { days: formatDays(after, language) })}
          </p>
        )}
      </form>
    </ResponsiveDialog>
  )
}
