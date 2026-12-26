import type { Actions } from '../hooks/useAppData'
import { linkChanges } from './chain'
import { parentIn, type ColNode, type Column } from './column'
import type { DragInfo } from './dnd'
import { endSort } from './sort'
import { descendants, type Tree } from './tree'
import type { Task } from './types'

export const INDENT = 22
const EDGE = 0.27

export interface DropPlan {
  id: string
  date: string | null
  mode: 'line' | 'nest' | 'link'
  /** undefined = 상위 계획 유지 */
  parent: string | null | undefined
  prev: string | null
  next: string | null
  order: ColNode[]
  /** 표시 위치 (목록 스크롤 영역 기준) */
  y: number
  h: number
  left: number
}

interface Args {
  drag: DragInfo
  col: Column
  date: string | null
  tree: Tree
  box: HTMLElement
  x: number
  y: number
}

/** 포인터가 놓인 행의 위/아래 끝이면 순서 이동, 가운데면 하위(왼쪽)·연속(오른쪽) */
export function locateDrop({ drag, col, date, tree, box, x, y }: Args): DropPlan | 'self' | null {
  const task = tree.byId.get(drag.id)
  if (!task) return null
  const same = drag.date === date
  const free = !drag.ghost && task.status === 'todo'
  if (!same && !free) return null

  const b = box.getBoundingClientRect()
  const rectOf = (id: string) => box.querySelector(`[data-row-id="${id}"]`)?.getBoundingClientRect()
  const self: ColNode = (same && col.nodes.get(drag.id)) || { id: drag.id, task, ghost: null }

  const own = new Set<string>()
  if (same) {
    const add = (id: string) => {
      own.add(id)
      col.children.get(id)?.forEach((k) => add(k.id))
    }
    add(drag.id)
  }
  const all = col.blocks.flatMap((k) => k.rows)
  if (all.some((r) => own.has(r.id) && inside(rectOf(r.id), y))) return 'self'
  const rows = all.filter((r) => !own.has(r.id))
  const toY = (v: number) => Math.max(0, v - b.top + box.scrollTop)

  const at = (pid: string | null, ref: string | null, after: boolean) => {
    const level = (col.children.get(pid) ?? []).filter((n) => n.id !== drag.id)
    const active = pid === null ? level.filter((n) => !col.sunk.has(n.id)) : level
    const tail = pid === null ? level.filter((n) => col.sunk.has(n.id)) : []
    const i = ref === null ? 0 : active.findIndex((n) => n.id === ref)
    const idx = i < 0 ? active.length : ref !== null && after ? i + 1 : i
    const real = (n: ColNode | undefined) => (n && !n.ghost ? n.id : null)
    return {
      prev: real(active[idx - 1]),
      next: real(active[idx]),
      order: [...active.slice(0, idx), self, ...active.slice(idx), ...tail],
    }
  }
  const base = { id: drag.id, date, h: 0 }

  const hit = rows.find((r) => inside(rectOf(r.id), y))
  if (hit && free && !hit.ghost) {
    const r = rectOf(hit.id) as DOMRect
    const f = (y - r.top) / r.height
    if (f > EDGE && f < 1 - EDGE && !descendants(tree, drag.id).has(hit.id)) {
      const pos = { y: toY(r.top), h: r.height, left: hit.depth * INDENT }
      if (x < r.left + r.width / 2)
        return { ...base, ...pos, mode: 'nest', parent: hit.id, prev: null, next: null, order: [] }
      return {
        ...base,
        ...pos,
        ...at(col.parent.get(hit.id) ?? null, hit.id, true),
        mode: 'link',
        parent: hit.task.parent_id,
        prev: hit.id,
      }
    }
  }

  const depthOf = (pid: string | null) => {
    let n = 0
    for (let p = pid; p; p = col.parent.get(p) ?? null) n++
    return n
  }

  // 흔적·완료 항목과, 상위가 이미 이 칸에 있는 항목은 같은 단계 안에서만 움직인다
  const home = same ? (col.parent.get(drag.id) ?? null) : parentIn(col.nodes, task, false)
  if (!free || (!same && home)) {
    const level = (col.children.get(home) ?? []).filter((n) => !own.has(n.id) && !col.sunk.has(n.id))
    const extent = (id: string): [number, number] => {
      const r = rectOf(id)
      const sub = (col.children.get(id) ?? []).map((k) => extent(k.id))
      return [Math.min(r?.top ?? 0, ...sub.map((e) => e[0])), Math.max(r?.bottom ?? 0, ...sub.map((e) => e[1]))]
    }
    const ext = level.map((n) => extent(n.id))
    const i = ext.findIndex((e) => y < (e[0] + e[1]) / 2)
    const edge =
      i >= 0 ? ext[i][0] - 3 : ext.length ? ext[ext.length - 1][1] : ((home && rectOf(home)?.bottom) ?? b.top)
    const ref = i >= 0 ? level[i].id : (level[level.length - 1]?.id ?? null)
    return {
      ...base,
      ...at(home, ref, i < 0),
      mode: 'line',
      parent: undefined,
      y: toY(edge || b.top),
      left: depthOf(home) * INDENT,
    }
  }

  const line = (pid: string | null, ref: string | null, after: boolean, edge: number): DropPlan => ({
    ...base,
    ...at(pid, ref, after),
    mode: 'line',
    parent: pid ?? (home ? null : undefined),
    y: toY(edge),
    left: depthOf(pid) * INDENT,
  })

  const live = rows.filter((r) => !col.sunk.has(rootOf(col, r.id)))
  if (live.length === 0) return line(null, null, false, b.top)
  let i = live.findIndex((r) => y < mid(rectOf(r.id)))
  if (i < 0) i = live.length
  const above = live[i - 1]
  const below = live[i]
  if (!above) return line(null, below.id, false, (rectOf(below.id)?.top ?? b.top) - 3)

  // Notion 처럼 가로 위치로 들여쓰기 단계를 고른다
  const min = below?.depth ?? 0
  const max = Math.max(min, above.depth)
  const want = Math.min(max, Math.max(min, Math.floor((x - b.left - 10) / INDENT)))
  const edge = rectOf(above.id)?.bottom ?? b.top
  if (below && want === below.depth && below.depth > above.depth && !above.ghost) return line(above.id, below.id, false, edge)
  let ref = above.id
  for (let d = above.depth; d > want; d--) ref = col.parent.get(ref) ?? ref
  let pid = col.parent.get(ref) ?? null
  while (pid && col.nodes.get(pid)?.ghost) {
    ref = pid
    pid = col.parent.get(ref) ?? null
  }
  return line(pid, ref, true, edge)
}

