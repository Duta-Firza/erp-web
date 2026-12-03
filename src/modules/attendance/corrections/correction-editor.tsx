import { LogInIcon, LogOutIcon, PencilIcon, PlusIcon, Trash2Icon, Undo2Icon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { AttendanceEvent, ClockEventKind } from '@/api/generated/model'
import { FormField } from '@/components/form-field'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import { uuidv7 } from '@/lib/uuid'
import { formatTime } from '../dates'
import {
  type Addition,
  type CorrectionDraft,
  changesOf,
  type EventEdit,
  localParts,
  MAX_CHANGES,
} from './correction-parts'

/** What the time sheet edits: an event's new time, or a new event. */
type SheetTarget =
  | { mode: 'edit'; event: AttendanceEvent }
  | { mode: 'add'; kind: ClockEventKind }
  | undefined

interface TimeSheetProps {
  target: SheetTarget
  initialTime: string
  onClose: () => void
  onSave: (time: string, nextDay: boolean) => void
}

/** The time of a change: a bottom sheet on phones, a dialog from 768 px. */
function TimeSheet({ target, initialTime, onClose, onSave }: TimeSheetProps) {
  const { t } = useTranslation('attendance')
  const { t: tc } = useTranslation()
  const formId = useId()
  const nextDayId = useId()
  const [time, setTime] = useState(initialTime)
  const [nextDay, setNextDay] = useState(false)
  const [error, setError] = useState<string>()
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset for each sheet opened
  useEffect(() => {
    setTime(initialTime)
    setNextDay(false)
    setError(undefined)
  }, [target])

  const kind = target?.mode === 'edit' ? target.event.kind : target?.kind
  const title = !target
    ? ''
    : target.mode === 'edit'
      ? t(kind === 'in' ? 'corrections.sheet.changeIn' : 'corrections.sheet.changeOut')
      : t(kind === 'in' ? 'corrections.sheet.addIn' : 'corrections.sheet.addOut')

  return (
    <ResponsiveDialog
      open={target !== undefined}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={title}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose}>
            {tc('actions.cancel')}
          </Button>
          <Button type="submit" form={formId}>
            {t('corrections.sheet.save')}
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
          if (!/^\d{2}:\d{2}$/.test(time)) {
            setError(t('corrections.sheet.timeRequired'))
            return
          }
          onSave(time, nextDay)
        }}
      >
        <FormField
          label={t('corrections.sheet.time')}
          description={t('corrections.sheet.timeHint')}
          error={error}
          required
        >
          <Input
            type="time"
            className="tabular-nums sm:max-w-40"
            value={time}
            onChange={(event) => {
              setTime(event.target.value)
              setError(undefined)
            }}
          />
        </FormField>
        {target?.mode === 'add' && target.kind === 'out' && (
          <div className="flex items-start justify-between gap-4">
            <div className="grid gap-1">
              <label htmlFor={nextDayId} className="text-sm font-medium">
                {t('corrections.sheet.nextDay')}
              </label>
              <p className="text-sm text-muted-foreground">{t('corrections.sheet.nextDayHint')}</p>
            </div>
            <Switch id={nextDayId} checked={nextDay} onCheckedChange={setNextDay} />
          </div>
        )}
      </form>
    </ResponsiveDialog>
  )
}

interface CorrectionEditorProps {
  /** The day's events, voided ones included (they are not listed). */
  events: readonly AttendanceEvent[]
  timeZone: string
  draft: CorrectionDraft
  onDraftChange: (draft: CorrectionDraft) => void
  disabled?: boolean
}

/**
 * The changes of a correction (ATT-12): the day's active events, each with "Ubah jam" (a void and
 * an addition of the same kind) and "Hapus" (a void), the new events, and "Tambah absen masuk" or
 * "Tambah absen pulang" with a time. At most six changes.
 */
