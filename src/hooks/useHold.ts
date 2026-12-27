import { useEffect, useRef, type DragEvent, type MouseEvent, type PointerEvent } from 'react'

const HOLD_MS = 450
/** 터치에서 이때까지 끌기가 시작되지 않으면 끌기를 지원하지 않는 브라우저다 */
const TOUCH_MS = 750
const SLOP = 10

/**
 * 끌 수 있는 행을 꾹 눌렀을 때. 터치에서는 꾹 누르면 브라우저가 끌기를 시작하므로,
 * 끌기가 시작된 뒤 움직이지 않고 손을 뗀 것을 꾹 누르기로 본다
 */
export function useHold(onHold: (id: string) => void) {
  const timer = useRef(0)
  const at = useRef({ x: 0, y: 0 })
  const moved = useRef(false)
  /** 꾹 누른 뒤 손을 뗄 때 생기는 클릭은 버린다 */
  const held = useRef(false)

  useEffect(() => () => clearTimeout(timer.current), [])

  const stop = () => clearTimeout(timer.current)
  const fire = (id: string) => {
    stop()
    if (held.current) return
    held.current = true
    navigator.vibrate?.(10)
    onHold(id)
  }

  return (id: string) => ({
    onPointerDown: (e: PointerEvent) => {
      held.current = false
      moved.current = false
      at.current = { x: e.clientX, y: e.clientY }
      stop()
      if (e.button === 0)
        timer.current = window.setTimeout(() => fire(id), e.pointerType === 'mouse' ? HOLD_MS : TOUCH_MS)
    },
    onPointerMove: (e: PointerEvent) => {
      if (Math.hypot(e.clientX - at.current.x, e.clientY - at.current.y) > SLOP) stop()
    },
    onPointerUp: stop,
    onPointerCancel: stop,
    onContextMenu: (e: MouseEvent) => {
      e.preventDefault()
      fire(id)
    },
    onClickCapture: (e: MouseEvent) => {
      if (!held.current) return
      held.current = false
      e.preventDefault()
      e.stopPropagation()
    },
    onDrag: (e: DragEvent) => {
      // 놓는 순간에는 좌표가 0으로 오는 브라우저가 있다
      if ((e.clientX || e.clientY) && Math.hypot(e.clientX - at.current.x, e.clientY - at.current.y) > SLOP)
        moved.current = true
    },
    holdStart: stop,
    /** 끌기가 끝났을 때. 제자리였으면 꾹 누르기로 친다 */
    holdEnd: () => {
      if (!moved.current) fire(id)
    },
  })
}
