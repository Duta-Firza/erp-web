import { keepPreviousData } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowLeftIcon, ClipboardPenIcon, FilePenLineIcon, UserXIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  useGetEmployeeAttendanceDay,
  useGetEmployeeAttendanceMonth,
} from '@/api/generated/endpoints/attendance/attendance'
import { useGetDirectoryProfile } from '@/api/generated/endpoints/directory/directory'
import { isApiProblem } from '@/api/problem'
import { useActiveCompany } from '@/app/navigation'
import { Avatar } from '@/components/avatar'
import { EmptyState } from '@/components/empty-state'
import { MonthSwitcher } from '@/components/month-switcher'
import { QueryStates } from '@/components/query-states'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { mediaQueries } from '@/lib/media'
import { refetchOnImageError } from '@/lib/presigned-image'
import { useMediaQuery } from '@/lib/use-media-query'
import { useCan } from '@/modules/iam/permissions'
import { todayIn } from '@/modules/people/dates'
import { DayDetailFrame } from '../days/day-detail'
import { HrClockOutSheet, type IncompleteDay } from '../days/hr-clock-out-sheet'
import { monthIn } from '../days/month'
import { MonthView, storedMonthView } from '../days/month-view'
import type { MyAttendanceSearch } from '../my/my-attendance-page'
import { lastTeamSearch } from './team-attendance-page'

interface TeamMemberPageProps {
  employeeId: string
  search: MyAttendanceSearch
  onSearchChange: (search: MyAttendanceSearch) => void
}

/**
 * A team member's month (ATT-09), with the views of My attendance: the summary, the calendar or
 * the list, and a day's detail with the coordinates (each such view is audited by the API).
 */
export function TeamMemberPage({ employeeId, search, onSearchChange }: TeamMemberPageProps) {
  const { t } = useTranslation('attendance')
  const company = useActiveCompany()
  const isTablet = useMediaQuery(mediaQueries.md)
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const [view, setView] = useState(storedMonthView)
  const profile = useGetDirectoryProfile(employeeId, { query: { retry: false } })
  const month = useGetEmployeeAttendanceMonth(
    employeeId,
    search.month ? { month: search.month } : undefined,
    { query: { placeholderData: keepPreviousData } },
  )
  const day = useGetEmployeeAttendanceDay(employeeId, search.day ?? '', {
    query: { enabled: Boolean(search.day) },
  })
  const data = month.data
  const timezone = data?.timezone ?? 'Asia/Jakarta'
  const code = company?.code.toLowerCase() ?? ''
  const notInScope = isApiProblem(month.error) && month.error.status === 404
  const can = useCan()
  const canRecordOut = Boolean(company && can('attendance.event.manage', company.id))
  const [hrDay, setHrDay] = useState<IncompleteDay>()

  return (
    <div className="grid min-w-0 gap-5">
      <div className="grid gap-3">
        <Button variant="ghost" className="-ml-3 justify-self-start text-muted-foreground" asChild>
          <Link
            to="/$company/attendance/team"
            params={{ company: code }}
            search={company ? lastTeamSearch(company.id) : {}}
          >
            <ArrowLeftIcon aria-hidden="true" />
            {t('team.back')}
          </Link>
        </Button>
        {profile.data && (
          <div className="flex min-w-0 items-center gap-3">
            <Avatar
              name={profile.data.fullName}
              src={profile.data.avatarUrl}
              onImageError={refetchOnImageError(profile)}
              decorative
            />
            <div className="min-w-0">
              <h2 className="truncate text-xl font-semibold">{profile.data.fullName}</h2>
              {profile.data.primaryPosition && (
                <p className="truncate text-sm text-muted-foreground">
                  {profile.data.primaryPosition.title}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
      {notInScope ? (
        <EmptyState icon={UserXIcon} title={t('team.notInScope')} />
      ) : (
        <>
          <MonthSwitcher
            label={t('days.monthLabel')}
            month={search.month ?? data?.month}
            min={data?.employment.joinDate.slice(0, 7)}
            max={monthIn(timezone)}
            onMonthChange={(next) => onSearchChange({ month: next })}
          />
          <QueryStates
            query={month}
            loading={<Skeleton className="h-72 w-full rounded-xl" aria-busy="true" />}
          >
            {data &&
              (data.days.length === 0 ? (
                <EmptyState
                  illustration="empty"
                  title={t('days.emptyMonth')}
                  description={t('days.emptyMonthDescription')}
                />
              ) : (
                <MonthView
                  data={data}
                  today={todayIn(timezone)}
                  view={view}
                  onViewChange={setView}
                  selected={search.day}
                  onSelect={(date) => onSearchChange({ ...search, day: date })}
                  isTablet={isTablet}
                  isDesktop={isDesktop}
                  detail={(variant) => (
                    <DayDetailFrame
                      // The sheet steps aside while HR records a clock-out over it.
                      date={variant === 'sheet' && hrDay ? undefined : search.day}
                      variant={variant}
                      onClose={() => onSearchChange({ ...search, day: undefined })}
                      query={day}
                      perspective="other"
                      actions={
                        canRecordOut &&
                        day.data &&
                        day.data.day.date <= todayIn(day.data.day.timezone) && (
                          <div className="grid gap-2 sm:flex sm:flex-wrap">
                            {day.data.day.status === 'incomplete' && (
                              <Button
                                type="button"
                                variant="outline"
                                onClick={() => {
                                  const detail = day.data
                                  if (!detail) return
                                  setHrDay({
                                    employeeId,
                                    employeeName: profile.data?.fullName ?? '',
                                    date: detail.day.date,
                                    firstInAt: detail.day.firstInAt,
                                    timezone: detail.day.timezone,
                                    pendingCorrection: detail.correction?.status === 'pending',
                                  })
                                }}
                              >
                                <ClipboardPenIcon aria-hidden="true" />
                                {t('hrClockOut.open')}
                              </Button>
                            )}
                            <Button variant="outline" asChild>
                              <Link
                                to="/$company/attendance/corrections/new"
                                params={{ company: code }}
                                search={{ employeeId, date: day.data.day.date }}
                              >
                                <FilePenLineIcon aria-hidden="true" />
                                {t('days.correction.hrOpen')}
                              </Link>
                            </Button>
                          </div>
                        )
                      }
                    />
                  )}
                />
              ))}
          </QueryStates>
        </>
      )}
      <HrClockOutSheet day={hrDay} onClose={() => setHrDay(undefined)} />
    </div>
  )
}
