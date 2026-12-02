/*
 * The department tree (ORG-05), built on the client from the API's flat list (`parentId`).
 * Generic over the fields it needs, so it is easy to test.
 */

export interface TreeItem {
  id: string
  parentId: string | null
  name: string
}

export interface TreeNode<T extends TreeItem> {
  item: T
  /** 0 for a root. */
  depth: number
  children: TreeNode<T>[]
}

const collator = new Intl.Collator('id', { sensitivity: 'base', numeric: true })

/**
 * Roots and children sorted by name. An item whose parent is not in the list (for example an
 * archived parent that is filtered out) becomes a root, so nothing disappears. Cycles cannot come
 * from the API; if one did, its items are still shown once, as roots.
 */
export function buildTree<T extends TreeItem>(items: readonly T[]): TreeNode<T>[] {
  const byId = new Map(items.map((item) => [item.id, item]))
  const childrenOf = new Map<string | null, T[]>()
  for (const item of items) {
    const parent = item.parentId && byId.has(item.parentId) ? item.parentId : null
    const list = childrenOf.get(parent) ?? []
    list.push(item)
    childrenOf.set(parent, list)
  }
  const placed = new Set<string>()
  const build = (item: T, depth: number): TreeNode<T> => {
    placed.add(item.id)
    const children = (childrenOf.get(item.id) ?? [])
      .filter((child) => !placed.has(child.id))
      .sort((a, b) => collator.compare(a.name, b.name))
      .map((child) => build(child, depth + 1))
    return { item, depth, children }
  }
  const roots = (childrenOf.get(null) ?? [])
    .sort((a, b) => collator.compare(a.name, b.name))
    .map((item) => build(item, 0))
  // Anything left is part of a cycle: show it as a root rather than losing it.
  for (const item of items) {
    if (!placed.has(item.id)) roots.push(build(item, 0))
  }
  return roots
}

/** The tree in display order, skipping the children of collapsed nodes. */
export function flattenTree<T extends TreeItem>(
  nodes: readonly TreeNode<T>[],
  isExpanded: (id: string) => boolean = () => true,
): TreeNode<T>[] {
  const out: TreeNode<T>[] = []
  const walk = (list: readonly TreeNode<T>[]) => {
    for (const node of list) {
      out.push(node)
      if (node.children.length > 0 && isExpanded(node.item.id)) walk(node.children)
    }
  }
  walk(nodes)
  return out
}

/** The ancestors of an item, root first, not including the item itself. */
export function ancestorsOf<T extends TreeItem>(items: readonly T[], id: string): T[] {
  const byId = new Map(items.map((item) => [item.id, item]))
  const chain: T[] = []
  const seen = new Set<string>([id])
  let parentId = byId.get(id)?.parentId ?? null
  while (parentId && !seen.has(parentId)) {
    const parent = byId.get(parentId)
    if (!parent) break
    chain.unshift(parent)
    seen.add(parentId)
    parentId = parent.parentId
  }
  return chain
}

/** The item and every item below it: the parents it may not move under (no cycles). */
export function selfAndDescendantIds<T extends TreeItem>(
  items: readonly T[],
  id: string,
): Set<string> {
  const result = new Set<string>([id])
  let grew = true
  while (grew) {
    grew = false
    for (const item of items) {
      if (item.parentId && result.has(item.parentId) && !result.has(item.id)) {
        result.add(item.id)
        grew = true
      }
    }
  }
  return result
}

/** Whether moving `id` under `parentId` would make it its own ancestor. */
export function wouldCreateCycle<T extends TreeItem>(
  items: readonly T[],
  id: string,
  parentId: string | null,
): boolean {
  return parentId !== null && selfAndDescendantIds(items, id).has(parentId)
}

/** The UI indents at most this many levels; deeper rows show their path instead (ORG-05). */
export const MAX_INDENT_LEVELS = 4
