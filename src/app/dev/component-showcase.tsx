import {
  CalendarCheckIcon,
  CalendarDaysIcon,
  ClockAlertIcon,
  ClockIcon,
  DownloadIcon,
  FileTextIcon,
  PlusIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Avatar } from '@/components/avatar'
import { BiloGreeting } from '@/components/bilo/bilo-greeting'
import { BiloHero } from '@/components/bilo/bilo-hero'
import { BiloIllustration, biloSizes } from '@/components/bilo/bilo-illustration'
import { BiloLoading } from '@/components/bilo/bilo-loading'
import { BiloSuccess } from '@/components/bilo/bilo-success'
import { biloPoses } from '@/components/bilo/poses'
import { ClockButton } from '@/components/clock-button'
import { ConfirmSheet } from '@/components/confirm-sheet'
import { DateChip } from '@/components/date-chip'
import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'
import { FormField } from '@/components/form-field'
import { List, ListItem } from '@/components/list'
import { LocationMap } from '@/components/map'
import { PageHeader } from '@/components/page-header'
import { PasswordInput } from '@/components/password-input'
import { NoAccessState, OfflineState } from '@/components/query-states'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { TopAppBar } from '@/components/shell/top-app-bar'
import { StatCard } from '@/components/stat-card'
import { StatusBadge } from '@/components/status-badge'
import { StickyActionBar } from '@/components/sticky-action-bar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { WeekdayPicker } from '@/components/weekday-picker'
import { YearSwitcher } from '@/components/year-switcher'

function SubSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid gap-3">
      <h3 className="text-base font-semibold">{title}</h3>
      {children}
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="grid gap-4">
      <h2 id={id} className="text-xl font-semibold tracking-tight">
        {title}
      </h2>
      {children}
    </section>
  )
}

