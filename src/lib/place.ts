import type { Actions } from '../hooks/useAppData'
import { linkChanges, releaseLinks } from './chain'
import { nodeSort, parentIn, type ColNode, type Column, type Row } from './column'
import type { DragInfo } from './dnd'
import { endSort, placeSorts } from './sort'
import { descendants, type Tree } from './tree'
import type { Task } from './types'

export const INDENT = 22
const EDGE = 0.27

export interface DropPlan {
  id: string
  date: string | null
  /** release = 연속만 풀기, keep = 제자리 (연속 계획은 여기에 놓으면 그대로) */
  mode: 'line' | 'nest' | 'link' | 'release' | 'keep'
  /** undefined = 상위 계획 유지 */
  parent: string | null | undefined
  prev: string | null
  next: string | null
  order: ColNode[]
  /** 연속 묶음 밖으로 끌어내 연결이 풀림 */
  release: boolean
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
  const free = task.status === 'todo'
  if (!same && !free) return null

  const b = box.getBoundingClientRect()
  const rectOf = (id: string) => box.querySelector(`[data-row-id="${id}"]`)?.getBoundingClientRect()
  /** 끄는 항목이 속한 묶음(미완수/완료). 이 안에서만 자리를 옮긴다 */
  const rank = same ? (col.rank.get(drag.id) ?? 0) : 0
  const self: ColNode = (same && col.nodes.get(drag.id)) || { id: drag.id, task, ghost: null }

  const own = new Set<string>()
  if (same) {
    const add = (id: string) => {
      own.add(id)
      col.children.get(id)?.forEach((k) => add(k.id))
    }
    add(drag.id)
  }
  /** 다른 날에 있는 하위도 포함한다. 그 아래로는 들어갈 수 없다 */
  const under = descendants(tree, drag.id)
  const all = col.blocks.flatMap((k) => k.rows)
  const toY = (v: number) => Math.max(0, v - b.top + box.scrollTop)
  const linked = same && free && chainRun(col, drag.id).length > 1
  const pull = (r: DOMRect, row: Row, mode: 'release' | 'keep'): DropPlan => ({
    id: drag.id,
    date,
    mode,
    parent: undefined,
    prev: null,
    next: null,
    order: [],
    release: true,
    y: toY(r.top),
    h: r.height,
    left: row.depth * INDENT,
  })
  const mine = all.find((r) => own.has(r.id) && inside(rectOf(r.id), y))
  if (mine) {
    const r = rectOf(drag.id)
    const row = all.find((x) => x.id === drag.id)
    if (!linked || !r || !row) return 'self'
    return pull(r, row, 'keep')
  }
  const rows = all.filter((r) => !own.has(r.id))

  /** 이어진 계획 묶음의 화면 범위를 벗어났는지 */
  function isOut(): boolean {
    if (!same) return !!task?.after_id || [...tree.byId.values()].some((t) => t.after_id === drag.id)
    const run = chainRun(col, drag.id)
    if (run.length < 2) return false
    const ids = new Set<string>()
    const add = (id: string) => {
      ids.add(id)
      col.children.get(id)?.forEach((k) => add(k.id))
    }
    run.forEach(add)
    const rs = [...ids].flatMap((id) => rectOf(id) ?? [])
    return y < Math.min(...rs.map((r) => r.top)) || y > Math.max(...rs.map((r) => r.bottom))
  }

  const at = (pid: string | null, ref: string | null, after: boolean) => {
    const level = (col.children.get(pid) ?? []).filter((n) => n.id !== drag.id)
    const active = pid === null ? level.filter((n) => col.rank.get(n.id) === rank) : level
    const i = ref === null ? 0 : active.findIndex((n) => n.id === ref)
    const idx = i < 0 ? active.length : ref !== null && after ? i + 1 : i
    const real = (n: ColNode | undefined) => (n && !n.ghost ? n.id : null)
    return {
      prev: real(active[idx - 1]),
      next: real(active[idx]),
      order: [...active.slice(0, idx), self, ...active.slice(idx)],
    }
  }
  const release = free && isOut()
  const base = { id: drag.id, date, h: 0, release }

