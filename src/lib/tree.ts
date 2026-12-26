import type { Scale, Task } from './types'
import {
  addDays,
  daysBetween,
  formatDate,
  monthDay,
  monthStart,
  parseDate,
  weekRelative,
  weekStart,
  yearStart,
} from './dates'

export const SCALES: Scale[] = ['day', 'week', 'month', 'year', 'life']
export const SCALE_RANK: Record<Scale, number> = { day: 0, week: 1, month: 2, year: 3, life: 4 }
export const SCALE_LABEL: Record<Scale, string> = {
  day: '일',
  week: '주',
  month: '월',
  year: '년',
  life: '인생',
}
export const LOWER_SCALE: Record<Scale, Scale> = {
  life: 'year',
  year: 'month',
  month: 'week',
  week: 'day',
  day: 'day',
}
export const DEFAULT_STAGES = ['청년기', '장년기', '노년기']

export function taskPeriod(t: Task): string | null {
  switch (t.scale) {
    case 'day':
      return t.scheduled_date
    case 'week':
      return t.target_week
    case 'month':
      return t.target_month
    case 'year':
      return t.target_year
    case 'life':
      return t.life_stage
  }
}

/** 어떤 날짜가 속한 기간의 키 (life는 빈 문자열) */
export function periodKeyOf(scale: Scale, date: string): string {
  switch (scale) {
    case 'day':
      return date
    case 'week':
      return weekStart(date)
    case 'month':
      return monthStart(date)
    case 'year':
      return yearStart(date)
    case 'life':
      return ''
  }
}

/** 기간 하나만 채우고 나머지는 비우는 패치 (DB 제약: 날짜 계열은 최대 1개) */
export function periodPatch(scale: Scale, key: string | null) {
  return {
    scheduled_date: scale === 'day' ? key : null,
    target_week: scale === 'week' ? key : null,
    target_month: scale === 'month' ? key : null,
    target_year: scale === 'year' ? key : null,
    life_stage: scale === 'life' ? key : null,
  }
}

export function shiftKey(scale: Scale, key: string, n: number): string {
  if (scale === 'week') return addDays(key, 7 * n)
  if (scale === 'month') {
    const d = parseDate(key)
    return formatDate(new Date(d.getFullYear(), d.getMonth() + n, 1))
  }
  if (scale === 'year') return `${parseDate(key).getFullYear() + n}-01-01`
  return key
}

export function periodLabel(scale: Scale, key: string, today: string): { main: string; rel: string } {
  if (scale === 'week') {
    return { main: `${monthDay(key)} ~ ${monthDay(addDays(key, 6))}`, rel: weekRelative(key, today) }
  }
  if (scale === 'month') {
    const d = parseDate(key)
    const t = parseDate(today)
    const diff = (d.getFullYear() - t.getFullYear()) * 12 + d.getMonth() - t.getMonth()
    const rel =
      diff === 0 ? '이번 달' : diff === 1 ? '다음 달' : diff === -1 ? '지난달' : diff > 0 ? `${diff}개월 후` : `${-diff}개월 전`
    return { main: `${d.getFullYear()}년 ${d.getMonth() + 1}월`, rel }
  }
  if (scale === 'year') {
    const y = parseDate(key).getFullYear()
    const diff = y - parseDate(today).getFullYear()
    const rel = diff === 0 ? '올해' : diff === 1 ? '내년' : diff === -1 ? '작년' : diff > 0 ? `${diff}년 후` : `${-diff}년 전`
    return { main: `${y}년`, rel }
  }
  if (scale === 'day') return { main: monthDay(key), rel: `${daysBetween(today, key)}일` }
  return { main: key, rel: '' }
}

const bySort = (a: Task, b: Task) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at)

export interface Tree {
  byId: Map<string, Task>
  children: Map<string, Task[]>
}

export function buildTree(tasks: Task[]): Tree {
  const byId = new Map(tasks.map((t) => [t.id, t]))
  const children = new Map<string, Task[]>()
  for (const t of tasks) {
    if (t.status === 'dropped' || !t.parent_id || !byId.has(t.parent_id)) continue
    const a = children.get(t.parent_id)
    if (a) a.push(t)
    else children.set(t.parent_id, [t])
  }
  for (const arr of children.values()) arr.sort(bySort)
  return { byId, children }
}

export interface Stat {
  done: number
  total: number
}

/** 하위 항목(잎 기준)의 완료/전체. 하위가 없으면 자기 자신 1개 */
export function computeStats(tree: Tree): Map<string, Stat> {
  const memo = new Map<string, Stat>()
  const visiting = new Set<string>()
  const visit = (t: Task): Stat => {
    const cached = memo.get(t.id)
    if (cached) return cached
    if (visiting.has(t.id)) return { done: 0, total: 0 }
    visiting.add(t.id)
    const kids = tree.children.get(t.id) ?? []
    let r: Stat
    if (kids.length === 0) r = { done: t.status === 'done' ? 1 : 0, total: 1 }
    else {
      r = { done: 0, total: 0 }
      for (const k of kids) {
        const s = visit(k)
        r.done += s.done
        r.total += s.total
      }
    }
    visiting.delete(t.id)
    memo.set(t.id, r)
    return r
  }
  for (const t of tree.byId.values()) if (t.status !== 'dropped') visit(t)
  return memo
}

export function descendants(tree: Tree, id: string): Set<string> {
  const out = new Set<string>()
  const stack = [id]
  while (stack.length) {
    const cur = stack.pop() as string
    for (const k of tree.children.get(cur) ?? []) {
      if (!out.has(k.id)) {
        out.add(k.id)
        stack.push(k.id)
      }
    }
  }
  return out
}

/** 상위 계획 경로 (가까운 상위부터 최대 n개) 를 "A › B" 로 */
export function breadcrumb(tree: Tree, t: Task, max = 2): string | null {
  const names: string[] = []
  let cur = t.parent_id ? tree.byId.get(t.parent_id) : undefined
  let guard = 0
  while (cur && guard++ < 10) {
    names.unshift(cur.title)
    cur = cur.parent_id ? tree.byId.get(cur.parent_id) : undefined
  }
  if (names.length === 0) return null
  return names.slice(-max).join(' › ')
}

/** 하위 계획을 새로 만들 때의 기본 기간 */
export function defaultKey(scale: Scale, parent: Task | undefined, today: string): string | null {
  if (scale === 'day') return null
  if (scale === 'life') return parent?.life_stage ?? DEFAULT_STAGES[0]
  const pk = parent ? taskPeriod(parent) : null
  if (scale === 'week') {
    if (parent?.scale === 'month' && pk) {
      return monthStart(weekStart(today)) === pk || monthStart(today) === pk
        ? weekStart(today)
        : weekStart(pk)
    }
    if (parent?.scale === 'week' && pk) return pk
    return weekStart(today)
  }
  if (scale === 'month') {
    if (parent?.scale === 'year' && pk) return yearStart(today) === pk ? monthStart(today) : pk
    if (parent?.scale === 'month' && pk) return pk
    return monthStart(today)
  }
  if (parent?.scale === 'year' && pk) return pk
  return yearStart(today)
}
