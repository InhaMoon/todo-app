import { useEffect, useRef, useState, type DragEvent } from 'react'
import { getDrag } from '../lib/dnd'

/** 탭 위에 이만큼 머물면 그 탭이 열린다 */
const DWELL_MS = 400

/** 할 일을 끈 채 탭 위에 머물면 그 탭을 연다. 이어서 원하는 자리에 놓을 수 있다 */
export function useTabDrag<T extends string>(tab: T, open: (k: T) => void) {
  /** 끌기 시작한 탭. 다른 탭으로 넘어간 뒤 놓을 때까지만 있다 */
  const [from, setFrom] = useState<T | null>(null)
  const [over, setOver] = useState<T | null>(null)
  const timer = useRef(0)

  useEffect(() => {
    const end = () => {
      clearTimeout(timer.current)
      // 놓은 자리의 처리가 끝난 다음에 원래 화면을 치운다
      setTimeout(() => {
        setFrom(null)
        setOver(null)
      }, 0)
    }
    window.addEventListener('drop', end, true)
    window.addEventListener('dragend', end, true)
    return () => {
      clearTimeout(timer.current)
      window.removeEventListener('drop', end, true)
      window.removeEventListener('dragend', end, true)
    }
  }, [])

  const target = (k: T) => ({
    onDragOver: (e: DragEvent) => {
      const g = getDrag()
      if (!g || g.ghost || g.plan) return
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
      if (over === k) return
      setOver(k)
      clearTimeout(timer.current)
      if (k === tab) return
      timer.current = window.setTimeout(() => {
        navigator.vibrate?.(10)
        setFrom((f) => f ?? tab)
        open(k)
      }, DWELL_MS)
    },
    onDragLeave: (e: DragEvent) => {
      if (e.currentTarget.contains(e.relatedTarget as Node | null)) return
      clearTimeout(timer.current)
      setOver(null)
    },
  })
  return { from, over, target }
}
