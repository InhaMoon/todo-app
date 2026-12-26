import { createContext, useContext } from 'react'
import type { Task } from './types'

/** 포기 후 그 자리에서 되돌릴 수 있는 시간 */
export const UNDO_MS = 10_000

export interface RecentDrops {
  /** 방금 포기해서 아직 자리에 남아 있는 항목 (포기 직전 상태) */
  items: ReadonlyMap<string, Task>
  undo: (id: string) => void
}

export const RecentDropsContext = createContext<RecentDrops>({ items: new Map(), undo: () => {} })
export const useRecentDrops = () => useContext(RecentDropsContext)
