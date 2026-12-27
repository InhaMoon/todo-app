import { useCallback, useEffect, useRef, type RefObject } from 'react'

const BASE_MS = 280
const MAX_MS = 560
/** 도착한 뒤 이 시간 동안 자리를 지켜, 남아 있던 손가락 관성에 밀리지 않게 한다 */
const HOLD_MS = 160

/**
 * 가로 스크롤 영역을 목표 위치까지 직접 옮긴다.
 * 브라우저의 부드러운 스크롤은 관성이나 칸 맞춤이 진행 중이면 중간 날짜에서 끊기고, 끌기 중에는 아예 동작하지 않는다.
 */
export function useGlide(ref: RefObject<HTMLElement | null>) {
  const stop = useRef<() => void>(() => {})

  // 이동 중에 사용자가 직접 넘기면 바로 멈추고 손을 따라간다
  useEffect(() => {
    const box = ref.current
    if (!box) return
    const halt = () => stop.current()
    box.addEventListener('touchstart', halt, { passive: true })
    box.addEventListener('wheel', halt, { passive: true })
    return () => {
      halt()
      box.removeEventListener('touchstart', halt)
      box.removeEventListener('wheel', halt)
    }
  }, [ref])

  return useCallback(
    (target: () => number | null, smooth: boolean) => {
      const box = ref.current
      const to = target()
      if (!box || to === null) return
      stop.current()
      if (!smooth) {
        box.scrollLeft = to
        return
      }
      const from = box.scrollLeft
      const pages = Math.abs(to - from) / Math.max(1, box.clientWidth)
      const ms = Math.min(MAX_MS, BASE_MS + 60 * Math.max(0, pages - 1))
      const start = performance.now()
      let raf = 0
      box.style.scrollSnapType = 'none'
      stop.current = () => {
        cancelAnimationFrame(raf)
        box.style.scrollSnapType = ''
        stop.current = () => {}
      }
      const step = (now: number) => {
        const past = Math.max(0, now - start)
        const k = Math.min(1, past / ms)
        box.scrollLeft = from + ((target() ?? to) - from) * (1 - (1 - k) ** 3)
        if (past < ms + HOLD_MS) raf = requestAnimationFrame(step)
        else stop.current()
      }
      raf = requestAnimationFrame(step)
    },
    [ref],
  )
}
