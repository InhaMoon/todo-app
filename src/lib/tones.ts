/** 주간 목표 화살표 색: 테마의 강조색을 기준으로 명도·채도·색상을 조금씩 달리한 6단계 */
const STEPS = [
  [0, 1, 0],
  [0.16, 0.8, 22],
  [-0.12, 0.85, -22],
  [0.08, 1.15, 45],
  [-0.03, 0.4, 0],
  [0.12, 0.6, -45],
]

export const TONE_COUNT = STEPS.length

export function arrowTone(i: number): string {
  const k = i % TONE_COUNT
  const [l, c, h] = STEPS[k]
  return `var(--tone-${k}, oklch(from var(--color-warn) calc(l + ${l}) calc(c * ${c}) calc(h + ${h})))`
}