  const hit = rows.find((r) => inside(rectOf(r.id), y))
  if (hit && free && !hit.ghost && hit.task.status === 'todo') {
    const r = rectOf(hit.id) as DOMRect
    // 이미 이어져 있는 앞 계획의 오른쪽 칸 = 연속 해제
    if (linked && hit.id === task.after_id && x >= r.left + r.width / 2) return pull(r, hit, 'release')
    const f = (y - r.top) / r.height
    if (f > EDGE && f < 1 - EDGE && !under.has(hit.id)) {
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

  const extent = (id: string): [number, number] => {
    const r = rectOf(id)
    const sub = (col.children.get(id) ?? []).map((k) => extent(k.id))
    return [Math.min(r?.top ?? Infinity, ...sub.map((e) => e[0])), Math.max(r?.bottom ?? 0, ...sub.map((e) => e[1]))]
  }

  // 완료 항목과, 상위가 이미 이 칸에 있는 항목은 같은 단계 안에서만 움직인다
  const home = same ? (col.parent.get(drag.id) ?? null) : parentIn(col.nodes, task)
  if (!free || (!same && home)) {
    const level = (col.children.get(home) ?? []).filter(
      (n) => !own.has(n.id) && (home !== null || col.rank.get(n.id) === rank),
    )
    if (same && level.length === 0) return 'self'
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

  const line = (pid: string | null, ref: string | null, after: boolean, edge: number): DropPlan => {
    // 자기 하위의 아래라면 그 하위의 바로 뒤로 나온다
    while (pid && under.has(pid)) {
      ref = pid
      after = true
      pid = col.parent.get(pid) ?? null
    }
    return {
      ...base,
      ...at(pid, ref, after),
      mode: 'line',
      parent: pid ?? (home ? null : undefined),
      y: toY(edge),
      left: depthOf(pid) * INDENT,
    }
  }

  const live = rows.filter((r) => col.rank.get(rootOf(col, r.id)) === 0)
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
  const shown = all.filter((r) => col.rank.get(rootOf(col, r.id)) === 0)
  const last = below ? shown[shown.findIndex((r) => r.id === below.id) - 1] : shown[shown.length - 1]
  const edge = rectOf((last ?? above).id)?.bottom ?? b.top
  if (below && want === below.depth && below.depth > above.depth && !above.ghost)
    return line(above.id, below.id, false, edge)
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

/** 같은 단계에서 이 항목과 연속으로 이어진 항목들 */
function chainRun(col: Column, id: string): string[] {
  const level = col.children.get(col.parent.get(id) ?? null) ?? []
  const tied = (i: number) =>
    i > 0 && i < level.length && level[i].task.after_id === level[i - 1].id && !!level[i].ghost === !!level[i - 1].ghost
  const at = level.findIndex((n) => n.id === id)
  let a = at
  let z = at
  while (tied(a)) a--
  while (tied(z + 1)) z++
  return level.slice(a, z + 1).map((n) => n.id)
}

function rootOf(col: Column, id: string): string {
  let cur = id
  for (let p = col.parent.get(cur); p; p = col.parent.get(cur)) cur = p
  return cur
}

/** 계산된 자리를 실제 데이터에 반영 */
export function applyDrop(p: DropPlan, tree: Tree, actions: Actions) {
  const task = tree.byId.get(p.id)
  if (!task || p.mode === 'keep') return
  if (p.mode === 'release') {
    for (const [id, after] of releaseLinks([...tree.byId.values()], p.id)) actions.patchTask(id, { after_id: after })
    return
  }
  const sorts = placeSorts(
    p.order.map((n) => ({ id: n.id, sort: nodeSort(n) })),
    p.id,
  )
  for (const n of p.order) {
    const v = sorts.get(n.id)
    if (v !== undefined && n.id !== p.id && !n.ghost) actions.setSort(n.task, v)
  }

  const moved = task.scheduled_date !== p.date
  const sort = sorts.get(p.id) ?? endSort()
  if (moved) actions.moveTask(task, p.date, undefined, sort)

  // 자기 하위와는 연속으로 잇지 않는다
  const under = descendants(tree, p.id)
  const split = [p.prev, p.next].some((id) => id && under.has(id))
  const links = linkChanges([...tree.byId.values()], {
    id: p.id,
    mode: p.mode,
    prev: split ? null : p.prev,
    next: split ? null : p.next,
    release: p.release,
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
  if (patch.parent_id && (patch.parent_id === p.id || under.has(patch.parent_id))) delete patch.parent_id
  if (Object.keys(patch).length) actions.patchTask(p.id, patch)
  for (const [id, after] of links) if (id !== p.id) actions.patchTask(id, { after_id: after })
}
