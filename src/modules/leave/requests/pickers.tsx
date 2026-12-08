import { keepPreviousData } from '@tanstack/react-query'
import { SearchIcon, UserRoundIcon, XIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useListDirectory } from '@/api/generated/endpoints/directory/directory'
import type { MyLeaveTypeList } from '@/api/generated/model'
import { Avatar } from '@/components/avatar'
import { EmptyState } from '@/components/empty-state'
import { List, ListItem } from '@/components/list'
import { QueryStates } from '@/components/query-states'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { useDebouncedValue } from '@/lib/use-debounced-value'
import { cn } from '@/lib/utils'
import { formatDay } from '@/modules/people/dates'
import { groupByCategory, LeaveColorDot } from '../leave-parts'

export type RequestableType = MyLeaveTypeList[number]

interface TypePickerProps {
  types: readonly RequestableType[]
  value: RequestableType | undefined
  onChange: (type: RequestableType) => void
  error?: string
  disabled?: boolean
}

/**
 * The leave type field (LEV-04): the chosen type, and a sheet that lists the requestable types by
 * category with their colour, rule line and description. A type the employee is not yet eligible
 * for shows "Berhak mulai …" and cannot be picked.
 */
export function TypePicker({ types, value, onChange, error, disabled }: TypePickerProps) {
  const { t, i18n } = useTranslation('leave')
  const language = i18n.resolvedLanguage ?? 'id'
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <fieldset className="grid min-w-0 gap-2" aria-describedby={error ? `${id}-error` : undefined}>
      <legend className="mb-2 text-sm font-medium">
        {t('request.type')}
        <span aria-hidden="true" className="ml-1 text-destructive">
          *
        </span>
      </legend>
      <div
        className={cn(
          'flex min-h-11 min-w-0 items-center gap-2 rounded-md border border-input px-3 py-1.5 lg:min-h-9',
          error && 'border-destructive',
        )}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2 text-base lg:text-sm">
          {value ? (
            <>
              <LeaveColorDot color={value.color} />
              <span className="min-w-0 truncate">{value.name}</span>
            </>
          ) : (
            <span className="text-muted-foreground">{t('request.typeChoose')}</span>
          )}
        </span>
        <Button type="button" variant="ghost" disabled={disabled} onClick={() => setOpen(true)}>
          {value ? t('request.typeChange') : t('request.typeChoose')}
        </Button>
      </div>
      {value && <p className="text-sm text-muted-foreground">{value.ruleLine}</p>}
      {error && (
        <p id={`${id}-error`} className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
      <ResponsiveDialog open={open} onOpenChange={setOpen} title={t('request.typeSheet')}>
        <div className="grid gap-5">
          {groupByCategory(types).map((group) => (
            <section key={group.category} className="grid gap-2">
              <h3 className="text-sm font-semibold text-muted-foreground">
                {t(`categories.${group.category}`)}
              </h3>
              <ul className="grid gap-2">
                {group.items.map((type) => {
                  const gender =
                    type.rules.eligibleGender === 'female'
                      ? t('request.femaleOnly')
                      : type.rules.eligibleGender === 'male'
                        ? t('request.maleOnly')
                        : undefined
                  return (
                    <li key={type.id}>
                      <button
                        type="button"
                        disabled={!type.eligible}
                        aria-current={value?.id === type.id ? 'true' : undefined}
                        onClick={() => {
                          onChange(type)
                          setOpen(false)
                        }}
                        className={cn(
                          'grid w-full gap-1 rounded-xl border p-3 text-left transition-colors hover:bg-accent focus-visible:outline-offset-[-2px] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-transparent',
                          value?.id === type.id && 'border-primary',
                        )}
                      >
                        <span className="flex items-center gap-2 font-medium">
                          <LeaveColorDot color={type.color} />
                          {type.name}
                        </span>
                        <span className="text-sm text-muted-foreground">{type.ruleLine}</span>
                        {type.description && (
                          <span className="text-sm text-pretty text-muted-foreground">
                            {type.description}
                          </span>
                        )}
                        {gender && <span className="text-sm text-muted-foreground">{gender}</span>}
                        {!type.eligible && (
                          <span className="text-sm font-medium text-warning">
                            {t('request.eligibleFrom', {
                              date: formatDay(type.eligibleFrom, language),
                            })}
                          </span>
                        )}
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>
      </ResponsiveDialog>
    </fieldset>
  )
}

/** A colleague chosen from the directory. */
export interface PickedColleague {
  employeeId: string
  fullName: string
}

interface ColleaguePickerProps {
  label: string
  description?: string
  value: PickedColleague | null
  onChange: (value: PickedColleague | null) => void
  error?: string
  disabled?: boolean
}

/**
 * A colleague from the directory (PPL-03), which every employee may read: the handover person of a
 * leave (LEV-04). The search opens in a bottom sheet on phones.
 */
export function ColleaguePicker({
  label,
  description,
  value,
  onChange,
  error,
  disabled,
}: ColleaguePickerProps) {
  const { t } = useTranslation('leave')
  const { t: tp } = useTranslation('people')
  const id = useId()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const debounced = useDebouncedValue(query.trim())
  const people = useListDirectory(
    { query: debounced || undefined, limit: 20 },
    { query: { enabled: open, placeholderData: keepPreviousData } },
  )
  const items = people.data?.data ?? []
  return (
    <fieldset
      className="grid min-w-0 gap-2"
      aria-describedby={description ? `${id}-hint` : undefined}
    >
      <legend className="mb-2 text-sm font-medium">{label}</legend>
      <div
        className={cn(
          'flex min-h-11 min-w-0 flex-wrap items-center gap-2 rounded-md border border-input px-3 py-1.5 lg:min-h-9',
          error && 'border-destructive',
        )}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2 text-base lg:text-sm">
          {value ? (
            <>
              <Avatar name={value.fullName} size="sm" decorative />
              <span className="min-w-0 truncate">{value.fullName}</span>
            </>
          ) : (
            <>
              <UserRoundIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="text-muted-foreground">{tp('picker.none')}</span>
            </>
          )}
        </span>
        {!disabled && (
          <span className="flex shrink-0 gap-1">
            <Button type="button" variant="ghost" onClick={() => setOpen(true)}>
              {value ? tp('picker.change') : tp('picker.choose')}
            </Button>
            {value && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`${tp('picker.clear')}: ${label}`}
                onClick={() => onChange(null)}
              >
                <XIcon aria-hidden="true" />
              </Button>
            )}
          </span>
        )}
      </div>
      {description && (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {description}
        </p>
      )}
      {error && <p className="text-sm font-medium text-destructive">{error}</p>}
      <ResponsiveDialog
        open={open}
        onOpenChange={(next) => {
          if (!next) setQuery('')
          setOpen(next)
        }}
        title={label}
      >
        <div className="grid min-w-0 gap-4">
          <div className="grid gap-2">
            <Label htmlFor={`${id}-search`}>{t('request.handoverSearch')}</Label>
            <div className="relative">
              <SearchIcon
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id={`${id}-search`}
                type="search"
                inputMode="search"
                autoComplete="off"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className="pl-9 lg:pl-8"
              />
            </div>
          </div>
          <QueryStates
            compact
            query={people}
            loading={<Skeleton className="h-32 w-full" aria-busy="true" />}
          >
            {items.length === 0 ? (
              <EmptyState title={t('request.handoverEmpty')} className="py-8" />
            ) : (
              <List>
                {items.map((person) => (
                  <ListItem
                    key={person.employeeId}
                    leading={
                      <Avatar name={person.fullName} src={person.avatarUrl} size="md" decorative />
                    }
                    title={person.fullName}
                    description={person.primaryPosition?.title}
                    onClick={() => {
                      onChange({ employeeId: person.employeeId, fullName: person.fullName })
                      setOpen(false)
                      setQuery('')
                    }}
                  />
                ))}
              </List>
            )}
          </QueryStates>
        </div>
      </ResponsiveDialog>
    </fieldset>
  )
}
