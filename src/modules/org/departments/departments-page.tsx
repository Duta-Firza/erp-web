import { useQueryClient } from '@tanstack/react-query'
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  FolderPlusIcon,
  PencilIcon,
  PlusIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  getListDepartmentsQueryKey,
  useArchiveDepartment,
  useListDepartments,
  useRestoreDepartment,
} from '@/api/generated/endpoints/departments/departments'
import type { Department, MeCompany } from '@/api/generated/model'
import { isApiProblem, problemNumber } from '@/api/problem'
import { problemMessage } from '@/api/problem-message'
import { useActiveCompany } from '@/app/navigation'
import { ConfirmSheet } from '@/components/confirm-sheet'
import { EmptyState } from '@/components/empty-state'
import { PageHeader } from '@/components/page-header'
import { NoAccessState, QueryStates } from '@/components/query-states'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { SegmentedControl } from '@/components/segmented-control'
import { StatusBadge } from '@/components/status-badge'
import { StickyActionBar } from '@/components/sticky-action-bar'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { mediaQueries } from '@/lib/media'
import { useMediaQuery } from '@/lib/use-media-query'
import { pageHelp } from '@/modules/help/content/page-help'
import { useCan } from '@/modules/iam/permissions'
import { DepartmentFormDialog, type DepartmentFormMode } from './department-form-dialog'
import { DepartmentTree } from './department-tree'
import { ancestorsOf, buildTree, flattenTree } from './tree'

export interface DepartmentsSearch {
  /** `all` includes archived departments. */
  status?: 'all'
  /** The department shown in the detail panel (tablet and desktop) or sheet (mobile). */
  selected?: string
}

interface DepartmentsPageProps {
  search: DepartmentsSearch
  onSearchChange: (search: DepartmentsSearch) => void
}

/** Departments (ORG-05): the company's department tree. */
export function DepartmentsPage(props: DepartmentsPageProps) {
  const { t } = useTranslation('org')
  const company = useActiveCompany()
  const can = useCan()

  if (!company || !can('org.department.read', company.id)) {
    return (
      <>
        <PageHeader help={pageHelp.departments} title={t('departments.title')} />
        <NoAccessState />
      </>
    )
  }
  return <Departments company={company} {...props} />
}

