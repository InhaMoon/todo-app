import { useRef, useState } from 'react'
import type { Column } from '../lib/column'
import { getDrag, setDrag } from '../lib/dnd'
import { applyDrop, locateDrop, type DropPlan } from '../lib/place'
import type { Tree } from '../lib/tree'
import type { Actions } from './useAppData'

/** 할 일 목록 하나(날짜 칸 또는 "대기")에 끌어 놓기 */
export function useRowDrop(
  col: Column,
  date: string | null,
  tree: Tree,
  actions: Actions,
  /** 여기에 놓아도 되는 자리인지. 없으면 어디든 */
  allow?: (p: DropPlan) => boolean,
) {
  const body = useRef<HTMLDivElement>(null)
  const [drop, setDrop] = useState<DropPlan | null>(null)

  const find = (e: React.DragEvent) => {
    const drag = getDrag()
    if (!drag || drag.plan || !body.current) return null
    const p = locateDrop({ drag, col, date, tree, box: body.current, x: e.clientX, y: e.clientY })
    return p && p !== 'self' && allow && !allow(p) ? null : p
  }

  const handlers = {
    onDragOver: (e: React.DragEvent) => {
      const p = find(e)
      if (!p) return setDrop(null)
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
      if (p === 'self') return setDrop(null)
      if (!drop || drop.y !== p.y || drop.left !== p.left || drop.mode !== p.mode || drop.release !== p.release)
        setDrop(p)
    },
    onDragLeave: (e: React.DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDrop(null)
    },
    /** 실제로 옮긴 자리를 돌려준다 */
    onDrop: (e: React.DragEvent): DropPlan | null => {
      e.preventDefault()
      const p = find(e)
      setDrop(null)
      setDrag(null)
      if (!p || p === 'self') return null
      applyDrop(p, tree, actions)
      return p
    },
  }
  return { body, drop, handlers }
}
