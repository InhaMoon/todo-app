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

export function relativeLabel(date: string, today: string): string {
  const n = daysBetween(today, date)
  if (n === 0) return '오늘'
  if (n === 1) return '내일'
  if (n === -1) return '어제'
  if (n === 2) return '모레'
  if (n === -2) return '그제'
  return `${weekdayKo(date)}요일`
}

/** 출석 날짜 목록으로 연속 일수 계산. 오늘 미출석이면 어제까지의 연속 일수를 반환 */
export function computeStreak(dates: string[], today: string) {
  const set = new Set(dates)
  const checkedToday = set.has(today)
  let cursor = checkedToday ? today : addDays(today, -1)
  let streak = 0
  while (set.has(cursor)) {
    streak++
    cursor = addDays(cursor, -1)
  }
  return { streak, checkedToday }
}

export function weekStart(date: string): string {
  const d = parseDate(date)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return formatDate(d)
}

export function monthStart(date: string): string {
  const d = parseDate(date)
  return formatDate(new Date(d.getFullYear(), d.getMonth(), 1))
}

export function yearStart(date: string): string {
  return `${parseDate(date).getFullYear()}-01-01`
}

/** 하루 단위 상대 표기 (짧게): 오늘/내일/어제/모레/그제, 그 외 D+n / D-n */
export function relativeShort(date: string, today: string): string {
  const n = daysBetween(today, date)
  if (n === 0) return '오늘'
  if (n === 1) return '내일'
  if (n === -1) return '어제'
  if (n === 2) return '모레'
  if (n === -2) return '그제'
  return n > 0 ? `D+${n}` : `D${n}`
}

/** 가까우면 상대 표기, 멀면 월/일 */
export function dateTag(date: string, today: string): string {
  return Math.abs(daysBetween(today, date)) <= 2 ? relativeShort(date, today) : monthDay(date)
}

function weekWord(w: number): string {
  if (w === 0) return '이번 주'
  if (w === 1) return '다음 주'
  if (w === 2) return '다다음 주'
  if (w === -1) return '지난주'
  if (w === -2) return '지지난주'
  return w > 0 ? `${w}주 후` : `${-w}주 전`
}

/** "다음 주 · 3일 후" 형태의 상세 표기 */
export function relativeDetail(date: string, today: string): string {
  const n = daysBetween(today, date)
  const w = daysBetween(weekStart(today), weekStart(date)) / 7
  const days = n === 0 ? '오늘' : n > 0 ? `${n}일 후` : `${-n}일 전`
  return `${weekWord(w)} · ${days}`
}

export function weekRelative(key: string, today: string): string {
  return weekWord(daysBetween(weekStart(today), key) / 7)
}

/** "토요일" / "2주 후 금요일" / "1주 전 월요일" — 요일에 주 단위 상대 표현을 합친 라벨 */
export function weekdayRel(date: string, today: string): string {
  const n = Math.round(daysBetween(weekStart(today), weekStart(date)) / 7)
  const w = `${weekdayKo(date)}요일`
  return n === 0 ? w : n > 0 ? `${n}주 후 ${w}` : `${-n}주 전 ${w}`
}
