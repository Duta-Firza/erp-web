import { useTranslation } from 'react-i18next'
import type { EmploymentStatus } from '@/api/generated/model'
import { StatusBadge } from '@/components/status-badge'
import { formatDay } from './dates'

interface EmploymentStatusBadgeProps {
  employee: { status: EmploymentStatus; endDate: string | null }
  /** Leaves the end date out ("Aktif" instead of "Berakhir 31 Des 2026") in tight rows. */
  compact?: boolean
}

/** Aktif, Berakhir, or "Berakhir <date>" while an end date is pending. */
export function EmploymentStatusBadge({ employee, compact = false }: EmploymentStatusBadgeProps) {
  const { t, i18n } = useTranslation('people')
  if (employee.status === 'ended')
    return <StatusBadge status="neutral">{t('status.ended')}</StatusBadge>
  if (employee.endDate && !compact) {
    return (
      <StatusBadge status="warning">
        {t('status.ending', { date: formatDay(employee.endDate, i18n.resolvedLanguage ?? 'id') })}
      </StatusBadge>
    )
  }
  return (
    <StatusBadge status={employee.endDate ? 'warning' : 'success'}>
      {t('status.active')}
    </StatusBadge>
  )
}
