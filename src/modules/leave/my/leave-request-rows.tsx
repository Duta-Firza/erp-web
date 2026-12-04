import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import type { LeaveRequest } from '@/api/generated/model'
import { StatusBadge } from '@/components/status-badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatDayRange } from '@/lib/format'
import { formatDays, LeaveColorDot } from '../leave-parts'
import { LeaveStatusBadge } from '../requests/leave-request-page'

/** "Menunggu persetujuan Andi Pratama (langkah 1 dari 2)" while a request waits; else nothing. */
export function useWaitingLine(): (request: LeaveRequest) => string | undefined {
  const { t } = useTranslation('leave')
  return (request) => {
    const approval = request.approval
    if (request.status !== 'pending' || !approval || approval.pendingApprovers.length === 0) {
      return undefined
    }
    const names = approval.pendingApprovers.map((person) => person.fullName).join(', ')
    return approval.currentStep
      ? t('my.waiting', { names, step: approval.currentStep, total: approval.totalSteps })
      : t('my.waitingNoStep', { names })
  }
}

interface LeaveRequestRowsProps {
  requests: readonly LeaveRequest[]
  code: string
  label: string
  /** A table from 1024 px; cards otherwise. */
  table: boolean
}

/**
 * Leave requests (LEV-06): the type with its colour, the dates, the counted days and the status,
 * who it waits for, and "Dicatat oleh HR" for leave HR recorded. Each opens the LEV-05 detail.
 */
export function LeaveRequestRows({ requests, code, label, table }: LeaveRequestRowsProps) {
  const { t, i18n } = useTranslation('leave')
  const language = i18n.resolvedLanguage ?? 'id'
  const waiting = useWaitingLine()
  const days = (request: LeaveRequest) =>
    t('request.days', { count: request.daysCount, days: formatDays(request.daysCount, language) })
  const dates = (request: LeaveRequest) =>
    formatDayRange(request.startDate, request.endDate, language)

  if (table) {
    return (
      <div className="overflow-hidden rounded-xl border bg-card">
        <Table aria-label={label} className="table-fixed">
          <TableHeader>
            <TableRow>
              <TableHead className="w-[26%] px-4">{t('my.columns.type')}</TableHead>
              <TableHead>{t('my.columns.dates')}</TableHead>
              <TableHead className="w-24">{t('my.columns.days')}</TableHead>
              <TableHead className="w-32">{t('my.columns.status')}</TableHead>
              <TableHead className="w-[24%] px-4">{t('my.columns.waiting')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {requests.map((request) => (
              <TableRow key={request.id} className="align-top">
                <TableCell className="px-4 whitespace-normal">
                  <Link
                    to="/$company/leave/requests/$requestId"
                    params={{ company: code, requestId: request.id }}
                    className="flex min-w-0 items-center gap-2 font-medium underline-offset-4 hover:underline"
                  >
                    <LeaveColorDot color={request.leaveType.color} />
                    <span className="break-words">{request.leaveType.name}</span>
                  </Link>
                  {request.origin === 'hr' && (
                    <span className="mt-1 block text-xs text-muted-foreground">
                      {t('detail.recordedByHr')}
                    </span>
                  )}
                </TableCell>
                <TableCell className="whitespace-normal tabular-nums">{dates(request)}</TableCell>
                <TableCell className="tabular-nums">{days(request)}</TableCell>
                <TableCell>
                  <LeaveStatusBadge status={request.status} />
                </TableCell>
                <TableCell className="px-4 text-sm whitespace-normal">
                  {request.status === 'pending' && request.approval
                    ? request.approval.pendingApprovers.map((person) => person.fullName).join(', ')
                    : '—'}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    )
  }
  return (
    <ul aria-label={label} className="grid gap-3 md:grid-cols-2">
      {requests.map((request) => (
        <li key={request.id} className="min-w-0">
          <Link
            to="/$company/leave/requests/$requestId"
            params={{ company: code, requestId: request.id }}
            className="grid h-full min-w-0 content-start gap-1.5 rounded-xl border bg-card p-4 transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <div className="flex min-w-0 items-start justify-between gap-2">
              <span className="flex min-w-0 items-center gap-2 font-medium">
                <LeaveColorDot color={request.leaveType.color} />
                <span className="truncate">{request.leaveType.name}</span>
              </span>
              <LeaveStatusBadge status={request.status} />
            </div>
            <p className="text-sm tabular-nums">
              {dates(request)} · {days(request)}
            </p>
            {waiting(request) && (
              <p className="text-sm text-muted-foreground">{waiting(request)}</p>
            )}
            {request.origin === 'hr' && (
              <StatusBadge status="info" className="justify-self-start">
                {t('detail.recordedByHr')}
              </StatusBadge>
            )}
          </Link>
        </li>
      ))}
    </ul>
  )
}
