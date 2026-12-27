import { useEffect, type RefObject } from 'react'
import { getDrag } from '../lib/dnd'

/** 화면 끝에 머문 뒤 옆 날짜로 넘어가기까지의 시간, 계속 머물 때의 반복 간격 */
const DWELL_MS = 400
const REPEAT_MS = 900
const EDGE_Y = 48

/** 할 일을 끈 채 화면 양 끝에 머물면 옆 날짜로 넘기고, 위아래 끝에서는 목록을 스크롤한다 */
export function useDragPaging(boxRef: RefObject<HTMLElement | null>, page: (dir: 1 | -1) => void) {
  useEffect(() => {
    let dirX = 0
    let dirY = 0
    let timer = 0
    let raf = 0
    let body: Element | null = null

    const turn = () => {
      if (!dirX) return
      page(dirX as 1 | -1)
      timer = window.setTimeout(turn, REPEAT_MS)
    }
    const roll = () => {
      raf = 0
      if (!dirY || !body) return
      body.scrollTop += dirY * 7
      raf = requestAnimationFrame(roll)
    }
    const set = (x: number, y: number) => {
      if (x !== dirX) {
        dirX = x
        clearTimeout(timer)
        if (x) timer = window.setTimeout(turn, DWELL_MS)
      }
      dirY = y
      if (y && !raf) raf = requestAnimationFrame(roll)
    }
    const stop = () => set(0, 0)

    const onOver = (e: DragEvent) => {
      const box = boxRef.current
      const drag = getDrag()
      if (!box || !drag || drag.plan) return
      if (box.closest('[data-parked]')) return stop()
      const r = box.getBoundingClientRect()
      if (e.clientY < r.top || e.clientY > r.bottom) return stop()
      const edgeX = Math.min(56, r.width * 0.12)
      const x = e.clientX < r.left + edgeX ? -1 : e.clientX > r.right - edgeX ? 1 : 0
      body = (e.target as Element).closest('[data-date]')?.querySelector('[data-col-body]') ?? null
      const c = body?.getBoundingClientRect()
      const y = !c ? 0 : e.clientY < c.top + EDGE_Y ? -1 : e.clientY > c.bottom - EDGE_Y ? 1 : 0
      set(x, x ? 0 : y)
    }
    // 마우스가 창 밖으로 나가면 멈춘다. 손가락은 화면 끝에 닿아도 계속 넘긴다
    const onLeave = (e: DragEvent) => {
      if (!e.relatedTarget && !window.matchMedia('(pointer: coarse)').matches) stop()
    }

    window.addEventListener('dragover', onOver)
    window.addEventListener('dragleave', onLeave)
    window.addEventListener('drop', stop, true)
    window.addEventListener('dragend', stop, true)
    return () => {
      stop()
      cancelAnimationFrame(raf)
      window.removeEventListener('dragover', onOver)
      window.removeEventListener('dragleave', onLeave)
      window.removeEventListener('drop', stop, true)
      window.removeEventListener('dragend', stop, true)
    }
  }, [boxRef, page])
}
