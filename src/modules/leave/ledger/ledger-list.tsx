import type { LucideIcon } from 'lucide-react'
import {
  ArrowRightLeftIcon,
  CalendarMinusIcon,
  CalendarPlusIcon,
  FlameIcon,
  GiftIcon,
  PencilIcon,
  Undo2Icon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { LeaveLedger, LeaveLedgerEntriesItem } from '@/api/generated/model'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { formatMonth } from '@/modules/attendance/dates'
import { formatDay } from '@/modules/people/dates'
import { formatDays } from '../leave-parts'

const entryIcons: Record<LeaveLedgerEntriesItem['entryType'], LucideIcon> = {
  grant: GiftIcon,
  accrual: CalendarPlusIcon,
  usage: CalendarMinusIcon,
  adjustment: PencilIcon,
  carry_over: ArrowRightLeftIcon,
  expiry: FlameIcon,
  reversal: Undo2Icon,
}

/** "+12", "−3", "+0,5": a signed number of days. */
export function signedDays(days: number, language: string): string {
  const value = formatDays(Math.abs(days), language)
  return days > 0 ? `+${value}` : `−${value}`
}

function groupByMonth(entries: readonly LeaveLedgerEntriesItem[]) {
  const groups = new Map<string, LeaveLedgerEntriesItem[]>()
  for (const entry of entries) {
    const month = entry.effectiveDate.slice(0, 7)
    const list = groups.get(month)
    if (list) list.push(entry)
    else groups.set(month, [entry])
  }
  return [...groups]
}

interface LedgerListProps {
  ledger: LeaveLedger
  /** Desktop shows a table (date, label, days, running balance). */
  table: boolean
}

/**
 * The ledger of one type and leave year (LEV-03), oldest first: rows grouped by month with an icon
 * for the entry type, the readable label, the date, "+12" or "−3" and the running balance. A table
 * on desktop. Used by "Cuti saya" (LEV-06) and the HR employee page (LEV-08).
 */
export function LedgerList({ ledger, table }: LedgerListProps) {
  const { t, i18n } = useTranslation('leave')
  const language = i18n.resolvedLanguage ?? 'id'
  if (ledger.entries.length === 0) {
    return <p className="text-sm text-muted-foreground">{t('ledger.empty')}</p>
  }
  const amount = (entry: LeaveLedgerEntriesItem) => (
    <span
      className={cn(
        'font-medium tabular-nums',
        entry.days > 0 ? 'text-success' : 'text-foreground',
      )}
    >
      {signedDays(entry.days, language)}
    </span>
  )

  if (table) {
    return (
      <div className="overflow-hidden rounded-xl border bg-card">
        <Table aria-label={t('ledger.label')}>
          <TableHeader>
            <TableRow>
              <TableHead className="px-4">{t('ledger.columns.date')}</TableHead>
              <TableHead>{t('ledger.columns.entry')}</TableHead>
              <TableHead className="text-right">{t('ledger.columns.days')}</TableHead>
              <TableHead className="px-4 text-right">{t('ledger.columns.balance')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {ledger.entries.map((entry) => (
              <TableRow key={entry.id}>
                <TableCell className="px-4 align-top tabular-nums">
                  {formatDay(entry.effectiveDate, language)}
                </TableCell>
                <TableCell className="align-top whitespace-normal">
                  <p>{entry.label}</p>
                  {entry.note && <p className="text-sm text-muted-foreground">{entry.note}</p>}
                </TableCell>
                <TableCell className="text-right align-top">{amount(entry)}</TableCell>
                <TableCell className="px-4 text-right align-top tabular-nums">
                  {formatDays(entry.runningBalance, language)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    )
  }
  return (
    <div className="grid gap-4" aria-label={t('ledger.label')} role="group">
      {groupByMonth(ledger.entries).map(([month, entries]) => (
        <section key={month} className="grid gap-2">
          <h3 className="text-sm font-semibold text-muted-foreground">
            {formatMonth(month, language)}
          </h3>
          <ul className="divide-y overflow-hidden rounded-xl border bg-card">
            {entries.map((entry) => {
              const Icon = entryIcons[entry.entryType]
              return (
                <li key={entry.id} className="flex items-start gap-3 px-4 py-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-pretty">{entry.label}</p>
                    <p className="text-sm text-muted-foreground">
                      {formatDay(entry.effectiveDate, language)}
                      {entry.note && ` · ${entry.note}`}
                    </p>
                  </div>
                  <div className="shrink-0 text-right text-sm">
                    {amount(entry)}
                    <p className="text-muted-foreground tabular-nums">
                      {t('ledger.balance', { days: formatDays(entry.runningBalance, language) })}
                    </p>
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}
