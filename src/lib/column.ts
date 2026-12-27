import { chainOrder, chainRoots } from './chain'
import type { Tree } from './tree'
import type { Task, TaskEvent } from './types'

/** 날짜 칸의 크기와 모양 (빈 자리 표시도 같은 크기) */
export const COLUMN_BOX =
  'flex h-full min-w-0 w-[84vw] shrink-0 snap-center flex-col rounded-2xl border p-3 transition-colors md:w-[min(512px,84vw)]'

export interface Ghost {
  task: Task
  /** 옮겨 간 날짜. 대기로 갔으면 null */
  to: string | null
  sort: number | null
  /** 방금 옮겨서 아직 되돌릴 수 있음. 원래 자리에 그대로 보여 준다 */
  undo?: boolean
}

export interface ColNode {
  id: string
  task: Task
  ghost: Ghost | null
}

export interface Row extends ColNode {
  depth: number
  last: boolean
  /** 바로 위 형제에서 이어지는 연속 계획 */
  linked: boolean
  /** 앞 계획이 아직 끝나지 않음 */
  blocked: boolean
  /** 이 칸에 붙어 있지 않은, 끝나지 않은 앞 계획 */
  before: Task | null
  /** 바깥 단계별로 세로선이 아래 형제까지 이어지는지 */
  guides: boolean[]
  /** 이 칸에 없는 하위 계획 안내. 예: "다른 날 2개" */
  away: string
}

/** 칸 안의 묶음 순서: 미완수 → 이미 이월 → 완료. 하위 계획끼리는 나누지 않고 놓은 순서를 지킨다 */
export type Rank = 0 | 1 | 2

export interface Block {
  key: string
  rank: Rank
  /** 다른 날짜에 있는 상위 계획 (이 칸에 없을 때만) */
  label: Task | null
  rows: Row[]
}

export interface Column {
  nodes: Map<string, ColNode>
  parent: Map<string, string | null>
  children: Map<string | null, ColNode[]>
  rank: Map<string, Rank>
  blocks: Block[]
}

const LAST = Number.MAX_SAFE_INTEGER

/** 이미 떠난 자리에 남은 흔적인지. 아직 되돌릴 수 있는 것은 제자리에 있는 것으로 본다 */
const left = (n: ColNode) => !!n.ghost && !n.ghost.undo

export const nodeSort = (n: ColNode) => (n.ghost ? (n.ghost.sort ?? LAST) : n.task.sort_order)

const byNode = (a: ColNode, b: ColNode) =>
  nodeSort(a) - nodeSort(b) || a.task.created_at.localeCompare(b.task.created_at)

/** 같은 칸 안에서 붙을 상위 항목. 실제 항목은 상위의 "흔적" 아래에는 붙지 않는다 */
export function parentIn(nodes: Map<string, ColNode>, task: Task, ghost: boolean): string | null {
  const p = task.parent_id ? nodes.get(task.parent_id) : undefined
  if (!p || p.id === task.id || (left(p) && !ghost)) return null
  return p.id
}

/** 다른 칸에 남아 있는 하위 계획 수를 짧게 */
function awayLabel(nodes: Map<string, ColNode>, tree: Tree, id: string, day: string | null): string {
  let dated = 0
  let later = 0
  for (const k of tree.children.get(id) ?? []) {
    const here = nodes.get(k.id)
    if (k.status !== 'todo' || (here && !here.ghost)) continue
    // 별을 붙여 Top 3에 따로 올라간 하위는 같은 날에 있다
    if (k.scheduled_date && k.scheduled_date === day) continue
    if (k.scheduled_date) dated++
    else later++
  }
  return [dated && `다른 날 ${dated}개`, later && `대기 ${later}개`].filter(Boolean).join(' · ')
}

