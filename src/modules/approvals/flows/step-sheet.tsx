import { keepPreviousData } from '@tanstack/react-query'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useListPositions } from '@/api/generated/endpoints/positions/positions'
import type { ApprovalStepResolver } from '@/api/generated/model'
import { FormField } from '@/components/form-field'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { cn } from '@/lib/utils'
import { EmployeePickerField, type PickedEmployee } from '@/modules/people/employee-picker'

/** A step being edited: its resolver and the label shown for it. */
export interface DraftStep {
  key: string
  resolver: ApprovalStepResolver
  label: string
}

type Kind = ApprovalStepResolver['type']

const KINDS: readonly Kind[] = ['direct_manager', 'manager_level_n', 'role', 'position', 'user']
const LEVELS = [2, 3, 4, 5, 6, 7, 8, 9, 10]
const ROLES = ['hr_admin', 'company_admin'] as const

interface StepSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The step to change, or nothing to add one. */
  step?: DraftStep
  number: number
  /** Resolvers already used by the other steps: the same one may not appear twice. */
  taken: readonly ApprovalStepResolver[]
  onApply: (step: Omit<DraftStep, 'key'>) => void
}

/** Whether two resolvers pick the same approvers (the API refuses a duplicate step). */
export function sameResolver(a: ApprovalStepResolver, b: ApprovalStepResolver): boolean {
  if (a.type !== b.type) return false
  if (a.type === 'manager_level_n' && b.type === 'manager_level_n') return a.level === b.level
  if (a.type === 'role' && b.type === 'role') return a.role === b.role
  if (a.type === 'position' && b.type === 'position') return a.positionId === b.positionId
  if (a.type === 'user' && b.type === 'user') return a.userId === b.userId
  return true
}

/**
 * The step sheet (APR-01): who approves a step, as a radio list ("Atasan langsung", "Atasan
 * tingkat ke-…", "Peran", "Jabatan", "Orang tertentu"), then the field the choice needs. A
 * bottom sheet on phones, a dialog from 768 px.
 */
export function StepSheet({ open, onOpenChange, step, number, taken, onApply }: StepSheetProps) {
  const { t } = useTranslation('approvals')
  const { t: tc } = useTranslation()
  const name = useId()
  const formId = useId()
  const [kind, setKind] = useState<Kind>('direct_manager')
  const [level, setLevel] = useState(2)
  const [role, setRole] = useState<(typeof ROLES)[number]>('hr_admin')
  const [position, setPosition] = useState<{ id: string; title: string } | null>(null)
  const [member, setMember] = useState<PickedEmployee | null>(null)
  const [error, setError] = useState<string>()
  const positions = useListPositions(
    { limit: 100 },
    { query: { enabled: open && kind === 'position', placeholderData: keepPreviousData } },
  )

  // Opening the sheet starts from the step being changed, or from "Atasan langsung".
  useEffect(() => {
    if (!open) return
    setError(undefined)
    const resolver = step?.resolver
    setKind(resolver?.type ?? 'direct_manager')
    setLevel(resolver?.type === 'manager_level_n' ? resolver.level : 2)
    setRole(resolver?.type === 'role' ? resolver.role : 'hr_admin')
    setPosition(
      resolver?.type === 'position' ? { id: resolver.positionId, title: step?.label ?? '' } : null,
    )
    setMember(
      resolver?.type === 'user'
        ? {
            id: resolver.userId,
            userId: resolver.userId,
            fullName: step?.label ?? '',
            employeeNo: '',
          }
        : null,
    )
  }, [open, step])

  const build = (): Omit<DraftStep, 'key'> | undefined => {
    switch (kind) {
      case 'direct_manager':
        return { resolver: { type: 'direct_manager' }, label: t('resolvers.direct_manager') }
      case 'manager_level_n':
        return {
          resolver: { type: 'manager_level_n', level },
          label: t('resolvers.manager_level_n', { level }),
        }
      case 'role':
        return { resolver: { type: 'role', role }, label: t(`roles.${role}`) }
      case 'position':
        return position
          ? { resolver: { type: 'position', positionId: position.id }, label: position.title }
          : undefined
      case 'user':
        return member?.userId
          ? { resolver: { type: 'user', userId: member.userId }, label: member.fullName }
          : undefined
    }
  }

  const apply = () => {
    const next = build()
    if (!next) {
      setError(t('step.required'))
      return
    }
    if (taken.some((resolver) => sameResolver(resolver, next.resolver))) {
      setError(t('editor.duplicate'))
      return
    }
    onApply(next)
    onOpenChange(false)
  }

  const positionItems = (positions.data?.data ?? []).filter((item) => item.archivedAt === null)

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={step ? t('step.editTitle', { number }) : t('step.addTitle')}
      footer={
        <>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {tc('actions.cancel')}
          </Button>
          <Button type="submit" form={formId}>
            {t('step.apply')}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        className="grid gap-5"
        onSubmit={(event) => {
          event.preventDefault()
          apply()
        }}
      >
        <fieldset className="grid gap-1">
          <legend className="mb-2 text-sm font-medium">{t('step.resolver')}</legend>
          {KINDS.map((option) => (
            <label
              key={option}
              className={cn(
                'flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors hover:bg-accent has-focus-visible:outline-2 has-focus-visible:outline-ring lg:min-h-9',
                kind === option && 'bg-primary/10',
              )}
            >
              <input
                type="radio"
                name={name}
                value={option}
                checked={kind === option}
                onChange={() => {
                  setKind(option)
                  setError(undefined)
                }}
                className="size-4 accent-primary"
              />
              {option === 'manager_level_n'
                ? t('resolvers.manager_level_n_choice')
                : t(`resolvers.${option}`)}
            </label>
          ))}
        </fieldset>

        {kind === 'manager_level_n' && (
          <FormField label={t('step.level')} description={t('step.levelHint')}>
            <NativeSelect
              value={String(level)}
              onChange={(event) => setLevel(Number(event.target.value))}
            >
              {LEVELS.map((value) => (
                <option key={value} value={value}>
                  {t('step.levelOption', { level: value })}
                </option>
              ))}
            </NativeSelect>
          </FormField>
        )}
        {kind === 'role' && (
          <FormField label={t('step.role')}>
            <NativeSelect
              value={role}
              onChange={(event) => setRole(event.target.value as (typeof ROLES)[number])}
            >
              {ROLES.map((value) => (
                <option key={value} value={value}>
                  {t(`roles.${value}`)}
                </option>
              ))}
            </NativeSelect>
          </FormField>
        )}
        {kind === 'position' && (
          <FormField label={t('step.position')} error={error}>
            <NativeSelect
              value={position?.id ?? ''}
              onChange={(event) => {
                const picked = positionItems.find((item) => item.id === event.target.value)
                setPosition(picked ? { id: picked.id, title: picked.title } : null)
                setError(undefined)
              }}
            >
              <option value="">{t('step.positionPlaceholder')}</option>
              {position && !positionItems.some((item) => item.id === position.id) && (
                <option value={position.id}>{position.title}</option>
              )}
              {positionItems.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                </option>
              ))}
            </NativeSelect>
          </FormField>
        )}
        {kind === 'user' && (
          <EmployeePickerField
            label={t('step.member')}
            value={member}
            error={error}
            onChange={(picked) => {
              setMember(picked)
              setError(undefined)
            }}
          />
        )}
        {error && kind !== 'position' && kind !== 'user' && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </form>
    </ResponsiveDialog>
  )
}