function Departments({
  company,
  search,
  onSearchChange,
}: DepartmentsPageProps & { company: MeCompany }) {
  const { t } = useTranslation('org')
  const can = useCan()
  const isSplit = useMediaQuery(mediaQueries.md)
  const isDesktop = useMediaQuery(mediaQueries.lg)
  const canManage = can('org.department.manage', company.id)
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set())
  const [form, setForm] = useState<DepartmentFormMode>()

  // Always load archived ones too: the tree needs them to place archived children correctly, and
  // the filter only changes what is shown.
  const departments = useListDepartments({ includeArchived: 'true' })
  const all = departments.data?.data ?? []
  const shown = useMemo(
    () => (search.status === 'all' ? all : all.filter((department) => !department.archivedAt)),
    [all, search.status],
  )
  const tree = useMemo(() => buildTree(shown), [shown])
  const rows = flattenTree(tree, (id) => !collapsed.has(id))
  const selected = all.find((department) => department.id === search.selected)

  const select = (department: Department | undefined) =>
    onSearchChange({ ...search, selected: department?.id })
  const toggle = (id: string) =>
    setCollapsed((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const parents = flattenTree(tree)
    .filter((node) => node.children.length > 0)
    .map((node) => node.item.id)

  // On mobile the form replaces the detail sheet rather than stacking a second sheet on it.
  const openForm = (next: DepartmentFormMode) => {
    if (!isSplit) select(undefined)
    setForm(next)
  }

  const addButton = canManage && (
    <Button type="button" onClick={() => setForm({ mode: 'create', parentId: null })}>
      <PlusIcon aria-hidden="true" />
      {t('departments.add')}
    </Button>
  )

  const detail = selected && (
    <DepartmentDetail
      // The sheet's title already names the department on mobile.
      showName={isSplit}
      department={selected}
      departments={all}
      canManage={canManage}
      onEdit={() => openForm({ mode: 'edit', department: selected })}
      onAddChild={() => openForm({ mode: 'create', parentId: selected.id })}
      onSelect={select}
    />
  )

  return (
    <>
      <PageHeader
        help={pageHelp.departments}
        title={t('departments.title')}
        description={t('departments.description')}
        actions={isDesktop ? addButton : undefined}
      />
      {!canManage && (
        <p className="mb-4 rounded-lg bg-info/12 px-3 py-2.5 text-sm font-medium text-info">
          {t('departments.readOnly')}
        </p>
      )}

      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <SegmentedControl
          label={t('departments.status')}
          value={search.status ?? 'active'}
          onValueChange={(status) =>
            onSearchChange({ ...search, status: status === 'all' ? 'all' : undefined })
          }
          options={[
            { value: 'active', label: t('departments.statusActive') },
            { value: 'all', label: t('departments.statusAll') },
          ]}
          className="w-full md:w-auto"
        />
        {parents.length > 0 && (
          <div className="flex gap-2">
            <Button type="button" variant="ghost" onClick={() => setCollapsed(new Set())}>
              {t('departments.expandAll')}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setCollapsed(new Set(parents))}>
              {t('departments.collapseAll')}
            </Button>
          </div>
        )}
      </div>

      <QueryStates
        query={departments}
        loading={
          <div className="grid gap-2" aria-busy="true">
            <Skeleton className="h-14 w-full rounded-xl" />
            <Skeleton className="ml-4 h-14 w-[calc(100%-1rem)] rounded-xl" />
            <Skeleton className="ml-8 h-14 w-[calc(100%-2rem)] rounded-xl" />
          </div>
        }
      >
        {shown.length === 0 ? (
          <EmptyState
            illustration="empty"
            title={t('departments.empty')}
            description={t('departments.emptyDescription')}
            action={
              canManage && isDesktop ? (
                <Button type="button" onClick={() => setForm({ mode: 'create', parentId: null })}>
                  <PlusIcon aria-hidden="true" />
                  {t('departments.add')}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="grid gap-6 [--tree-indent:1rem] md:grid-cols-2 md:[--tree-indent:1.25rem] lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <DepartmentTree
              label={t('departments.tree')}
              rows={rows}
              pathOf={(id) => ancestorsOf(all, id)}
              isExpanded={(id) => !collapsed.has(id)}
              onToggle={toggle}
              onSelect={select}
              selectedId={selected?.id}
            />
            {isSplit && (
              <aside
                aria-label={t('departments.detail')}
                className="min-w-0 self-start rounded-xl border bg-card p-4 md:sticky md:top-(--sticky-top)"
              >
                {detail ?? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    {t('departments.selectHint')}
                  </p>
                )}
              </aside>
            )}
          </div>
        )}
      </QueryStates>
      {!isDesktop && addButton && <StickyActionBar>{addButton}</StickyActionBar>}

      {!isSplit && (
        <ResponsiveDialog
          open={selected !== undefined}
          onOpenChange={(open) => {
            if (!open) select(undefined)
          }}
          title={selected?.name ?? ''}
        >
          {detail}
        </ResponsiveDialog>
      )}

      <DepartmentFormDialog
        form={form}
        onClose={() => setForm(undefined)}
        departments={all}
        onSaved={(saved) => {
          // Show the new or moved department: open its branch.
          setCollapsed((current) => {
            const next = new Set(current)
            for (const ancestor of ancestorsOf([...all, saved], saved.id)) next.delete(ancestor.id)
            return next
          })
          if (isSplit) select(saved)
        }}
      />
    </>
  )
}

interface DepartmentDetailProps {
  showName: boolean
  department: Department
  departments: readonly Department[]
  canManage: boolean
  onEdit: () => void
  onAddChild: () => void
  onSelect: (department: Department | undefined) => void
}

function DepartmentDetail({
  showName,
  department,
  departments,
  canManage,
  onEdit,
  onAddChild,
  onSelect,
}: DepartmentDetailProps) {
  const { t } = useTranslation('org')
  const { t: tc } = useTranslation()
  const queryClient = useQueryClient()
  const archive = useArchiveDepartment()
  const restore = useRestoreDepartment()
  const [confirming, setConfirming] = useState(false)
  const [blocked, setBlocked] = useState<{ children: number; employees: number }>()
  const path = ancestorsOf(departments, department.id)
  const children = departments.filter(
    (candidate) => candidate.parentId === department.id && !candidate.archivedAt,
  )
  const archived = Boolean(department.archivedAt)

  const refresh = () => queryClient.invalidateQueries({ queryKey: getListDepartmentsQueryKey() })

  const doArchive = async () => {
    setBlocked(undefined)
    try {
      await archive.mutateAsync({ id: department.id })
      toast.success(t('departments.archived', { name: department.name }))
      await refresh()
    } catch (error) {
      if (isApiProblem(error) && error.code === 'DEPARTMENT_IN_USE') {
        setBlocked({
          children: problemNumber(error, 'activeChildren'),
          employees: problemNumber(error, 'activeEmployees'),
        })
      } else {
        toast.error(problemMessage(tc, error))
      }
    }
  }

  const doRestore = async () => {
    try {
      await restore.mutateAsync({ id: department.id })
      toast.success(t('departments.restored', { name: department.name }))
      await refresh()
    } catch (error) {
      toast.error(problemMessage(tc, error))
    }
  }

  return (
    <div className="grid gap-4">
      <div className="grid gap-1">
        {path.length > 0 && (
          <nav aria-label={t('departments.path')}>
            <ol className="flex flex-wrap items-center gap-x-1 text-sm text-muted-foreground">
              {path.map((ancestor) => (
                <li key={ancestor.id} className="flex min-w-0 items-center gap-1">
                  <button
                    type="button"
                    className="min-h-11 truncate underline-offset-4 hover:underline lg:min-h-8"
                    onClick={() => onSelect(ancestor)}
                  >
                    {ancestor.name}
                  </button>
                  <span aria-hidden="true">›</span>
                </li>
              ))}
            </ol>
          </nav>
        )}
        {showName && <h2 className="text-xl font-semibold break-words">{department.name}</h2>}
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span className="font-mono">{department.code}</span>
          {archived && (
            <StatusBadge status="neutral" icon={ArchiveIcon}>
              {t('departments.archivedBadge')}
            </StatusBadge>
          )}
        </p>
      </div>

      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
        <dt className="text-muted-foreground">{t('departments.parentLabel')}</dt>
        <dd className="min-w-0 break-words">
          {path.at(-1)?.name ?? t('departments.form.parentNone')}
        </dd>
        <dt className="text-muted-foreground">{t('departments.headLabel')}</dt>
        <dd className="min-w-0 break-words">
          {department.head
            ? `${department.head.fullName} · ${department.head.employeeNo}`
            : t('departments.noHead')}
        </dd>
        <dt className="text-muted-foreground">{t('departments.childrenLabel')}</dt>
        <dd>{children.length}</dd>
      </dl>

      {blocked && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg bg-warning/12 px-3 py-2.5 text-sm font-medium text-warning"
        >
          <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            {t('departments.inUse', {
              children: t('departments.inUseChildren', { count: blocked.children }),
              employees: t('departments.inUseEmployees', { count: blocked.employees }),
            })}
          </span>
        </div>
      )}

      {canManage && (
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          {!archived && (
            <>
              <Button type="button" variant="outline" onClick={onEdit}>
                <PencilIcon aria-hidden="true" />
                {t('departments.edit')}
              </Button>
              <Button type="button" variant="outline" onClick={onAddChild}>
                <FolderPlusIcon aria-hidden="true" />
                {t('departments.addChild')}
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="text-destructive"
                disabled={archive.isPending}
                onClick={() => setConfirming(true)}
              >
                <ArchiveIcon aria-hidden="true" />
                {t('departments.archive')}
              </Button>
            </>
          )}
          {archived && (
            <Button
              type="button"
              variant="outline"
              disabled={restore.isPending}
              onClick={() => void doRestore()}
            >
              <ArchiveRestoreIcon aria-hidden="true" />
              {t('departments.restore')}
            </Button>
          )}
        </div>
      )}

      <ConfirmSheet
        open={confirming}
        onOpenChange={setConfirming}
        title={t('departments.archiveTitle', { name: department.name })}
        description={t('departments.archiveDescription')}
        confirmLabel={t('departments.archive')}
        destructive
        onConfirm={() => void doArchive()}
      />
    </div>
  )
}
