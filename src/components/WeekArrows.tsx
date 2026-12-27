import { useEffect, useRef, useState, type RefObject } from 'react'
import { TONE_COUNT, arrowTone } from '../lib/tones'

interface Path {
  key: string
  d: string
  x: number
  y: number
  tone: number
}

const n = (v: number) => v.toFixed(1)

/** 달력의 주(data-week) → 그 주의 목표 카드(data-week-card)를 잇는 화살표. 이월 화살표와 같은 모양 */
export default function WeekArrows({ boxRef }: { boxRef: RefObject<HTMLDivElement | null> }) {
  const [paths, setPaths] = useState<Path[]>([])
  const last = useRef('')

  // 달력과 카드가 같은 영역 안에서 함께 스크롤되므로 크기나 내용이 바뀔 때만 다시 잰다
  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    const measure = () => {
      const b = box.getBoundingClientRect()
      const out: Path[] = []
      box.querySelectorAll<HTMLElement>('[data-week]').forEach((row, i) => {
        const card = box.querySelector<HTMLElement>(`[data-week-card="${row.dataset.week}"]`)
        if (!card) return
        const r = row.getBoundingClientRect()
        const c = card.getBoundingClientRect()
        const x1 = r.right - b.left
        const x2 = c.left - b.left
        const y1 = r.top + r.height / 2 - b.top
        const y2 = c.top + Math.min(20, c.height / 2) - b.top
        const end = x2 - 8
        const h = (end - x1) * 0.8
        out.push({
          key: row.dataset.week ?? '',
          x: x1,
          y: y1,
          tone: i % TONE_COUNT,
          d: `M${n(x1)} ${n(y1)} C${n(x1 + h)} ${n(y1)}, ${n(end - h)} ${n(y2)}, ${n(end)} ${n(y2)} L${n(x2 - 1)} ${n(y2)}`,
        })
      })
      const sig = JSON.stringify(out)
      if (sig === last.current) return
      last.current = sig
      setPaths(out)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(box)
    box.querySelectorAll('[data-week-card]').forEach((c) => ro.observe(c))
    return () => ro.disconnect()
  })

  return (
    <svg
      aria-hidden
      className="pointer-events-none absolute left-0 top-0 z-10 h-full w-px overflow-visible max-[339px]:hidden"
    >
      <defs>
        {Array.from({ length: TONE_COUNT }, (_, i) => (
          <marker
            key={i}
            id={`week-arrow-${i}`}
            markerUnits="userSpaceOnUse"
            markerWidth="10"
            markerHeight="10"
            refX="8"
            refY="5"
            orient="auto"
          >
            <path d="M0 0.5L8.5 5L0 9.5z" style={{ fill: arrowTone(i) }} />
          </marker>
        ))}
      </defs>
      {paths.map((p) => (
        <g key={p.key} data-arrow>
          <circle cx={p.x} cy={p.y} r="3" style={{ fill: arrowTone(p.tone) }} />
          <path
            d={p.d}
            fill="none"
            style={{ stroke: arrowTone(p.tone) }}
            strokeWidth="2"
            strokeLinecap="round"
            markerEnd={`url(#week-arrow-${p.tone})`}
          />
        </g>
      ))}
    </svg>
  )
}
