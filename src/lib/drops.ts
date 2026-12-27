import { createContext, useContext } from 'react'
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
  moves: ReadonlyMap<string, RecentMove>
  undoMove: (id: string) => void
}

export const RecentDropsContext = createContext<RecentDrops>({
  items: new Map(),
  undo: () => {},
  moves: new Map(),
  undoMove: () => {},
})
export const useRecentDrops = () => useContext(RecentDropsContext)

/** 원래 묶음 안의 제자리에 보이도록 옮기기 전 연결로 되돌린 모습 */
export const wasAt = (t: Task, was: Task): Task => ({ ...t, parent_id: was.parent_id, after_id: was.after_id })
