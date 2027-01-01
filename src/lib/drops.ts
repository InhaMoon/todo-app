import { createContext, useContext } from 'react'
import type { Ghost } from './column'
import type { Task } from './types'

/** 포기·삭제·날짜 이동을 그 자리에서 되돌릴 수 있는 시간 */
export const UNDO_MS = 10_000

/** 방금 다른 날짜로 옮긴 할 일 */
export interface RecentMove {
  /** 옮기기 전 모습 */
  was: Task
  /** 옮기기 전 모든 할 일의 앞 계획 */
  links: ReadonlyMap<string, string | null>
  eventId: string | null
}

export interface RecentDrops {
  /** 방금 포기해서 아직 자리에 남아 있는 항목 (포기 직전 상태) */
  items: ReadonlyMap<string, Task>
  undo: (id: string) => void
  /** 고른 것만 한꺼번에 되돌린다 */
  undoAll: (ids: string[]) => void
  moves: ReadonlyMap<string, RecentMove>
  undoMove: (id: string) => void
}

export const RecentDropsContext = createContext<RecentDrops>({
  items: new Map(),
  undo: () => {},
  undoAll: () => {},
  moves: new Map(),
  undoMove: () => {},
})
export const useRecentDrops = () => useContext(RecentDropsContext)

/** 이 날짜(null = 대기)를 방금 떠난 할 일들. 원래 묶음 안의 제자리에 보이도록 연결은 옮기기 전으로 되돌린다 */
export function leftFrom(moves: RecentDrops['moves'], byId: Map<string, Task>, from: string | null): Ghost[] {
  return [...moves].flatMap(([id, { was }]) => {
    const t = byId.get(id)
    if (!t || t.scale !== 'day' || t.status === 'dropped') return []
    if (was.scheduled_date !== from || t.scheduled_date === from) return []
    const task = { ...t, parent_id: was.parent_id, after_id: was.after_id }
    return [{ task, to: t.scheduled_date, sort: was.sort_order }]
  })
}
