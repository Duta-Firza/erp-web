import { Link } from '@tanstack/react-router'
import { ArrowLeftIcon, MailIcon, PhoneIcon, UserXIcon, XIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useGetDirectoryProfile } from '@/api/generated/endpoints/directory/directory'
import type { DirectoryCard, DirectoryProfile } from '@/api/generated/model'
import { isApiProblem } from '@/api/problem'
import { Avatar } from '@/components/avatar'
import { EmptyState } from '@/components/empty-state'
import { List, ListItem } from '@/components/list'
import { PageHeader } from '@/components/page-header'
import { QueryStates } from '@/components/query-states'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { refetchOnImageError } from '@/lib/presigned-image'
import { useDocumentTitle } from '@/lib/use-document-title'
import { formatDay } from '../dates'

interface DirectoryProfileViewProps {
  employeeId: string
  /** The company code (lower case) for links to other profiles. */
  code: string
  /** `page`: its own screen. `panel`: beside the list from 768 px. */
  variant: 'page' | 'panel'
  onClose?: () => void
}

/**
 * A colleague's profile (PPL-03): photo, name, position and department, mail and phone actions
 * when they are shown, then "Jabatan", "Atasan & tim" and, only when the API sends them (the
 * person, their managers, HR), "Kepegawaian".
 */
export function DirectoryProfileView({
  employeeId,
  code,
  variant,
  onClose,
}: DirectoryProfileViewProps) {
  const { t } = useTranslation('people')
  const profile = useGetDirectoryProfile(employeeId)
  const notFound = isApiProblem(profile.error) && profile.error.status === 404

  const top =
    variant === 'page' ? (
      <Button variant="ghost" className="-ml-3 mb-2 text-muted-foreground" asChild>
        <Link to="/$company/directory" params={{ company: code }}>
          <ArrowLeftIcon aria-hidden="true" />
          {t('directory.title')}
        </Link>
      </Button>
    ) : (
      <div className="-mt-1 -mr-2 flex justify-end">
        <Button type="button" variant="ghost" size="icon" onClick={onClose}>
          <XIcon aria-hidden="true" />
          <span className="sr-only">{t('directory.closeProfile')}</span>
        </Button>
      </div>
    )

  if (profile.data) {
    return (
      <>
        {top}
        <Profile
          profile={profile.data}
          code={code}
          variant={variant}
          onImageError={refetchOnImageError(profile)}
        />
      </>
    )
  }
  return (
    <>
      {top}
      {notFound ? (
        <>
          {variant === 'page' && <PageHeader title={t('directory.notFound')} />}
          <EmptyState icon={UserXIcon} title={t('directory.notFound')} />
        </>
      ) : (
        <QueryStates
          query={profile}
          loading={
            <div className="grid gap-4" aria-busy="true">
              <Skeleton className="h-20 w-2/3 rounded-xl" />
              <Skeleton className="h-40 w-full rounded-xl" />
            </div>
          }
        >
          {null}
        </QueryStates>
      )}
    </>
  )
}

function DocumentTitle({ title }: { title: string }) {
  useDocumentTitle(title)
  return null
}

/** One row of a definition list: label on the left, value on the right. */
function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 justify-between gap-4">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right break-words">{children}</dd>
    </div>
  )
}

