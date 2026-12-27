import type { Tree } from './tree'
import type { Task } from './types'

export const STAR_MAX = 3

/** 그날의 가장 중요한 할 일로 골랐는지 */
export const isStar = (t: Task) => !!t.star_on && t.star_on === t.scheduled_date && t.status !== 'dropped'

export interface Picks {
  /** 고른 할 일. 상위와 함께 고른 하위는 상위 하나로 센다 */
  list: Task[]
  /** 고른 할 일과 같은 날에 놓인 그 하위 전부 */
  family: Set<string>
  full: boolean
  /** 3개를 골랐거나, 할 일이 그보다 적어 전부 골랐는지. 출석 조건이다 (db/011_star_attendance.sql 과 같은 기준) */
  decided: boolean
  /** 이 할 일에 별을 붙여도 3개를 넘지 않는지 */
  can: (t: Task) => boolean
}

/** 하루치 할 일에서 무엇을 골랐는지 */
export function pickStars(day: Task[]): Picks {
  const live = day.filter((t) => t.status !== 'dropped')
  const byId = new Map(live.map((t) => [t.id, t]))
  const kids = new Map<string, Task[]>()
  for (const t of live) {
    if (!t.parent_id || !byId.has(t.parent_id)) continue
    const a = kids.get(t.parent_id)
    if (a) a.push(t)
    else kids.set(t.parent_id, [t])
  }
  const family = new Set<string>()
  const under = new Set<string>()
  const add = (t: Task) => {
    if (family.has(t.id)) return
    family.add(t.id)
    for (const k of kids.get(t.id) ?? []) {
      under.add(k.id)
      add(k)
    }
  }
  const stars = live.filter(isStar)
  stars.forEach(add)
  const list = stars.filter((t) => !under.has(t.id))
  const full = list.length >= STAR_MAX
  // 고른 하위를 품은 상위는 별을 붙여도 개수가 늘지 않는다
  const above = new Set<string>()
  for (const t of list)
    for (let p = byId.get(t.parent_id ?? ''); p && !above.has(p.id); p = byId.get(p.parent_id ?? '')) above.add(p.id)
  return {
    list,
    family,
    full,
    decided: live.length > 0 && (full || live.every((t) => family.has(t.id))),
    can: (t) => !full || family.has(t.id) || above.has(t.id),
  }
}

/** 같은 날에 이어져 있는 하위들. 상위와 함께 별을 붙이고 뗀다 */
export function kidsOnDay(tree: Tree, id: string, date: string | null, seen = new Set([id])): Task[] {
  return (tree.children.get(id) ?? []).flatMap((k) => {
    if (k.scale !== 'day' || k.scheduled_date !== date || seen.has(k.id)) return []
    seen.add(k.id)
    return [k, ...kidsOnDay(tree, k.id, date, seen)]
  })
}
