import { Link } from '@tanstack/react-router'
import { UsersIcon } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { useGetMyTeam } from '@/api/generated/endpoints/me/me'
import type { MeCompany, TeamMember } from '@/api/generated/model'
import { useActiveCompany } from '@/app/navigation'
import { Avatar } from '@/components/avatar'
import { EmptyState } from '@/components/empty-state'
import { List, ListItem } from '@/components/list'
import { PageHeader } from '@/components/page-header'
import { NoAccessState, QueryStates } from '@/components/query-states'
import { StatusBadge } from '@/components/status-badge'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { mediaQueries } from '@/lib/media'
import { refetchOnImageError } from '@/lib/presigned-image'
import { useMediaQuery } from '@/lib/use-media-query'
import { useCan } from '@/modules/iam/permissions'
import { formatDay } from '../dates'

interface TeamPageProps {
  /** Include the indirect reports (up to 10 levels). */
  all: boolean
  onAllChange: (all: boolean) => void
}

/**
 * "Tim saya" (PPL-03): the caller's reports in the active company, direct ones or with
 * "Termasuk tidak langsung" every level below. Cards on phones and tablets, a table on desktop;
 * each person opens their directory profile. An empty state for people without reports.
 */
export function TeamPage(props: TeamPageProps) {
  const { t } = useTranslation('people')
  const company = useActiveCompany()
  const can = useCan()
  if (!company || !can('people.directory.read', company.id)) {
    return (
      <>
        <PageHeader title={t('team.title')} />
        <NoAccessState />
      </>
    )
  }
  return <Team company={company} {...props} />
}

function Team({ company, all, onAllChange }: TeamPageProps & { company: MeCompany }) {
  const { t, i18n } = useTranslation('people')
  const language = i18n.resolvedLanguage ?? 'id'
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const switchId = useId()
  const code = company.code.toLowerCase()
  const team = useGetMyTeam({ include: all ? 'all' : 'direct' })
  const members = team.data?.data ?? []
  const onImageError = refetchOnImageError(team)
  const relation = (member: TeamMember) => (
    <StatusBadge status={member.isDirect ? 'info' : 'neutral'}>
      {member.isDirect ? t('team.direct') : t('team.indirect')}
    </StatusBadge>
  )
  const contract = (member: TeamMember) =>
    member.contractEndDate
      ? t('team.contractUntil', { date: formatDay(member.contractEndDate, language) })
      : undefined

  return (
    <>
      <PageHeader title={t('team.title')} description={t('team.description')} />
      <div className="mb-4 flex min-h-11 items-center gap-3">
        <Switch id={switchId} checked={all} onCheckedChange={onAllChange} />
        <Label htmlFor={switchId}>{t('team.includeIndirect')}</Label>
      </div>
      <QueryStates
        query={team}
        loading={
          <div className="grid gap-2" aria-busy="true">
            <Skeleton className="h-16 w-full rounded-xl" />
            <Skeleton className="h-16 w-full rounded-xl" />
          </div>
        }
      >
        {members.length === 0 ? (
          <EmptyState
            icon={UsersIcon}
            title={t('team.empty')}
            description={t('team.emptyDescription')}
          />
        ) : isDesktop ? (
          <div className="overflow-hidden rounded-xl border bg-card">
            <Table className="table-fixed">
              <TableHeader>
                <TableRow>
                  <TableHead className="px-4">{t('team.columns.name')}</TableHead>
                  <TableHead>{t('team.columns.position')}</TableHead>
                  <TableHead className="w-44">{t('team.columns.type')}</TableHead>
                  {all && <TableHead className="w-36 px-4">{t('team.columns.relation')}</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {members.map((member) => (
                  <TableRow key={member.employeeId}>
                    <TableCell className="px-4">
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar
                          name={member.fullName}
                          src={member.avatarUrl}
                          onImageError={onImageError}
                          size="sm"
                          decorative
                        />
                        <Link
                          to="/$company/directory/$employeeId"
                          params={{ company: code, employeeId: member.employeeId }}
                          className="truncate font-medium underline-offset-4 hover:underline"
                        >
                          {member.fullName}
                        </Link>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="grid min-w-0">
                        <span className="truncate">{member.primaryPosition?.title ?? '—'}</span>
                        <span className="truncate text-xs text-muted-foreground">
                          {member.department?.name ?? '—'}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="grid min-w-0">
                        <span className="truncate">
                          {t(`employmentType.${member.employmentType}`)}
                        </span>
                        {contract(member) && (
                          <span className="truncate text-xs text-muted-foreground">
                            {contract(member)}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    {all && <TableCell className="px-4">{relation(member)}</TableCell>}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <List aria-label={t('team.list')}>
            {members.map((member) => (
              <ListItem
                key={member.employeeId}
                leading={
                  <Avatar
                    name={member.fullName}
                    src={member.avatarUrl}
                    onImageError={onImageError}
                    decorative
                  />
                }
                title={member.fullName}
                description={[member.primaryPosition?.title, member.department?.name]
                  .filter(Boolean)
                  .join(' · ')}
                meta={
                  <>
                    {all && relation(member)}
                    <span className="text-xs text-muted-foreground">
                      {[t(`employmentType.${member.employmentType}`), contract(member)]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </>
                }
                to="/$company/directory/$employeeId"
                params={{ company: code, employeeId: member.employeeId }}
              />
            ))}
          </List>
        )}
      </QueryStates>
    </>
  )
}
