import type { Task } from './types'

export function sameRow(a: Task, b: Task) {
  const keys = Object.keys(b) as (keyof Task)[]
  return keys.every((k) => a[k] === b[k])
}

/** 전체를 받을 때와 같은 범위: 끝난 할 일은 최근 것만, 상위 계획의 하위와 주간 이상 목표는 모두 */
export const keepInRange = (t: Task, cutoff: string) =>
  t.status === 'todo' || t.updated_at >= cutoff || t.scale !== 'day' || (t.status === 'done' && t.parent_id !== null)

interface Options<Op> {
  /** rows 가 전체인지, 바뀐 것만인지 */
  full: boolean
  /** 화면의 것이 더 새로운 항목 */
  mine: Set<string>
  /** 지워진 항목 */
  dead: Set<string>
  /** 아직 저장되지 않은 변경 */
  queued: Map<string, Op[]>
  patch: (t: Task | undefined, ops: Op[]) => Task | undefined
  keep: (t: Task) => boolean
}

/** 받은 내용을 화면의 목록에 합친다. 바뀌지 않은 항목은 같은 객체로 남겨 다시 그리지 않게 한다 */
export function mergeTasks<Op>(prev: Task[], rows: Task[], o: Options<Op>): Task[] {
  const got = new Map(rows.map((t) => [t.id, t]))
  const old = new Map(prev.map((t) => [t.id, t]))
  const out: Task[] = []
  const put = (id: string) => {
    if (o.dead.has(id)) return
    const was = old.get(id)
    if (o.mine.has(id)) {
      // 받는 사이에 지운 것은 서버가 돌려줘도 되살리지 않는다
      if (was) out.push(was)
      return
    }
    const ops = o.queued.get(id)
    const row = got.get(id) ?? (o.full ? undefined : was)
    const next = ops ? o.patch(row, ops) : row
    if (!next || (!ops && !o.keep(next))) return
    out.push(was && sameRow(was, next) ? was : next)
  }
  for (const t of prev) put(t.id)
  const ids = new Set([...got.keys(), ...o.queued.keys()])
  for (const id of ids) if (!old.has(id)) put(id)
  return out.length === prev.length && out.every((t, i) => t === prev[i]) ? prev : out
}
