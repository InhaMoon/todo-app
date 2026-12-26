let last = 0

/** 목록 맨 뒤에 놓이는 순번. 직접 정렬한 항목은 0부터 매겨지므로 항상 그보다 크다 */
export function endSort(): number {
  last = Math.max(last + 1, Date.now())
  return last
}

/**
 * order 순서가 되도록 바꿔야 할 순번만 계산한다.
 * 이미 정렬된 목록에 하나를 끼워 넣는 경우에는 그 항목 하나만 바뀐다.
 */
export function placeSorts(order: { id: string; sort: number }[], id: string): Map<string, number> {
  const at = order.findIndex((x) => x.id === id)
  const rest = order.filter((x) => x.id !== id).map((x) => x.sort)
  const sorted = rest.every((v, i) => v < Number.MAX_SAFE_INTEGER && (i === 0 || v > rest[i - 1]))
  if (at >= 0 && sorted) {
    const lo = rest[at - 1]
    const hi = rest[at]
    const v = lo === undefined ? (hi === undefined ? 0 : hi - 1) : hi === undefined ? lo + 1 : (lo + hi) / 2
    if ((lo === undefined || v > lo) && (hi === undefined || v < hi)) return new Map([[id, v]])
  }
  return new Map(order.flatMap((x, i) => (x.id === id || x.sort !== i ? [[x.id, i] as const] : [])))
}
