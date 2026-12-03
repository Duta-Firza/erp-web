import { Link } from '@tanstack/react-router'
import {
  ArrowLeftIcon,
  CalendarClockIcon,
  PencilIcon,
  UserMinusIcon,
  UserXIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useGetEmployee } from '@/api/generated/endpoints/employees/employees'
import type { Employee } from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'
import { useActiveCompany } from '@/app/navigation'
import { Avatar } from '@/components/avatar'
import { EmptyState } from '@/components/empty-state'
import { PageHeader } from '@/components/page-header'
import { NoAccessState, QueryStates } from '@/components/query-states'
import { StatusBadge } from '@/components/status-badge'
import { StickyActionBar } from '@/components/sticky-action-bar'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { refetchOnImageError } from '@/lib/presigned-image'
import { useDocumentTitle } from '@/lib/use-document-title'
import { EmployeeScheduleSection } from '@/modules/attendance/schedules/employee-schedule-section'
import { EmployeeAccountCard } from '@/modules/iam/invitations/employee-account-card'
import { useCan } from '@/modules/iam/permissions'
import { AccountStatusBadge } from './account-status-badge'
import { formatDay } from './dates'
import { EmployeePositions } from './employee-positions'
import { EmploymentStatusBadge } from './employment-status-badge'
import { EndEmploymentDialog } from './end-employment-dialog'

export type EmployeeTab = 'employment' | 'positions' | 'schedule'

interface EmployeeDetailPageProps {
  employeeId: string
  tab: EmployeeTab
  onTabChange: (tab: EmployeeTab) => void
}

/** One employee (PPL-01): the employment record and the positions, with edit and end. */
export function EmployeeDetailPage({ employeeId, tab, onTabChange }: EmployeeDetailPageProps) {
  const { t } = useTranslation('people')
  const company = useActiveCompany()
  const can = useCan()
  const employee = useGetEmployee(employeeId, {
    query: { enabled: Boolean(company && can('people.employee.read', company.id)) },
  })

  if (!company || !can('people.employee.read', company.id)) {
    return (
      <>
        <PageHeader title={t('list.title')} />
        <NoAccessState />
      </>
    )
  }
  const code = company.code.toLowerCase()
  const back = (
    <Button variant="ghost" className="-ml-3 mb-2 text-muted-foreground" asChild>
      <Link to="/$company/people" params={{ company: code }}>
        <ArrowLeftIcon aria-hidden="true" />
        {t('detail.back')}
      </Link>
    </Button>
  )
  if (employee.data) {
    return (
      <>
        {back}
        <EmployeeDetail
          employee={employee.data}
          code={code}
          canManage={can('people.employee.manage', company.id)}
          canInvite={can('iam.invitation.manage', company.id)}
          canReadSchedule={can('attendance.schedule.read', company.id)}
          canManageSchedule={can('attendance.schedule.manage', company.id)}
          tab={tab}
          onTabChange={onTabChange}
          onImageError={refetchOnImageError(employee)}
        />
      </>
    )
  }
  const notFound = isApiProblem(employee.error) && employee.error.status === 404
  return (
    <>
      {back}
      {notFound ? (
        <>
          <PageHeader title={t('detail.notFound')} />
          <EmptyState icon={UserXIcon} title={t('detail.notFound')} />
        </>
      ) : (
        <QueryStates
          query={employee}
          loading={
            <div className="grid gap-4" aria-busy="true">
              <Skeleton className="h-16 w-2/3 rounded-xl" />
              <Skeleton className="h-64 w-full rounded-xl" />
            </div>
          }
        >
          {null}
        </QueryStates>
      )}
    </>
  )
}

interface EmployeeDetailProps {
  employee: Employee
  code: string
  canManage: boolean
  canInvite: boolean
  /** The "Jadwal kerja" tab (ATT-02). */
  canReadSchedule: boolean
  canManageSchedule: boolean
  tab: EmployeeTab
  onTabChange: (tab: EmployeeTab) => void
  /** The photo failed to load (its presigned URL expired): refetch the employee. */
  onImageError: () => void
}