/** Every shared component on one page, for development and the responsive e2e check. */
export function ComponentShowcase() {
  const { t } = useTranslation('dev')
  const { t: tc } = useTranslation()
  const [workWeek, setWorkWeek] = useState<number[]>([1, 2, 3, 4, 5])
  const [year, setYear] = useState(2027)

  return (
    <>
      <PageHeader
        title={t('showcase.title')}
        description={t('showcase.description')}
        actions={
          <Button variant="outline">
            <DownloadIcon />
            {t('showcase.buttons.outline')}
          </Button>
        }
      />

      <div className="grid gap-10">
        <Section title={t('showcase.sections.buttons')}>
          <div className="flex flex-wrap gap-2">
            <Button>
              <PlusIcon />
              {t('showcase.buttons.primary')}
            </Button>
            <Button variant="secondary">{t('showcase.buttons.secondary')}</Button>
            <Button variant="outline">{t('showcase.buttons.outline')}</Button>
            <Button variant="ghost">{t('showcase.buttons.ghost')}</Button>
            <Button variant="destructive">{t('showcase.buttons.destructive')}</Button>
            <Button variant="link">{t('showcase.buttons.link')}</Button>
            <Button size="icon" variant="outline" aria-label={t('showcase.buttons.primary')}>
              <PlusIcon />
            </Button>
          </div>
        </Section>

        <Section title={t('showcase.sections.status')}>
          <div className="flex flex-wrap gap-2">
            <StatusBadge status="success">{t('showcase.status.approved')}</StatusBadge>
            <StatusBadge status="warning">{t('showcase.status.pending')}</StatusBadge>
            <StatusBadge status="danger">{t('showcase.status.rejected')}</StatusBadge>
            <StatusBadge status="info">{t('showcase.status.info')}</StatusBadge>
            <StatusBadge status="neutral">{t('showcase.status.draft')}</StatusBadge>
          </div>
        </Section>

        <Section title={t('showcase.sections.cards')}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <StatCard
              label={t('showcase.stats.present')}
              value={t('showcase.stats.presentValue')}
              hint={t('showcase.stats.hint')}
              icon={CalendarCheckIcon}
            />
            <StatCard
              label={t('showcase.stats.late')}
              value={t('showcase.stats.lateValue')}
              hint={t('showcase.stats.hint')}
              icon={ClockAlertIcon}
            />
            <StatCard
              label={t('showcase.stats.leave')}
              value={t('showcase.stats.leaveValue')}
              hint={t('showcase.stats.hint')}
              icon={CalendarDaysIcon}
            />
          </div>
        </Section>

        <Section title={t('showcase.sections.avatars')}>
          <div className="flex flex-wrap items-center gap-4">
            <Avatar name="Siti Rahma" size="sm" />
            <Avatar name="Duta Firza Group" />
            <Avatar name="Duta Firza 18" initials="DF18" ringColor="#16a34a" size="lg" />
            <Avatar name="Budi Santoso" size="xl" />
          </div>
        </Section>

        <Section title={t('showcase.sections.list')}>
          <List>
            <ListItem
              leading={<CalendarDaysIcon />}
              title={t('showcase.list.leaveTitle')}
              description={t('showcase.list.leaveMeta')}
              trailing={<StatusBadge status="warning">{t('showcase.status.pending')}</StatusBadge>}
              onClick={() => toast(t('showcase.list.leaveTitle'))}
            />
            <ListItem
              leading={<ClockIcon />}
              title={t('showcase.list.correctionTitle')}
              description={t('showcase.list.correctionMeta')}
              trailing={<StatusBadge status="success">{t('showcase.status.approved')}</StatusBadge>}
            />
            <ListItem
              leading={<FileTextIcon />}
              title={t('showcase.list.sickTitle')}
              description={t('showcase.list.sickMeta')}
              trailing={<StatusBadge status="danger">{t('showcase.status.rejected')}</StatusBadge>}
            />
          </List>
        </Section>

        <Section title={t('showcase.sections.form')}>
          <form
            noValidate
            className="grid max-w-xl gap-5"
            onSubmit={(event) => event.preventDefault()}
          >
            <FormField label={t('showcase.form.type')} required>
              <NativeSelect defaultValue="">
                <NativeSelectOption value="" disabled>
                  {t('showcase.form.typePlaceholder')}
                </NativeSelectOption>
                <NativeSelectOption value="annual">
                  {t('showcase.form.typeAnnual')}
                </NativeSelectOption>
                <NativeSelectOption value="sick">{t('showcase.form.typeSick')}</NativeSelectOption>
              </NativeSelect>
            </FormField>
            <FormField
              label={t('showcase.form.start')}
              description={t('showcase.form.startHint')}
              error={t('showcase.form.startError')}
              required
            >
              <Input type="date" defaultValue="2026-01-05" />
            </FormField>
            <FormField
              label={t('showcase.form.reason')}
              description={t('showcase.form.reasonHint')}
            >
              <Textarea maxLength={500} />
            </FormField>
            <WeekdayPicker
              label={t('showcase.form.workWeek')}
              description={t('showcase.form.workWeekHint')}
              value={workWeek}
              onChange={setWorkWeek}
            />
            <FormField label={t('showcase.form.password')}>
              <PasswordInput
                autoComplete="new-password"
                toggleLabel={t('showcase.form.showPassword')}
              />
            </FormField>
            <StickyActionBar>
              <Button type="submit">{t('showcase.form.submit')}</Button>
            </StickyActionBar>
          </form>
        </Section>

        <Section title={t('showcase.sections.states')}>
          <div className="grid gap-4 lg:grid-cols-2">
            <EmptyState
              title={t('showcase.empty.title')}
              description={t('showcase.empty.description')}
              action={
                <Button>
                  <PlusIcon />
                  {t('showcase.empty.action')}
                </Button>
              }
            />
            <ErrorState onRetry={() => toast(tc('actions.retry'))} />
          </div>
          <div role="status" aria-busy="true" className="grid gap-3">
            <span className="sr-only">{t('showcase.skeleton')}</span>
            {[0, 1, 2].map((row) => (
              <div key={row} className="flex items-center gap-3">
                <Skeleton className="size-10 rounded-full" />
                <div className="grid flex-1 gap-2">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
              </div>
            ))}
          </div>
        </Section>

        <Section title={t('showcase.sections.bilo')}>
          <SubSection title={t('showcase.bilo.poses')}>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {biloPoses.map((pose) => (
                <li
                  key={pose}
                  className="flex flex-col items-center gap-2 rounded-xl p-3 ring-1 ring-foreground/10"
                >
                  <div className="flex items-end gap-2">
                    <BiloIllustration pose={pose} size="md" />
                    <BiloIllustration pose={pose} size="sm" />
                  </div>
                  <code className="font-mono text-sm">{pose}</code>
                </li>
              ))}
            </ul>
          </SubSection>
          <SubSection title={t('showcase.bilo.sizes')}>
            <ul className="flex flex-wrap items-end gap-4">
              {biloSizes.map((size) => (
                <li key={size} className="flex flex-col items-center gap-1">
                  <BiloIllustration pose="welcome" size={size} />
                  <code className="font-mono text-sm">{size}</code>
                </li>
              ))}
            </ul>
          </SubSection>
          <SubSection title={t('showcase.bilo.states')}>
            <BiloGreeting
              greeting={t('showcase.bilo.greeting')}
              subline={t('showcase.bilo.greetingSubline')}
              action={<Button variant="outline">{t('showcase.bilo.greetingAction')}</Button>}
            />
            <div className="grid gap-4 lg:grid-cols-2">
              <EmptyState
                illustration="empty"
                title={t('showcase.bilo.emptyTitle')}
                description={t('showcase.bilo.emptyDescription')}
                action={
                  <Button>
                    <PlusIcon />
                    {t('showcase.bilo.emptyAction')}
                  </Button>
                }
              />
              <BiloSuccess
                className="rounded-xl ring-1 ring-foreground/10"
                title={t('showcase.bilo.successTitle')}
                description={t('showcase.bilo.successDescription')}
                actions={<Button>{t('showcase.bilo.successAction')}</Button>}
              />
              <NoAccessState />
              <OfflineState />
              <ErrorState compact onRetry={() => toast(tc('actions.retry'))} />
              <EmptyState
                illustration="search"
                illustrationSize="sm"
                title={t('showcase.empty.title')}
                description={t('showcase.empty.description')}
              />
              <BiloLoading className="rounded-xl ring-1 ring-foreground/10" />
              <div className="flex justify-center rounded-xl p-6 ring-1 ring-foreground/10">
                <BiloHero
                  pose="welcome"
                  heading={t('showcase.bilo.greeting')}
                  text={t('showcase.bilo.greetingSubline')}
                />
              </div>
            </div>
          </SubSection>
        </Section>

        <Section title={t('showcase.sections.clock')}>
          <div className="grid max-w-md gap-3">
            <ClockButton kind="in" onClick={() => toast(tc('clockButton.in'))} />
            <ClockButton kind="out" phase="locating" onClick={() => {}} />
            <ClockButton kind="in" disabled onClick={() => {}} />
          </div>
        </Section>

        <Section title={t('showcase.sections.calendar')}>
          <YearSwitcher label={t('showcase.calendar.year')} year={year} onYearChange={setYear} />
          <div className="flex flex-wrap gap-3">
            <DateChip date={`${year}-01-01`} />
            <DateChip date={`${year}-08-17`} />
            <DateChip date={`${year}-12-24`} muted />
          </div>
        </Section>

        <Section title={t('showcase.sections.map')}>
          <LocationMap
            label={t('showcase.map.label')}
            value={{ latitude: -6.175392, longitude: 106.827153, radiusM: 150 }}
            className="max-w-xl"
          />
        </Section>

        <Section title={t('showcase.sections.overlays')}>
          <div className="flex flex-wrap gap-2">
            <ResponsiveDialog
              title={t('showcase.overlays.dialogTitle')}
              description={t('showcase.overlays.dialogDescription')}
              trigger={<Button variant="outline">{t('showcase.overlays.openDialog')}</Button>}
            >
              <List>
                <ListItem
                  leading={<CalendarDaysIcon />}
                  title={t('showcase.list.leaveTitle')}
                  description={t('showcase.list.leaveMeta')}
                />
              </List>
            </ResponsiveDialog>
            <ConfirmSheet
              title={t('showcase.overlays.confirmTitle')}
              description={t('showcase.overlays.confirmDescription')}
              confirmLabel={t('showcase.overlays.confirmAction')}
              destructive
              onConfirm={() => toast.success(t('showcase.overlays.confirmAction'))}
              trigger={<Button variant="outline">{t('showcase.overlays.openConfirm')}</Button>}
            />
            <Button
              variant="outline"
              onClick={() => toast.success(t('showcase.overlays.toastMessage'))}
            >
              {t('showcase.overlays.toast')}
            </Button>
          </div>
        </Section>

        <Section title={t('showcase.sections.topBar')}>
          <div className="overflow-hidden rounded-xl border">
            <TopAppBar
              className="static block pt-0 md:block"
              title={t('showcase.topBar.detailTitle')}
              backTo="/dev/components"
            />
          </div>
        </Section>
      </div>
    </>
  )
}
