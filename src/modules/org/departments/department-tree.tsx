import { ChevronRightIcon, FolderTreeIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { Department } from '@/api/generated/model'
import { cn } from '@/lib/utils'
import { MAX_INDENT_LEVELS, type TreeNode } from './tree'

interface DepartmentTreeProps {
  /** The visible rows, in display order (collapsed branches left out). */
  rows: readonly TreeNode<Department>[]
  /** Every department, for the path of rows deeper than the indent limit. */
  pathOf: (id: string) => readonly Department[]
  isExpanded: (id: string) => boolean
  onToggle: (id: string) => void
  onSelect: (department: Department) => void
  selectedId?: string
  label: string
}

/**
 * The department tree as an indented list (ORG-05). Rows indent up to four levels; deeper rows stop
 * indenting and show their path instead, so the list never scrolls sideways. Each row has its own
 * expand button (44 px) and a button that opens the department.
 */
export function DepartmentTree({
  rows,
  pathOf,
  isExpanded,
  onToggle,
  onSelect,
  selectedId,
  label,
}: DepartmentTreeProps) {
  const { t } = useTranslation('org')

  return (
    <ul aria-label={label} className="divide-y overflow-hidden rounded-xl border bg-card">
      {rows.map(({ item, depth, children }) => {
        const indent = Math.min(depth, MAX_INDENT_LEVELS)
        const deep = depth > MAX_INDENT_LEVELS
        const expanded = isExpanded(item.id)
        const selected = item.id === selectedId
        const path = deep ? pathOf(item.id) : []
        return (
          <li
            key={item.id}
            data-depth={depth}
            className={cn('flex min-w-0 items-stretch', selected && 'bg-primary/10')}
            style={{ paddingLeft: `calc(${indent} * var(--tree-indent, 1rem))` }}
          >
            {children.length > 0 ? (
              <button
                type="button"
                aria-expanded={expanded}
                aria-label={
                  expanded
                    ? t('departments.collapse', { name: item.name })
                    : t('departments.expand', { name: item.name })
                }
                onClick={() => onToggle(item.id)}
                className="flex w-11 shrink-0 items-center justify-center text-muted-foreground hover:text-foreground focus-visible:outline-offset-[-2px]"
              >
                <ChevronRightIcon
                  className={cn('size-5 transition-transform', expanded && 'rotate-90')}
                  aria-hidden="true"
                />
              </button>
            ) : (
              <span aria-hidden="true" className="w-11 shrink-0" />
            )}
            <button
              type="button"
              aria-current={selected ? 'true' : undefined}
              onClick={() => onSelect(item)}
              className="flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2 pr-4 text-left transition-colors hover:bg-accent focus-visible:outline-offset-[-2px] lg:min-h-12"
            >
              <FolderTreeIcon
                className="size-5 shrink-0 text-muted-foreground max-sm:hidden"
                aria-hidden="true"
              />
              <span className="grid min-w-0 flex-1 gap-0.5">
                {deep && (
                  <span className="truncate text-xs text-muted-foreground">
                    {path.map((ancestor) => ancestor.name).join(' › ')}
                  </span>
                )}
                <span
                  className={cn(
                    'truncate text-sm font-medium',
                    item.archivedAt && 'text-muted-foreground line-through',
                  )}
                >
                  {item.name}
                </span>
                <span className="truncate text-xs text-muted-foreground">
                  <span className="font-mono">{item.code}</span>
                  {children.length > 0 &&
                    ` · ${t('departments.childCount', { count: children.length })}`}
                  {item.archivedAt && ` · ${t('departments.archivedBadge')}`}
                  <span className="sr-only">
                    {` · ${t('departments.level', { level: depth + 1 })}`}
                  </span>
                </span>
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
