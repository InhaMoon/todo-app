import { useRef, useState } from 'react'
import type { Column } from '../lib/column'
import { getDrag, setDrag } from '../lib/dnd'
import { applyDrop, locateDrop, type DropPlan } from '../lib/place'
import type { Tree } from '../lib/tree'
import type { Actions } from './useAppData'

/** 할 일 목록 하나(날짜 칸 또는 "나중에")에 끌어 놓기 */
export function useRowDrop(col: Column, date: string | null, tree: Tree, actions: Actions) {
  const body = useRef<HTMLDivElement>(null)
  const [drop, setDrop] = useState<DropPlan | null>(null)

  const find = (e: React.DragEvent) => {
    const drag = getDrag()
    if (!drag || drag.plan || !body.current) return null
    return locateDrop({ drag, col, date, tree, box: body.current, x: e.clientX, y: e.clientY })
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
    onDrop: (e: React.DragEvent) => {
      e.preventDefault()
      const p = find(e)
      setDrop(null)
      setDrag(null)
      if (p && p !== 'self') applyDrop(p, tree, actions)
    },
  }
  return { body, drop, handlers }
}
