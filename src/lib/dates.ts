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

export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number)
  return formatDate(new Date(y, m - 1, d + n))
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
