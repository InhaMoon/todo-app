function pad(n: number) {
  return String(n).padStart(2, '0')
}

export function formatDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** 하루 시작 시각(dayStartHour) 기준의 "오늘" 날짜 (YYYY-MM-DD, 로컬) */
export function logicalToday(dayStartHour: number, now: Date = new Date()): string {
  return formatDate(new Date(now.getTime() - dayStartHour * 3600_000))
}

export function parseDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDays(date: string, n: number): string {
  const d = parseDate(date)
  d.setDate(d.getDate() + n)
  return formatDate(d)
}

export function daysBetween(a: string, b: string): number {
  return Math.round((parseDate(b).getTime() - parseDate(a).getTime()) / 86_400_000)
}

export function dateRange(from: string, to: string): string[] {
  const out: string[] = []
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d)
  return out
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

export function weekdayKo(date: string): string {
  return WEEKDAYS[parseDate(date).getDay()]
}

export function monthDay(date: string): string {
  const d = parseDate(date)
  return `${d.getMonth() + 1}/${d.getDate()}`
}

/** 이만큼 이어서 출석할 때마다 보호권을 하나 받는다 */
export const SHIELD_EVERY = 7
export const SHIELD_MAX = 2

/**
 * 출석 날짜로 연속 일수와 보호권을 계산한다. 오늘 미출석이면 어제까지의 값이다.
 * 보호권은 처음에 SHIELD_MAX개를 갖고 시작한다. 출석하지 못한 날에 보호권이 있으면 하나를 써서 연속을 지킨다 (그날은 일수에 넣지 않는다).
 */
export function computeStreak(dates: string[], today: string) {
  const set = new Set(dates)
  const covered = new Set<string>()
  let streak = 0
  let longest = 0
  let shields = SHIELD_MAX
  const first = dates.reduce((a, d) => (d < a ? d : a), today)
  for (let d = first; d <= today; d = addDays(d, 1)) {
    if (set.has(d)) {
      streak++
      longest = Math.max(longest, streak)
      if (streak % SHIELD_EVERY === 0) shields = Math.min(SHIELD_MAX, shields + 1)
    } else if (d === today) break
    else if (shields > 0) {
      shields--
      covered.add(d)
    } else streak = 0
  }
  return { streak, longest, shields, covered, checkedToday: set.has(today) }
}

/** 한 주는 일요일에 시작한다 */
export function weekStart(date: string): string {
  const d = parseDate(date)
  d.setDate(d.getDate() - d.getDay())
  return formatDate(d)
}

export function monthStart(date: string): string {
  const d = parseDate(date)
  return formatDate(new Date(d.getFullYear(), d.getMonth(), 1))
}

export function yearStart(date: string): string {
  return `${parseDate(date).getFullYear()}-01-01`
}

/** 하루 단위 상대 표기 (짧게): 오늘/내일/어제, 그 외 D+n / D-n */
export function relativeShort(date: string, today: string): string {
  const n = daysBetween(today, date)
  if (n === 0) return '오늘'
  if (n === 1) return '내일'
  if (n === -1) return '어제'
  return n > 0 ? `D+${n}` : `D${n}`
}

function weekWord(w: number): string {
  if (w === 0) return '이번 주'
  if (w === 1) return '다음 주'
  if (w === 2) return '다다음 주'
  if (w === -1) return '지난주'
  if (w === -2) return '지지난주'
  return w > 0 ? `${w}주 후` : `${-w}주 전`
}

export function weekRelative(key: string, today: string): string {
  return weekWord(daysBetween(weekStart(today), key) / 7)
}

/** "토요일" / "저번주 월요일" / "다음주 월요일" / "2주 후 금요일". 이번 주는 요일만 쓴다 */
export function weekdayRel(date: string, today: string): string {
  const n = Math.round(daysBetween(weekStart(today), weekStart(date)) / 7)
  const w = `${weekdayKo(date)}요일`
  if (n === 0) return w
  if (Math.abs(n) === 1) return `${n > 0 ? '다음주' : '저번주'} ${w}`
  return n > 0 ? `${n}주 후 ${w}` : `${-n}주 전 ${w}`
}
