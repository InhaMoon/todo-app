import type { Task } from './types'

/** 앞 계획 바로 뒤에 이어지는 계획이 오도록 정렬 (나머지 순서는 유지) */
export function chainOrder<T>(list: T[], idOf: (x: T) => string, prevOf: (x: T) => string | null): T[] {
  const ids = new Set(list.map(idOf))
  const next = new Map<string, T[]>()
  const heads: T[] = []
  for (const x of list) {
    const p = prevOf(x)
    if (p && p !== idOf(x) && ids.has(p)) next.set(p, [...(next.get(p) ?? []), x])
    else heads.push(x)
  }
  const out: T[] = []
  const seen = new Set<string>()
  const walk = (x: T) => {
    if (seen.has(idOf(x))) return
    seen.add(idOf(x))
    out.push(x)
    next.get(idOf(x))?.forEach(walk)
  }
  heads.forEach(walk)
  list.forEach(walk)
  return out
}

/** 연속으로 이어진 것끼리 같은 값(맨 앞 항목의 id)을 갖게 한다 */
export function chainRoots<T>(list: T[], idOf: (x: T) => string, prevOf: (x: T) => string | null): Map<string, string> {
  const prev = new Map(list.map((x) => [idOf(x), prevOf(x)]))
  const out = new Map<string, string>()
  for (const x of list) {
    const seen = new Set<string>()
    let cur = idOf(x)
    for (let p = prev.get(cur); p && prev.has(p) && !seen.has(p); p = prev.get(p)) {
      seen.add(cur)
      cur = p
    }
    // 서로 물린 연결이면 어디서 시작하든 같은 값이 되게 한다
    out.set(idOf(x), prev.get(cur) && prev.has(prev.get(cur) as string) ? [...seen, cur].sort()[0] : cur)
  }
  return out
}

export const chainTasks = (list: Task[]) =>
  chainOrder(
    list,
    (t) => t.id,
    (t) => t.after_id,
  )

export interface Move {
  id: string
  mode: 'line' | 'nest' | 'link'
  /** 놓인 자리의 바로 앞/뒤 항목 */
  prev: string | null
  next: string | null
  /** 묶음 밖으로 끌어냄 → 제자리 옆이라도 연결을 푼다 */
  release: boolean
}

/** 이동 결과로 바뀌는 "앞 계획" 연결들. 빠져나온 자리는 앞뒤를 다시 이어 준다 */
export function linkChanges(tasks: Task[], m: Move): Map<string, string | null> {
  const orig = new Map(tasks.map((t) => [t.id, t.after_id]))
  const cur = new Map(orig)
  const mine = orig.get(m.id) ?? null
  const followers = tasks.filter((t) => t.after_id === m.id)

  const detach = () => {
    for (const f of followers) cur.set(f.id, mine === f.id ? null : mine)
    cur.set(m.id, null)
  }
  const joinAfter = (prev: string) => {
    detach()
    for (const [id, after] of cur) if (after === prev && id !== m.id) cur.set(id, m.id)
    cur.set(m.id, prev)
  }

  if (m.mode === 'link' && m.prev) joinAfter(m.prev)
  else if (m.mode === 'nest') detach()
  else if (m.prev && m.next && orig.get(m.next) === m.prev) joinAfter(m.prev)
  else if (m.release) detach()
  else {
    const okPrev = mine === null || mine === m.prev
    const okNext = followers.length === 0 || followers.some((f) => f.id === m.next)
    if (!okPrev || !okNext) detach()
  }

  // 앞뒤가 서로 물리면 순서를 정할 수 없으므로 그 연결은 끊는다
  const loops = (id: string) => {
    const seen = new Set<string>()
    for (let p = cur.get(id); p && !seen.has(p); p = cur.get(p)) {
      if (p === id) return true
      seen.add(p)
    }
    return false
  }
  for (const id of [m.id, ...followers.map((f) => f.id)]) if (loops(id)) cur.set(id, null)

  const out = new Map<string, string | null>()
  for (const [id, after] of cur) if (after !== orig.get(id)) out.set(id, after)
  return out
}

/** 자리는 그대로 두고 연속만 푼다 */
export const releaseLinks = (tasks: Task[], id: string) =>
  linkChanges(tasks, { id, mode: 'nest', prev: null, next: null, release: true })
