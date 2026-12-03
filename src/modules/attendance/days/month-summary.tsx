import { useTranslation } from 'react-i18next'
import type { AttendanceMonthSummary } from '@/api/generated/model'
import { Card, CardContent } from '@/components/ui/card'
import { useHoursMinutes } from './day-parts'

/**
 * The month's summary up to today (ATT-08): Hadir, Terlambat, Pulang cepat, Tidak hadir, Tidak
 * lengkap, Cuti (ATT-13, in steps of 0.5), total worked hours and holidays. Two columns on phones,
 * four on tablets, one row from 1280 px.
 */
export function MonthSummaryTiles({ summary }: { summary: AttendanceMonthSummary }) {
  const { t } = useTranslation('attendance')
  const hours = useHoursMinutes()
  const tiles = [
    { id: 'present', value: t('days.dayCount', { count: summary.presentDays }) },
    {
      id: 'late',
      value: t('days.dayCount', { count: summary.lateDays }),
      hint:
        summary.lateMinutes > 0
          ? t('days.minutesTotal', { minutes: summary.lateMinutes })
          : undefined,
    },
    { id: 'earlyOut', value: t('days.dayCount', { count: summary.earlyOutDays }) },
    { id: 'absent', value: t('days.dayCount', { count: summary.absentDays }) },
    { id: 'incomplete', value: t('days.dayCount', { count: summary.incompleteDays }) },
    { id: 'onLeave', value: t('days.dayCount', { count: summary.onLeaveDays }) },
    { id: 'worked', value: hours(summary.workedMinutes) },
    { id: 'holiday', value: t('days.dayCount', { count: summary.holidayDays }) },
  ] as const

  return (
    <ul
      aria-label={t('days.summary.label')}
      className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8"
    >
      {tiles.map((tile) => (
        <li key={tile.id}>
          <Card size="sm" className="h-full gap-0">
            <CardContent className="grid gap-0.5">
              <p className="text-xs font-medium text-muted-foreground">
                {t(`days.summary.${tile.id}`)}
              </p>
              <p className="text-lg font-semibold tracking-tight text-pretty tabular-nums">
                {tile.value}
              </p>
              {'hint' in tile && tile.hint && (
                <p className="text-xs text-muted-foreground tabular-nums">{tile.hint}</p>
              )}
            </CardContent>
          </Card>
        </li>
      ))}
    </ul>
  )
}