/** 한 칸의 항목을 상위-하위가 붙은 묶음으로 구성 */
export function buildColumn(tasks: Task[], ghosts: Ghost[], tree: Tree): Column {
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
  // 하위에 미완수가 하나라도 있으면 그 묶음은 미완수로 본다
  const rank = new Map<string, Rank>()
  const rankOf = (n: ColNode): Rank => {
    const known = rank.get(n.id)
    if (known !== undefined) return known
    const kids = (children.get(n.id) ?? []).map(rankOf)
    const own: Rank = left(n) ? 1 : n.task.status === 'done' ? 2 : 0
    const v = kids.includes(0) ? 0 : own
    rank.set(n.id, v)
    return v
  }
  for (const n of nodes.values()) rankOf(n)

  const prevOf = (n: ColNode) => {
    const p = n.task.after_id ? nodes.get(n.task.after_id) : undefined
    return p && left(p) === left(n) && p.task.parent_id === n.task.parent_id ? p.id : null
  }
  // 연속 계획도 한 묶음이다. 전부 끝나야 함께 완료로 내려간다
  const heads = children.get(null) ?? []
  const roots = chainRoots(heads, (n) => n.id, prevOf)
  const low = new Map<string, Rank>()
  for (const n of heads) {
    const r = roots.get(n.id) ?? n.id
    low.set(r, Math.min(low.get(r) ?? 2, rankOf(n)) as Rank)
  }
  for (const n of heads) rank.set(n.id, low.get(roots.get(n.id) ?? n.id) ?? 0)
  for (const [k, a] of children) {
    a.sort((x, y) => (k === null ? rankOf(x) - rankOf(y) : 0) || byNode(x, y))
    children.set(
      k,
      chainOrder(a, (n) => n.id, prevOf),
    )
  }

  const blocks: Block[] = []
  const units: ColNode[][] = []
  for (const n of children.get(null) ?? []) {
    const cur = units[units.length - 1]
    if (cur && prevOf(n) === cur[cur.length - 1].id) cur.push(n)
    else units.push([n])
  }
  for (const unit of units) {
    const rows: Row[] = []
    const walk = (n: ColNode, depth: number, last: boolean, linked: boolean, guides: boolean[]) => {
      const pred = !n.ghost && n.task.status === 'todo' && n.task.after_id ? tree.byId.get(n.task.after_id) : undefined
      const blocked = pred?.status === 'todo'
      rows.push({
        ...n,
        depth,
        last,
        linked,
        guides,
        blocked,
        before: blocked && !linked ? pred : null,
        away: n.ghost ? '' : awayLabel(nodes, tree, n.id, n.task.scheduled_date),
      })
      const kids = children.get(n.id) ?? []
      const next = depth > 0 ? [...guides, !last] : guides
      kids.forEach((k, i) => walk(k, depth + 1, i === kids.length - 1, i > 0 && prevOf(k) === kids[i - 1].id, next))
    }
    unit.forEach((n, i) => walk(n, 0, true, i > 0, []))
    const root = unit[0]
    const up = !root.ghost && root.task.parent_id ? tree.byId.get(root.task.parent_id) : undefined
    const label = up && up.status !== 'dropped' ? up : null
    blocks.push({ key: root.id, rank: rankOf(root), label, rows })
  }

  // 바로 이어지는 같은 상위 계획의 항목은 한 묶음으로 표시
  const merged: Block[] = []
  for (const b of blocks) {
    const prev = merged[merged.length - 1]
    if (prev && prev.rank === b.rank && b.label && prev.label?.id === b.label.id) prev.rows = [...prev.rows, ...b.rows]
    else merged.push({ ...b })
  }
  return { nodes, parent, children, rank, blocks: merged }
}

/** 항목 하나의 이동 이력 → 뒤로 미룬 자리와 다음 날짜. 앞당긴 이동은 흔적을 남기지 않고, 되돌아온 구간은 지운다 */
export function movePath(
  events: TaskEvent[],
  current: string | null,
): { from: string; to: string; sort: number | null }[] {
  let path: { at: string; to: string | null; sort: number | null }[] = []
  const pull = (to: string) => {
    path = path.filter((p) => p.at < to)
    if (path.length) path[path.length - 1].to = to
    path.push({ at: to, to: null, sort: null })
  }
  for (const e of events) {
    if (!e.from_date || !e.to_date || e.from_date === e.to_date) continue
    if (e.to_date < e.from_date) {
      pull(e.to_date)
      continue
    }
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
  // 상세창에서 날짜를 직접 앞당긴 경우
  if (current && path.length && current < path[path.length - 1].at) pull(current)
  return path.flatMap((p) => (p.to && p.at !== current ? [{ from: p.at, to: p.to, sort: p.sort }] : []))
}
