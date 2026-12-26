import { TONE_COUNT, arrowTone } from '../lib/tones'
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'

export interface RolloverLink {
  key: string
  id: string
  from: string
  to: string
  tone: number
}

interface Path {
  key: string
  d: string
  x1: number
  y1: number
  tone: number
  cutStart: boolean
  cutEnd: boolean
}

/** 이월 전(출발 칸의 이월됨 행) → 이월 후(도착 칸의 항목)를 곡선 화살표로 이어 준다 */
export default function RolloverArrows({
  boxRef,
  links,
}: {
  boxRef: RefObject<HTMLDivElement | null>
  links: RolloverLink[]
}) {
  const [paths, setPaths] = useState<Path[]>([])
  const last = useRef('')
  const raf = useRef(0)

  const compute = useCallback(() => {
    cancelAnimationFrame(raf.current)
    raf.current = requestAnimationFrame(() => {
      const box = boxRef.current
      if (!box) return
      const b = box.getBoundingClientRect()
      const out: Path[] = []
      for (const l of links) {
        const a = box.querySelector<HTMLElement>(`[data-node="${l.id}@${l.from}"]`)
        const c = box.querySelector<HTMLElement>(`[data-node="${l.id}@${l.to}"]`)
        if (!a || !c) continue
        const ra = a.getBoundingClientRect()
        const rc = c.getBoundingClientRect()
        // 스크롤로 가려진 끝은 칸 가장자리까지만 그린다
        const clamp = (el: HTMLElement, y: number) => {
          const body = el.closest('[data-col-body]')?.getBoundingClientRect()
          return body ? Math.min(body.bottom - 6, Math.max(body.top + 6, y)) : y
        }
        const y0 = ra.top + ra.height / 2
        const y9 = rc.top + rc.height / 2
        const ya = clamp(a, y0)
        const yc = clamp(c, y9)
        const cutStart = Math.abs(ya - y0) > 8
        const cutEnd = Math.abs(yc - y9) > 8
        if (cutStart && cutEnd) continue
        const fwd = rc.left >= ra.right
        if (!fwd && rc.right > ra.left) continue
        const x1 = (fwd ? ra.right : ra.left) - b.left
        const x2 = (fwd ? rc.left : rc.right) - b.left
        const y1 = ya - b.top
        const y2 = yc - b.top
        const dx = Math.max(20, Math.abs(x2 - x1) / 2) * (fwd ? 1 : -1)
        out.push({
          key: l.key,
          x1,
          y1,
          tone: l.tone,
          cutStart,
          cutEnd,
          d: `M${x1.toFixed(1)} ${y1.toFixed(1)} C${(x1 + dx).toFixed(1)} ${y1.toFixed(1)}, ${(x2 - dx * 0.6).toFixed(1)} ${(y2 - (y2 - y1) * 0.45).toFixed(1)}, ${(x2 - (fwd ? 1 : -1)).toFixed(1)} ${y2.toFixed(1)}`,
        })
      }
      const sig = JSON.stringify(out)
      if (sig !== last.current) {
        last.current = sig
        setPaths(out)
      }
    })
  }, [boxRef, links])

  // 렌더링마다(항목 추가/이동 등 DOM 변화) 위치를 다시 계산
  useEffect(() => {
    compute()
  })

  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    box.addEventListener('scroll', compute, true)
    window.addEventListener('resize', compute)
    const ro = new ResizeObserver(compute)
    ro.observe(box)
    return () => {
      box.removeEventListener('scroll', compute, true)
      window.removeEventListener('resize', compute)
      ro.disconnect()
      cancelAnimationFrame(raf.current)
    }
  }, [boxRef, compute])

  return (
    <svg className="pointer-events-none absolute inset-0 z-10 h-full w-full">
      <defs>
        {Array.from({ length: TONE_COUNT }, (_, i) => (
          <marker
            key={i}
            id={`ro-arrow-${i}`}
            markerUnits="userSpaceOnUse"
            markerWidth="12"
            markerHeight="12"
            refX="10"
            refY="6"
            orient="auto"
          >
            <path d="M0 1L10 6L0 11z" style={{ fill: arrowTone(i) }} />
          </marker>
        ))}
      </defs>
      {paths.map((p) => (
        <g key={p.key}>
          {!p.cutStart && <circle cx={p.x1} cy={p.y1} r="3.5" style={{ fill: arrowTone(p.tone) }} />}
          <path
            d={p.d}
            fill="none"
            style={{ stroke: arrowTone(p.tone) }}
            strokeWidth="2"
            strokeLinecap="round"
            strokeDasharray={p.cutStart || p.cutEnd ? '5 5' : undefined}
            markerEnd={`url(#ro-arrow-${p.tone})`}
          />
        </g>
      ))}
    </svg>
  )
}
