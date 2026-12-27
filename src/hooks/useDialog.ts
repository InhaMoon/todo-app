import { useEffect, useRef } from 'react'

const FOCUSABLE = 'button, input, textarea, select, a[href], summary, [tabindex]:not([tabindex="-1"])'

/** 열린 창으로 포커스를 옮기고, Tab 이 창 밖으로 나가지 않게 한다. 닫히면 원래 자리로 돌려준다 */
export function useDialog<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  useEffect(() => {
    const box = ref.current
    if (!box) return
    const before = document.activeElement
    if (!box.contains(before)) box.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return
      const list = [...box.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        (el) => !el.matches(':disabled') && el.offsetParent,
      )
      const at = document.activeElement
      const edge = e.shiftKey ? list[0] : list[list.length - 1]
      if (at !== edge && !(at === box && e.shiftKey)) return
      e.preventDefault()
      ;(e.shiftKey ? list[list.length - 1] : list[0])?.focus()
    }
    box.addEventListener('keydown', onKey)
    return () => {
      box.removeEventListener('keydown', onKey)
      if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true })
    }
  }, [])
  return ref
}
