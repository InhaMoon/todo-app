import { addDays, formatDate, monthStart, weekStart, yearStart } from './dates'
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
>
export const REC_COLUMNS =
  'id,scale,status,scheduled_date,target_week,target_month,target_year,life_stage,completed_at,rollover_count,deleted_at'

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
export function tally(recs: Rec[], scale: Scale, [from, to]: [string, string]) {
  let done = 0
  let total = 0
  for (const t of recs) {
    const key = t.scale === scale && t.status !== 'dropped' ? taskPeriod(t as Task) : null
    if (!key || key > to || lastDay(scale, key) < from) continue
    total++
    if (t.status === 'done') done++
  }
  return { done, total }
}

/** 해낸 날: 할 일이 놓인 날짜, 없으면 완료를 누른 날 */
export const doneDate = (t: Rec): string | null =>
  t.status !== 'done' ? null : (t.scheduled_date ?? (t.completed_at ? formatDate(new Date(t.completed_at)) : null))

export function longestStreak(dates: string[]): number {
  let best = 0
  let run = 0
  let prev = ''
  for (const d of [...new Set(dates)].sort()) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1
    best = Math.max(best, run)
    prev = d
  }
  return best
}

const STEPS = [10, 30, 50, 100, 200, 300, 500, 700, 1000]

/** 지나온 이정표와 다음 이정표 */
export function milestone(n: number): { from: number; to: number } {
  const to = STEPS.find((s) => s > n) ?? (Math.floor(n / 500) + 1) * 500
  const from = STEPS.filter((s) => s <= n).at(-1) ?? 0
  return { from: n >= 1000 ? to - 500 : from, to }
}
