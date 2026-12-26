import type { Tree } from './tree'
import type { Task, TaskEvent } from './types'

export interface Ghost {
  task: Task
  to: string
  sort: number | null
}

export interface ColNode {
  id: string
  task: Task
  ghost: Ghost | null
}

export interface Row extends ColNode {
  depth: number
  last: boolean
  /** 바깥 단계별로 세로선이 아래 형제까지 이어지는지 */
  guides: boolean[]
}

export interface Block {
  key: string
  /** 다른 날짜에 있는 상위 계획 (이 칸에 없을 때만) */
  label: Task | null
  rows: Row[]
  sunk: boolean
}

export interface Column {
  nodes: Map<string, ColNode>
  parent: Map<string, string | null>
  children: Map<string | null, ColNode[]>
  sunk: Set<string>
  blocks: Block[]
}

const LAST = Number.MAX_SAFE_INTEGER

export const nodeSort = (n: ColNode) => (n.ghost ? (n.ghost.sort ?? LAST) : n.task.sort_order)

const byNode = (a: ColNode, b: ColNode) =>
  nodeSort(a) - nodeSort(b) || a.task.created_at.localeCompare(b.task.created_at)

/** 같은 칸 안에서 붙을 상위 항목. 실제 항목은 상위의 "흔적" 아래에는 붙지 않는다 */
export function parentIn(nodes: Map<string, ColNode>, task: Task, ghost: boolean): string | null {
  const p = task.parent_id ? nodes.get(task.parent_id) : undefined
  if (!p || p.id === task.id || (p.ghost && !ghost)) return null
  return p.id
}

/** 한 칸의 항목을 상위-하위가 붙은 묶음으로 구성. sink=true 면 전부 끝난 묶음을 아래로 내린다 */
export function buildColumn(tasks: Task[], ghosts: Ghost[], tree: Tree, sink: boolean): Column {
  const nodes = new Map<string, ColNode>()
  for (const g of ghosts) nodes.set(g.task.id, { id: g.task.id, task: g.task, ghost: g })
  for (const t of tasks) if (t.status !== 'dropped') nodes.set(t.id, { id: t.id, task: t, ghost: null })

  const parent = new Map<string, string | null>()
  for (const n of nodes.values()) {
    let pid = parentIn(nodes, n.task, n.ghost !== null)
    const seen = new Set([n.id])
    for (let cur = pid; cur; cur = parent.get(cur) ?? null) {
      if (seen.has(cur)) {
        pid = null
        break
      }
      seen.add(cur)
    }
    parent.set(n.id, pid)
  }

  const children = new Map<string | null, ColNode[]>()
  for (const n of nodes.values()) {
    const pid = parent.get(n.id) ?? null
    const a = children.get(pid)
    if (a) a.push(n)
    else children.set(pid, [n])
  }
  for (const a of children.values()) a.sort(byNode)

  const sunk = new Set<string>()
  const blocks: Block[] = []
  for (const root of children.get(null) ?? []) {
    const rows: Row[] = []
    const walk = (n: ColNode, depth: number, last: boolean, guides: boolean[]) => {
      rows.push({ ...n, depth, last, guides })
      const kids = children.get(n.id) ?? []
      const next = depth > 0 ? [...guides, !last] : guides
      kids.forEach((k, i) => walk(k, depth + 1, i === kids.length - 1, next))
    }
    walk(root, 0, true, [])
    const isSunk = sink && rows.every((r) => !r.ghost && r.task.status === 'done')
    if (isSunk) sunk.add(root.id)
    const up = !root.ghost && !isSunk && root.task.parent_id ? tree.byId.get(root.task.parent_id) : undefined
    const label = up && up.status !== 'dropped' ? up : null
    blocks.push({ key: root.id, label, rows, sunk: isSunk })
  }
  blocks.sort((a, b) => Number(a.sunk) - Number(b.sunk))
  children.set(
    null,
    blocks.map((b) => nodes.get(b.key) as ColNode),
  )

  // 바로 이어지는 같은 상위 계획의 항목은 한 묶음으로 표시
  const merged: Block[] = []
  for (const b of blocks) {
    const prev = merged[merged.length - 1]
    if (prev && b.label && prev.label?.id === b.label.id) prev.rows = [...prev.rows, ...b.rows]
    else merged.push({ ...b })
  }
  return { nodes, parent, children, sunk, blocks: merged }
}

/** 항목 하나의 이동 이력 → 지나온 날짜와 다음 날짜. 되돌아온 구간은 지운다 */
export function movePath(events: TaskEvent[], current: string | null): { from: string; to: string; sort: number | null }[] {
  let path: { at: string; to: string | null; sort: number | null }[] = []
  for (const e of events) {
    if (!e.from_date || !e.to_date || e.from_date === e.to_date) continue
    const i = path.findIndex((p) => p.at === e.from_date)
    if (i >= 0) path = path.slice(0, i + 1)
    else path.push({ at: e.from_date, to: null, sort: null })
    const cur = path[path.length - 1]
    cur.to = e.to_date
    cur.sort = e.from_sort ?? null
    const j = path.findIndex((p) => p.at === e.to_date)
    if (j >= 0) {
      path = path.slice(0, j + 1)
      path[j].to = null
    } else path.push({ at: e.to_date, to: null, sort: null })
  }
  return path.flatMap((p) => (p.to && p.at !== current ? [{ from: p.at, to: p.to, sort: p.sort }] : []))
}
