import { describe, expect, it } from 'vitest'
import {
  ancestorsOf,
  buildTree,
  flattenTree,
  selfAndDescendantIds,
  type TreeItem,
  wouldCreateCycle,
} from './tree'

const items: TreeItem[] = [
  { id: 'ops', parentId: null, name: 'Operasional' },
  { id: 'fin', parentId: null, name: 'Keuangan' },
  { id: 'acc', parentId: 'fin', name: 'Akuntansi' },
  { id: 'tax', parentId: 'acc', name: 'Pajak' },
  { id: 'ap', parentId: 'acc', name: 'Hutang' },
  { id: 'orphan', parentId: 'archived-parent', name: 'Cabang' },
]

describe('department tree', () => {
  it('builds sorted roots and children, with depths', () => {
    const tree = buildTree(items)
    expect(tree.map((node) => node.item.id)).toEqual(['orphan', 'fin', 'ops'])
    const fin = tree[1]
    expect(fin?.children.map((node) => node.item.id)).toEqual(['acc'])
    expect(fin?.children[0]?.children.map((node) => [node.item.id, node.depth])).toEqual([
      ['ap', 2],
      ['tax', 2],
    ])
  })

  it('flattens in display order and skips collapsed branches', () => {
    const tree = buildTree(items)
    expect(flattenTree(tree).map((node) => node.item.id)).toEqual([
      'orphan',
      'fin',
      'acc',
      'ap',
      'tax',
      'ops',
    ])
    expect(flattenTree(tree, (id) => id !== 'acc').map((node) => node.item.id)).toEqual([
      'orphan',
      'fin',
      'acc',
      'ops',
    ])
  })

  it('keeps items of a cycle instead of dropping them', () => {
    const cyclic: TreeItem[] = [
      { id: 'a', parentId: 'b', name: 'A' },
      { id: 'b', parentId: 'a', name: 'B' },
    ]
    expect(
      flattenTree(buildTree(cyclic))
        .map((node) => node.item.id)
        .sort(),
    ).toEqual(['a', 'b'])
  })

  it('lists ancestors root first', () => {
    expect(ancestorsOf(items, 'tax').map((item) => item.id)).toEqual(['fin', 'acc'])
    expect(ancestorsOf(items, 'fin')).toEqual([])
  })

  it('detects moves that would create a cycle', () => {
    expect([...selfAndDescendantIds(items, 'fin')].sort()).toEqual(['acc', 'ap', 'fin', 'tax'])
    expect(wouldCreateCycle(items, 'fin', 'tax')).toBe(true)
    expect(wouldCreateCycle(items, 'fin', 'fin')).toBe(true)
    expect(wouldCreateCycle(items, 'tax', 'ops')).toBe(false)
    expect(wouldCreateCycle(items, 'tax', null)).toBe(false)
  })
})
