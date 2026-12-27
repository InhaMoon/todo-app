/** 오른쪽 아래 모서리를 축으로 a 만큼 기운 도미노의 네 모서리. 축의 가로 위치는 x, 위쪽이 음수 */
const corners = (x: number, w: number, h: number, a: number) =>
  [
    [0, 0],
    [0, -h],
    [-w, -h],
    [-w, 0],
  ].map(([px, py]) => [x + px * Math.cos(a) - py * Math.sin(a), px * Math.sin(a) + py * Math.cos(a)])

const cut = (p: number[][], q: number[][], a: number) => {
  const span = (r: number[][]) => {
    const v = r.map(([x, y]) => x * Math.cos(a) + y * Math.sin(a))
    return [Math.min(...v), Math.max(...v)]
  }
  const [p0, p1] = span(p)
  const [q0, q1] = span(q)
  return p1 <= q0 || q1 <= p0
}

/** 다음 도미노가 next 만큼 기울어 있을 때, 앞의 도미노가 거기에 걸려 멈추는 각도(라디안) */
export function leanOn(w: number, h: number, gap: number, next: number): number {
  const wall = corners(gap + w, w, h, next)
  const free = (a: number) => {
    const me = corners(0, w, h, a)
    return [a, a + Math.PI / 2, next, next + Math.PI / 2].some((x) => cut(me, wall, x))
  }
  let a = 0
  const step = 0.02
  while (a + step < Math.PI / 2 && free(a + step)) a += step
  let end = a + step
  for (let i = 0; i < 8; i++) {
    const m = (a + end) / 2
    if (free(m)) a = m
    else end = m
  }
  return a
}

/** n개 중 앞의 done개를 넘어뜨렸을 때 각각의 각도(도). 마지막에 넘어진 것은 아직 서 있는 다음 것에 기댄다 */
export function leans(n: number, done: number, w: number, h: number, gap: number): number[] {
  const out = Array<number>(n).fill(0)
  for (let i = Math.min(done, n) - 1; i >= 0; i--) out[i] = i === n - 1 ? Math.PI / 2 : leanOn(w, h, gap, out[i + 1])
  return out.map((a) => (a * 180) / Math.PI)
}
