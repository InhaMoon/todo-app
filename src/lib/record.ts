import { STAR_MAX } from './star'
import { addDays, daysBetween, formatDate, monthStart, weekStart, yearStart } from './dates'
import { shiftKey, taskPeriod } from './tree'
import type { Scale, Task } from './types'

/** 통계에 필요한 항목만 */
export type Rec = Pick<
  Task,
  | 'id'
  | 'scale'
  | 'status'
  | 'scheduled_date'
  | 'target_week'
  | 'target_month'
  | 'target_year'
  | 'life_stage'
  | 'completed_at'
  | 'rollover_count'
  | 'deleted_at'
  | 'star_on'
>
export const REC_COLUMNS =
  'id,scale,status,scheduled_date,target_week,target_month,target_year,life_stage,completed_at,rollover_count,deleted_at,star_on'

export type Range = 'week' | 'month' | 'year' | 'all'

export function rangeOf(r: Range, today: string): [string, string] {
  if (r === 'week') return [weekStart(today), addDays(weekStart(today), 6)]
  if (r === 'month') return [monthStart(today), addDays(shiftKey('month', monthStart(today), 1), -1)]
  if (r === 'year') return [yearStart(today), `${today.slice(0, 4)}-12-31`]
  return ['', '9999']
}

function lastDay(scale: Scale, key: string): string {
  if (scale === 'week') return addDays(key, 6)
  if (scale === 'month') return addDays(shiftKey('month', key, 1), -1)
  if (scale === 'year') return `${key.slice(0, 4)}-12-31`
  return key
}

/** 기간에 걸치는 계획의 완료/전체. 포기한 것은 세지 않는다 */
export function tally(recs: Rec[], scale: Scale, [from, to]: [string, string], today: string) {
  let done = 0
  let total = 0
  for (const t of recs) {
    const key = t.scale === scale && t.status !== 'dropped' ? taskPeriod(t as Task) : null
    if (!key || key > to || lastDay(scale, key) < from) continue
    // 아직 오지 않은 날의 할 일은 못 한 일이 아니다
    if (scale === 'day' && key > today && t.status !== 'done') continue
    total++
    if (t.status === 'done') done++
  }
  return { done, total }
}

/** 해낸 날: 할 일이 놓인 날짜, 없으면 완료를 누른 날 */
export const doneDate = (t: Rec): string | null =>
  t.status !== 'done' ? null : (t.scheduled_date ?? (t.completed_at ? formatDate(new Date(t.completed_at)) : null))

/** 일요일 week 에 시작하는 한 주의 요약 */
export function weekSummary(recs: Rec[], checkins: string[], week: string) {
  const end = addDays(week, 6)
  const before = addDays(week, -7)
  const days = Array<number>(7).fill(0)
  const stars = new Map<string, number>()
  const goals = { done: 0, total: 0 }
  let prev = 0
  for (const t of recs) {
    if (t.status === 'dropped') continue
    if (t.scale === 'week' && t.target_week === week) {
      goals.total++
      if (t.status === 'done') goals.done++
    }
    const d = t.scale === 'day' ? doneDate(t) : null
    if (!d || d < before || d > end) continue
    if (d < week) {
      prev++
      continue
    }
    days[daysBetween(week, d)]++
    if (t.star_on === d) stars.set(d, (stars.get(d) ?? 0) + 1)
  }
  return {
    days,
    done: days.reduce((a, b) => a + b, 0),
    prev,
    goals,
    attended: checkins.filter((d) => d >= week && d <= end).length,
    top: [...stars.values()].filter((n) => n >= STAR_MAX).length,
  }
}

const STEPS = [10, 30, 50, 100, 200, 300, 500, 700, 1000]

/** 지나온 이정표와 다음 이정표 */
export function milestone(n: number): { from: number; to: number } {
  const to = STEPS.find((s) => s > n) ?? (Math.floor(n / 500) + 1) * 500
  const from = STEPS.filter((s) => s <= n).at(-1) ?? 0
  return { from: n >= 1000 ? to - 500 : from, to }
}