export function CorrectionEditor({
  events,
  timeZone,
  draft,
  onDraftChange,
  disabled = false,
}: CorrectionEditorProps) {
  const { t, i18n } = useTranslation('attendance')
  const language = i18n.resolvedLanguage ?? 'id'
  const [target, setTarget] = useState<SheetTarget>()
  const active = events.filter((event) => !event.voided)
  const kindOf = (id: string) => active.find((event) => event.id === id)?.kind
  const used = changesOf(draft, kindOf).length
  const remaining = MAX_CHANGES - used
  const time = (iso: string) => formatTime(iso, language, timeZone)
  const eventName = (event: AttendanceEvent) =>
    t('corrections.eventLine', { time: time(event.occurredAt), kind: t(`kinds.${event.kind}`) })
  const additionName = (addition: Addition) =>
    t('corrections.addition', { kind: t(`kinds.${addition.kind}`), time: addition.time })

  const setEdit = (eventId: string, edit: EventEdit | undefined) => {
    const edits = new Map(draft.edits)
    if (edit) edits.set(eventId, edit)
    else edits.delete(eventId)
    onDraftChange({ ...draft, edits })
  }

  return (
    <div className="grid min-w-0 gap-5">
      <section aria-label={t('corrections.events')} className="grid gap-2">
        <h2 className="text-sm font-semibold">{t('corrections.events')}</h2>
        {active.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('corrections.noEvents')}</p>
        ) : (
          <ul className="divide-y overflow-hidden rounded-xl border bg-card">
            {active.map((event) => {
              const edit = draft.edits.get(event.id)
              const Icon = event.kind === 'in' ? LogInIcon : LogOutIcon
              const name = eventName(event)
              return (
                <li
                  key={event.id}
                  className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 py-2.5"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <Icon
                      className="mt-0.5 size-5 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <div className="grid min-w-0 gap-0.5">
                      <p
                        className={cn(
                          'text-sm font-medium tabular-nums',
                          edit && 'text-muted-foreground line-through',
                        )}
                      >
                        {name}
                      </p>
                      {edit?.kind === 'time' && (
                        <p className="text-sm font-medium text-primary tabular-nums">
                          {t('corrections.changedTo', { time: edit.time })}
                        </p>
                      )}
                      {edit?.kind === 'void' && (
                        <p className="text-sm text-muted-foreground">{t('corrections.removed')}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {edit ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={disabled}
                        aria-label={t('corrections.undoOf', { event: name })}
                        onClick={() => setEdit(event.id, undefined)}
                      >
                        <Undo2Icon aria-hidden="true" />
                        {t('corrections.undo')}
                      </Button>
                    ) : (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={disabled || remaining < 2}
                          aria-label={t('corrections.changeTimeOf', { event: name })}
                          onClick={() => setTarget({ mode: 'edit', event })}
                        >
                          <PencilIcon aria-hidden="true" />
                          {t('corrections.changeTime')}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={disabled || remaining < 1}
                          aria-label={t('corrections.removeOf', { event: name })}
                          onClick={() => setEdit(event.id, { kind: 'void' })}
                        >
                          <Trash2Icon aria-hidden="true" />
                          {t('corrections.remove')}
                        </Button>
                      </>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {draft.additions.length > 0 && (
        <section aria-label={t('corrections.additions')} className="grid gap-2">
          <h2 className="text-sm font-semibold">{t('corrections.additions')}</h2>
          <ul className="divide-y overflow-hidden rounded-xl border border-primary/40 bg-primary/5">
            {draft.additions.map((addition) => {
              const Icon = addition.kind === 'in' ? LogInIcon : LogOutIcon
              const name = additionName(addition)
              return (
                <li
                  key={addition.key}
                  className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 py-2.5"
                >
                  <p className="flex min-w-0 items-center gap-3 text-sm font-medium">
                    <Icon className="size-5 shrink-0 text-primary" aria-hidden="true" />
                    <span className="tabular-nums">
                      {name}
                      {addition.kind === 'out' && addition.nextDay && (
                        <span className="text-muted-foreground">
                          {' '}
                          ({t('corrections.nextDayShort')})
                        </span>
                      )}
                    </span>
                  </p>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={disabled}
                    aria-label={t('corrections.removeAddition', { event: name })}
                    onClick={() =>
                      onDraftChange({
                        ...draft,
                        additions: draft.additions.filter((item) => item.key !== addition.key),
                      })
                    }
                  >
                    <Trash2Icon aria-hidden="true" />
                    {t('corrections.remove')}
                  </Button>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <div className="grid gap-2 sm:flex sm:flex-wrap">
        <Button
          type="button"
          variant="outline"
          disabled={disabled || remaining < 1}
          onClick={() => setTarget({ mode: 'add', kind: 'in' })}
        >
          <PlusIcon aria-hidden="true" />
          {t('corrections.addIn')}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={disabled || remaining < 1}
          onClick={() => setTarget({ mode: 'add', kind: 'out' })}
        >
          <PlusIcon aria-hidden="true" />
          {t('corrections.addOut')}
        </Button>
      </div>
      {remaining < 1 && (
        <p className="text-sm text-muted-foreground">
          {t('corrections.tooMany', { max: MAX_CHANGES })}
        </p>
      )}

      <TimeSheet
        target={target}
        initialTime={
          target?.mode === 'edit'
            ? localParts(new Date(target.event.occurredAt), timeZone).time
            : ''
        }
        onClose={() => setTarget(undefined)}
        onSave={(value, nextDay) => {
          if (target?.mode === 'edit') setEdit(target.event.id, { kind: 'time', time: value })
          else if (target?.mode === 'add') {
            onDraftChange({
              ...draft,
              additions: [
                ...draft.additions,
                { key: uuidv7(), kind: target.kind, time: value, nextDay },
              ],
            })
          }
          setTarget(undefined)
        }}
      />
    </div>
  )
}
