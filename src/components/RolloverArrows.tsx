import { TONE_COUNT, arrowTone } from '../lib/tones'
import { flushSync } from 'react-dom'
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
  from: string
  to: string
  d: string
  x1: number
  y1: number
  tone: number
  cutStart: boolean
  cutEnd: boolean
}

/** 스크롤이 멈췄다고 보는 시간 */
const SETTLE_MS = 120

const n = (v: number) => v.toFixed(1)

/** 이월 전(출발 칸의 이월됨 행) → 이월 후(도착 칸의 항목)를 곡선 화살표로 이어 준다 */
export default function RolloverArrows({
  boxRef,
  links,
}: {
  boxRef: RefObject<HTMLDivElement | null>
  links: RolloverLink[]
}) {
  const [paths, setPaths] = useState<Path[]>([])
  /** 상하로 스크롤 중인 칸 */
  const [moving, setMoving] = useState<string | null>(null)
  const last = useRef('')
  const raf = useRef(0)

  const compute = useCallback(() => {
    cancelAnimationFrame(raf.current)
    raf.current = requestAnimationFrame(() => {
      const box = boxRef.current
      if (!box) return
      const b = box.getBoundingClientRect()
      // 날짜 칸과 같은 스크롤 영역 안의 좌표라서 좌우로 넘길 때는 브라우저가 칸과 함께 옮긴다
      const left = b.left - box.scrollLeft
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
        const x1 = (fwd ? ra.right : ra.left) - left
        const x2 = (fwd ? rc.left : rc.right) - left
        const y1 = ya - b.top
        const y2 = yc - b.top
        // 양 끝이 수평인 S자 곡선 + 화살촉이 놓일 짧은 수평 구간
        const dir = fwd ? 1 : -1
        const end = x2 - 10 * dir
        const h = (end - x1) * 0.75
        out.push({
          key: l.key,
          from: l.from,
          to: l.to,
          x1,
          y1,
          tone: l.tone,
          cutStart,
          cutEnd,
          d: `M${n(x1)} ${n(y1)} C${n(x1 + h)} ${n(y1)}, ${n(end - h)} ${n(y2)}, ${n(end)} ${n(y2)} L${n(x2 - dir)} ${n(y2)}`,
        })
      }
      const sig = JSON.stringify(out)
      if (sig !== last.current) {
        last.current = sig
        // 화면에 그려지기 전에 바로 반영해야 스크롤할 때 뒤따라오지 않는다
        flushSync(() => setPaths(out))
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
    // 칸의 상하 스크롤은 브라우저가 먼저 화면을 옮기므로 화살표가 뒤처진다. 움직이는 동안 숨겼다가 멈추면 맞춰 보여 준다
    let timer = 0
    const onScroll = (e: Event) => {
      if (e.target === box) return
      const date = (e.target as HTMLElement).closest<HTMLElement>('[data-date]')?.dataset.date ?? null
      flushSync(() => setMoving(date))
      clearTimeout(timer)
      timer = window.setTimeout(() => {
        compute()
        setMoving(null)
      }, SETTLE_MS)
    }
    box.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', compute)
    const ro = new ResizeObserver(compute)
    ro.observe(box)
    return () => {
      box.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', compute)
      ro.disconnect()
      cancelAnimationFrame(raf.current)
      clearTimeout(timer)
    }
  }, [boxRef, compute])

  return (
    <svg className="pointer-events-none absolute left-0 top-0 z-10 h-full w-px overflow-visible">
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
        <g
          key={p.key}
          data-arrow
          className={p.from === moving || p.to === moving ? 'opacity-0' : 'transition-opacity duration-150'}
        >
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