function Profile({
  profile,
  code,
  variant,
  onImageError,
}: {
  profile: DirectoryProfile
  code: string
  variant: 'page' | 'panel'
  onImageError: () => void
}) {
  const { t, i18n } = useTranslation('people')
  const language = i18n.resolvedLanguage ?? 'id'
  const Heading = variant === 'page' ? 'h1' : 'h2'
  const SectionHeading = variant === 'page' ? 'h2' : 'h3'
  const employment = profile.employment
  const personLink = (person: DirectoryCard) => (
    <ListItem
      key={person.employeeId}
      leading={
        <Avatar
          name={person.fullName}
          src={person.avatarUrl}
          onImageError={onImageError}
          decorative
        />
      }
      title={person.fullName}
      description={[person.primaryPosition?.title, person.department?.name]
        .filter(Boolean)
        .join(' · ')}
      to="/$company/directory/$employeeId"
      params={{ company: code, employeeId: person.employeeId }}
    />
  )

  return (
    <div className="grid gap-6">
      {variant === 'page' && <DocumentTitle title={profile.fullName} />}
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <Avatar
            name={profile.fullName}
            src={profile.avatarUrl}
            onImageError={onImageError}
            size="xl"
            decorative
          />
          <div className="min-w-0 space-y-1">
            <Heading
              className={
                variant === 'page'
                  ? 'text-2xl font-semibold tracking-tight break-words md:text-3xl'
                  : 'text-lg font-semibold break-words'
              }
            >
              {profile.fullName}
            </Heading>
            <p className="text-sm break-words text-muted-foreground">
              {[profile.primaryPosition?.title, profile.department?.name]
                .filter(Boolean)
                .join(' · ') || t('directory.noPosition')}
            </p>
            {profile.status === 'ended' && (
              <StatusBadge status="neutral">{t('status.ended')}</StatusBadge>
            )}
          </div>
        </div>
        <div className="grid gap-2 sm:flex sm:flex-wrap">
          <Button variant="outline" asChild>
            <a href={`mailto:${profile.email}`}>
              <MailIcon aria-hidden="true" />
              {t('directory.email')}
              <span className="sr-only"> {profile.email}</span>
            </a>
          </Button>
          {profile.phone && (
            <Button variant="outline" asChild>
              <a href={`tel:${profile.phone}`}>
                <PhoneIcon aria-hidden="true" />
                {t('directory.call')}
                <span className="sr-only"> {profile.phone}</span>
              </a>
            </Button>
          )}
        </div>
      </div>

      <section className="grid gap-3">
        <SectionHeading className="text-base font-semibold">
          {t('directory.sections.job')}
        </SectionHeading>
        <Card>
          <CardContent>
            <dl className="grid gap-3 text-sm">
              <Row label={t('directory.positions')}>
                {profile.positions.length === 0 ? (
                  '—'
                ) : (
                  <span className="grid justify-items-end gap-1">
                    {profile.positions.map(({ position, isPrimary }) => (
                      <span
                        key={position.id}
                        className="flex flex-wrap items-center justify-end gap-2"
                      >
                        {position.title}
                        {isPrimary && profile.positions.length > 1 && (
                          <StatusBadge status="info">{t('directory.primary')}</StatusBadge>
                        )}
                      </span>
                    ))}
                  </span>
                )}
              </Row>
              <Row label={t('directory.department')}>
                {profile.departmentPath.length > 0
                  ? profile.departmentPath.map((item) => item.name).join(' › ')
                  : '—'}
              </Row>
              <Row label={t('directory.workLocation')}>{profile.workLocation?.name ?? '—'}</Row>
              <Row label={t('directory.workEmail')}>
                <span className="break-all">{profile.email}</span>
              </Row>
              {profile.phone && (
                <Row label={t('directory.phone')}>
                  <span className="tabular-nums">{profile.phone}</span>
                </Row>
              )}
            </dl>
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-3">
        <SectionHeading className="text-base font-semibold">
          {t('directory.sections.team')}
        </SectionHeading>
        <div className="grid gap-2">
          <p className="text-sm font-medium text-muted-foreground">{t('directory.manager')}</p>
          {profile.manager ? (
            <List>{personLink(profile.manager)}</List>
          ) : (
            <p className="text-sm text-muted-foreground">{t('directory.noManager')}</p>
          )}
        </div>
        <div className="grid gap-2">
          <p className="text-sm font-medium text-muted-foreground">
            {t('directory.reports', { count: profile.directReports.length })}
          </p>
          {profile.directReports.length > 0 ? (
            <List>{profile.directReports.map(personLink)}</List>
          ) : (
            <p className="text-sm text-muted-foreground">{t('directory.noReports')}</p>
          )}
        </div>
      </section>

      {employment && (
        <section className="grid gap-3">
          <SectionHeading className="text-base font-semibold">
            {t('directory.sections.employment')}
          </SectionHeading>
          <Card>
            <CardContent>
              <dl className="grid gap-3 text-sm">
                <Row label={t('directory.employeeNo')}>
                  <span className="tabular-nums">{employment.employeeNo}</span>
                </Row>
                <Row label={t('directory.employmentType')}>
                  {t(`employmentType.${employment.employmentType}`)}
                </Row>
                <Row label={t('directory.workArrangement')}>
                  {t(`workArrangement.${employment.workArrangement}`)}
                </Row>
                <Row label={t('directory.joinDate')}>
                  {formatDay(employment.joinDate, language)}
                </Row>
                {employment.contractEndDate && (
                  <Row label={t('directory.contractEndDate')}>
                    {formatDay(employment.contractEndDate, language)}
                  </Row>
                )}
              </dl>
            </CardContent>
          </Card>
        </section>
      )}
    </div>
  )
}
