let last = 0

/** 목록 맨 뒤에 놓이는 순번. 직접 정렬한 항목은 0부터 매겨지므로 항상 그보다 크다 */
export function endSort(): number {
  last = Math.max(last + 1, Date.now())
  return last
}