const inside = (r: DOMRect | undefined, y: number) => !!r && y >= r.top && y < r.bottom
const mid = (r: DOMRect | undefined) => (r ? (r.top + r.bottom) / 2 : 0)

function rootOf(col: Column, id: string): string {
  let cur = id
  for (let p = col.parent.get(cur); p; p = col.parent.get(cur)) cur = p
  return cur
}

/** 계산된 자리를 실제 데이터에 반영 */
export function applyDrop(p: DropPlan, tree: Tree, actions: Actions) {
  const task = tree.byId.get(p.id)
  if (!task) return
  const ghost = p.order.find((n) => n.id === p.id)?.ghost
  if (ghost) {
    writeOrder(p.order, p.date, p.id, actions)
    if (p.date && ghost.sort !== p.order.findIndex((n) => n.id === p.id))
      actions.setGhostSort(task, p.date, p.order.findIndex((n) => n.id === p.id))
    return
  }
  const moved = task.scheduled_date !== p.date
  const at = p.order.findIndex((n) => n.id === p.id)
  const sort = at >= 0 ? at : endSort()
  if (moved) actions.moveTask(task, p.date, undefined, sort)
  writeOrder(p.order, p.date, p.id, actions)

  const links = linkChanges([...tree.byId.values()], {
    id: p.id,
    mode: p.mode,
    prev: p.prev,
    next: p.next,
    keep: moved && p.parent === undefined,
  })
  const patch: Partial<Pick<Task, 'sort_order' | 'parent_id' | 'after_id'>> = {}
  if (!moved && task.sort_order !== sort) patch.sort_order = sort
  if (p.parent !== undefined && p.parent !== task.parent_id) patch.parent_id = p.parent
  if (links.has(p.id)) {
    const prev = links.get(p.id) ?? null
    patch.after_id = prev
    // 연속 계획 사이에 끼워 넣으면 같은 상위 계획에 속하게 된다
    const up = prev ? (tree.byId.get(prev)?.parent_id ?? null) : null
    if (prev && up !== task.parent_id) patch.parent_id = up
  }
  if (Object.keys(patch).length) actions.patchTask(p.id, patch)
  for (const [id, after] of links) if (id !== p.id) actions.patchTask(id, { after_id: after })
}

function writeOrder(order: ColNode[], date: string | null, skip: string, actions: Actions) {
  order.forEach((n, i) => {
    if (n.id === skip) return
    if (n.ghost) {
      if (date && n.ghost.sort !== i) actions.setGhostSort(n.task, date, i)
    } else if (n.task.sort_order !== i) actions.setSort(n.task, i)
  })
}