function EmployeeDetail({
  employee,
  code,
  canManage,
  canInvite,
  canReadSchedule,
  canManageSchedule,
  tab,
  onTabChange,
  onImageError,
}: EmployeeDetailProps) {
  const { t, i18n } = useTranslation('people')
  const [ending, setEnding] = useState(false)
  const language = i18n.resolvedLanguage ?? 'id'
  useDocumentTitle(employee.person.fullName)
  const active = employee.status === 'active'
  const pendingEnd = active && employee.endDate !== null

  const editButton = canManage && active && (
    <Button variant="outline" asChild>
      <Link
        to="/$company/people/$employeeId/edit"
        params={{ company: code, employeeId: employee.id }}
      >
        <PencilIcon aria-hidden="true" />
        {t('detail.edit')}
      </Link>
    </Button>
  )
  const endButton = canManage && active && !pendingEnd && (
    <Button
      type="button"
      variant="outline"
      className="text-destructive"
      onClick={() => setEnding(true)}
    >
      <UserMinusIcon aria-hidden="true" />
      {t('detail.end')}
    </Button>
  )

  return (
    <>
      <div className="mb-6 flex min-w-0 flex-col gap-4 md:mb-8 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          <Avatar
            name={employee.person.fullName}
            src={employee.person.avatarUrl}
            onImageError={onImageError}
            size="lg"
            decorative
          />
          <div className="min-w-0 space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight break-words md:text-3xl">
              {employee.person.fullName}
            </h1>
            <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <span className="tabular-nums">{employee.employeeNo}</span>
              <EmploymentStatusBadge employee={employee} />
              <AccountStatusBadge employee={employee} />
              {/* The account status says "Nonaktif" itself (IAM-04). */}
              {employee.person.accountStatus === 'disabled' &&
                employee.accountStatus !== 'disabled' && (
                  <StatusBadge status="warning">{t('detail.accountDisabled')}</StatusBadge>
                )}
            </p>
          </div>
        </div>
        {(editButton || endButton) && (
          <div className="hidden flex-wrap gap-2 md:flex">
            {editButton}
            {endButton}
          </div>
        )}
      </div>

      {pendingEnd && employee.endDate && (
        <p className="mb-4 flex items-start gap-2 rounded-lg bg-warning/12 px-3 py-2.5 text-sm font-medium text-warning">
          <CalendarClockIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t('detail.endingNotice', { date: formatDay(employee.endDate, language) })}
        </p>
      )}
      {employee.status === 'ended' && employee.endDate && (
        <p className="mb-4 rounded-lg bg-muted px-3 py-2.5 text-sm text-muted-foreground">
          {t('detail.endedNotice', { date: formatDay(employee.endDate, language) })}
        </p>
      )}

      {/* Without the schedule permission, ?tab=schedule shows the employment tab. */}
      <Tabs
        value={tab === 'schedule' && !canReadSchedule ? 'employment' : tab}
        onValueChange={(value) => onTabChange(value as EmployeeTab)}
      >
        <TabsList aria-label={t('detail.tabs')} className="w-full md:w-fit">
          <TabsTrigger value="employment" className="md:px-4">
            {t('detail.employment')}
          </TabsTrigger>
          <TabsTrigger value="positions" className="md:px-4">
            {t('detail.positions')}
          </TabsTrigger>
          {canReadSchedule && (
            <TabsTrigger value="schedule" className="md:px-4">
              {t('detail.schedule')}
            </TabsTrigger>
          )}
        </TabsList>
        <TabsContent value="employment" className="grid max-w-3xl gap-4 pt-4">
          {active && <EmployeeAccountCard employee={employee} canManage={canInvite} />}
          <EmploymentRecord employee={employee} />
        </TabsContent>
        <TabsContent value="positions" className="pt-4">
          <EmployeePositions employee={employee} canManage={canManage && active} />
        </TabsContent>
        {canReadSchedule && (
          <TabsContent value="schedule" className="pt-4">
            <EmployeeScheduleSection employee={employee} canManage={canManageSchedule && active} />
          </TabsContent>
        )}
      </Tabs>

      {(editButton || endButton) && (
        <div className="md:hidden">
          <StickyActionBar>
            {editButton}
            {endButton}
          </StickyActionBar>
        </div>
      )}
      {canManage && (
        <EndEmploymentDialog open={ending} onOpenChange={setEnding} employee={employee} />
      )}
    </>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-4">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm break-words">{children}</dd>
    </div>
  )
}

/** The employment record, read-only: person, employment and placement. */
export function EmploymentRecord({ employee }: { employee: Employee }) {
  const { t, i18n } = useTranslation('people')
  const language = i18n.resolvedLanguage ?? 'id'
  return (
    <div className="grid max-w-3xl gap-4">
      <Card>
        <CardContent>
          <h2 className="mb-4 text-base font-semibold">{t('detail.person')}</h2>
          <dl className="grid gap-3">
            <Row label={t('detail.email')}>{employee.person.email}</Row>
            <Row label={t('detail.phone')}>{employee.person.phone ?? '—'}</Row>
          </dl>
        </CardContent>
      </Card>
      <Card>
        <CardContent>
          <h2 className="mb-4 text-base font-semibold">{t('detail.employment')}</h2>
          <dl className="grid gap-3">
            <Row label={t('detail.employeeNo')}>
              <span className="tabular-nums">{employee.employeeNo}</span>
            </Row>
            <Row label={t('detail.employmentType')}>
              {t(`employmentType.${employee.employmentType}`)}
            </Row>
            <Row label={t('detail.workArrangement')}>
              {t(`workArrangement.${employee.workArrangement}`)}
            </Row>
            <Row label={t('detail.joinDate')}>{formatDay(employee.joinDate, language)}</Row>
            {employee.contractEndDate && (
              <Row label={t('detail.contractEndDate')}>
                {formatDay(employee.contractEndDate, language)}
              </Row>
            )}
            {employee.endDate && (
              <Row label={t('detail.endDate')}>{formatDay(employee.endDate, language)}</Row>
            )}
            {employee.endReason && (
              <Row label={t('detail.endReason')}>{t(`endReason.${employee.endReason}`)}</Row>
            )}
          </dl>
        </CardContent>
      </Card>
      <Card>
        <CardContent>
          <h2 className="mb-4 text-base font-semibold">{t('form.sections.placement')}</h2>
          <dl className="grid gap-3">
            <Row label={t('detail.department')}>{employee.department?.name ?? '—'}</Row>
            <Row label={t('detail.manager')}>
              {employee.manager
                ? `${employee.manager.fullName} · ${employee.manager.employeeNo}`
                : '—'}
            </Row>
            <Row label={t('detail.workLocation')}>{employee.workLocation?.name ?? '—'}</Row>
          </dl>
        </CardContent>
      </Card>
    </div>
  )
}
