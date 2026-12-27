import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'

export const STAGE_W = 280
export const STAGE_H = 136
/** 한 장면이 도는 시간 */
const LOOP_MS = 3400

/** 한 순간의 모습. 적지 않은 값은 앞 순간의 값을 이어받는다 */
interface Pose {
  x?: number
  y?: number
  /** 투명도, 크기, 회전, 너비 */
  o?: number
  s?: number
  r?: number
  w?: number
  /** 배경색으로 쓸 테마 색 이름 */
  bg?: string
}
/** [순서(0~100), 모습] */
export type Frames = [number, Pose][]

/** 정해 둔 순간들을 이어 움직이는 조각 */
export function Mv({
  k,
  className = '',
  style,
  children,
}: {
  k: Frames
  className?: string
  style?: CSSProperties
  children?: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  /** 장면은 정해져 있으므로 다시 그려져도 처음부터 다시 시작하지 않는다 */
  const frames = useRef(k)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let cur: Pose = {}
    const list = frames.current.map(([at, pose]) => {
      cur = { ...cur, ...pose }
      const f: Keyframe = {
        offset: at / 100,
        opacity: cur.o ?? 1,
        transform: `translate(${cur.x ?? 0}px, ${cur.y ?? 0}px) rotate(${cur.r ?? 0}deg) scale(${cur.s ?? 1})`,
      }
      if (cur.w !== undefined) f.width = `${cur.w}px`
      if (cur.bg) f.backgroundColor = `var(--color-${cur.bg})`
      return f
    })
    if (list[0].offset !== 0) list.unshift({ ...list[0], offset: 0 })
    if (list[list.length - 1].offset !== 1) list.push({ ...list[list.length - 1], offset: 1 })
    const a = el.animate(list, { duration: LOOP_MS, iterations: Infinity, easing: 'linear' })
    a.pause()
    return () => a.cancel()
  }, [])
  return (
    <div ref={ref} className={`absolute left-0 top-0 ${className}`} style={style}>
      {children}
    </div>
  )
}

/** 화면에 보일 때만 움직이는 작은 무대. 누르면 멈추거나 다시 움직인다 */
export function Stage({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const all = () => el.getAnimations({ subtree: true })
    // 움직임을 줄인 기기에서는 끝난 모습으로 멈춰 두고, 누르면 움직인다
    if (still) for (const a of all()) a.currentTime = LOOP_MS * 0.83
    const io = new IntersectionObserver(([e]) => {
      for (const a of all())
        if (!e.isIntersecting) a.pause()
        else if (!still) a.play()
    })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return (
    <button
      ref={ref}
      aria-label={label}
      onClick={() => {
        const all = ref.current?.getAnimations({ subtree: true }) ?? []
        const running = all.some((a) => a.playState === 'running')
        for (const a of all)
          if (running) a.pause()
          else a.play()
      }}
      className="block w-full shrink-0 overflow-hidden rounded-xl bg-paper text-left min-[560px]:w-[280px]"
    >
      <span
        aria-hidden
        className="relative mx-auto block select-none max-[321px]:[zoom:0.84]"
        style={{ width: STAGE_W, height: STAGE_H }}
      >
        {children}
      </span>
    </button>
  )
}
