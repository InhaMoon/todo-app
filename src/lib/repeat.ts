import { parseDate } from './dates'
import type { Rule } from './types'

export const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']
export const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6]
const WORKDAYS = [1, 2, 3, 4, 5]

export type RuleKind = 'day' | 'work' | 'week' | 'month'
export const KINDS: { id: RuleKind; label: string }[] = [
  { id: 'day', label: '매일' },
  { id: 'work', label: '평일' },
  { id: 'week', label: '매주' },
  { id: 'month', label: '매월' },
]

const same = (a: number[], b: number[]) => a.length === b.length && b.every((x) => a.includes(x))

export function kindOf(r: Rule): RuleKind {
  if (!r.days) return 'month'
  return same(r.days, EVERY_DAY) ? 'day' : same(r.days, WORKDAYS) ? 'work' : 'week'
}

/** 종류를 고르면 date의 요일이나 날짜에 맞춘 규칙 */
export function ruleFor(kind: RuleKind, date: string): Rule {
  const d = parseDate(date)
  if (kind === 'month') return { days: null, month_day: d.getDate() }
  return { days: kind === 'day' ? EVERY_DAY : kind === 'work' ? WORKDAYS : [d.getDay()], month_day: null }
}

export function ruleLabel(r: Rule): string {
  const k = kindOf(r)
  if (k === 'month') return `매월 ${r.month_day}일`
  if (k === 'week') return `매주 ${(r.days ?? []).map((d) => WEEKDAYS[d]).join('·')}`
  return k === 'day' ? '매일' : '평일'
}
