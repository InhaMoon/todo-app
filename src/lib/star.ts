import type { Task } from './types'

export const STAR_MAX = 3

/** 그날의 가장 중요한 할 일로 골랐는지 */
export const isStar = (t: Task) => !!t.star_on && t.star_on === t.scheduled_date && t.status !== 'dropped'

/** 고른 할 일과, 같은 날에 놓인 그 하위 계획들 */
export function starFamily(tasks: Task[]): Set<string> {
  const out = new Set<string>()
  if (!tasks.some(isStar)) return out
  const kids = new Map<string, Task[]>()
  for (const t of tasks) if (t.parent_id) kids.set(t.parent_id, [...(kids.get(t.parent_id) ?? []), t])
  const add = (t: Task) => {
    if (out.has(t.id)) return
    out.add(t.id)
    kids.get(t.id)?.forEach(add)
  }
  tasks.filter(isStar).forEach(add)
  return out
}
