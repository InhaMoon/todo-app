import type { Actions } from '../hooks/useAppData'
import { chainRoots, releaseLinks } from './chain'
import { addDays, monthStart, weekStart } from './dates'
import { SCALE_RANK, taskPeriod, type Tree } from './tree'
import type { Task } from './types'

/** 달력에서 한 달이 걸치는 주(일요일 시작)들 */
export function monthWeeks(month: string): string[] {
  const out: string[] = []
  for (let w = weekStart(month); monthStart(w) <= month; w = addDays(w, 7)) out.push(w)
  return out
}

/** 장기계획 카드 안에 펼쳐 보이는 하위: 할 일, 그리고 같은 기간에 놓인 같은 단위의 계획 */
export const shownInside = (parent: Task, kid: Task) =>
  kid.scale === 'day' || (kid.scale === parent.scale && taskPeriod(kid) === taskPeriod(parent))

/** 다른 카드 안에 들어가 보이는 항목이면 그 카드 */
export function holder(tree: Tree, t: Task): Task | null {
  const p = t.parent_id ? tree.byId.get(t.parent_id) : undefined
  return p && p.status !== 'dropped' && shownInside(p, t) ? p : null
}

export const canHold = (parent: Task, kid: Task) => SCALE_RANK[parent.scale] >= SCALE_RANK[kid.scale]

const byOrder = (a: Task, b: Task) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at)

/** 기간 한 칸에 놓이는 계획들. 끝난 것은 아래로, 연속은 전부 끝나야 함께 내려간다 */
export function slotTasks(tasks: Task[], tree: Tree, scale: Task['scale'], key: string): Task[] {
  const list = tasks.filter(
    (t) => t.scale === scale && t.status !== 'dropped' && taskPeriod(t) === key && !holder(tree, t),
  )
  const roots = chainRoots(
    list,
    (t) => t.id,
    (t) => t.after_id,
  )
  const open = new Set(list.filter((t) => t.status !== 'done').map((t) => roots.get(t.id)))
  const last = (t: Task) => Number(!open.has(roots.get(t.id)))
  return list.sort((a, b) => last(a) - last(b) || byOrder(a, b))
}

/** 할 일을 이 기간의 계획으로 바꾼다. 더 작은 단위의 계획 아래에는 둘 수 없으므로 그때만 상위에서 떼어 낸다 */
export function makePlan(t: Task, scale: Task['scale'], key: string | null, tree: Tree, actions: Actions) {
  for (const [id, after] of releaseLinks([...tree.byId.values()], t.id)) actions.patchTask(id, { after_id: after })
  const up = t.parent_id ? tree.byId.get(t.parent_id) : undefined
  actions.toPlan(t, scale, key, up && SCALE_RANK[up.scale] >= SCALE_RANK[scale] ? up.id : null)
}
