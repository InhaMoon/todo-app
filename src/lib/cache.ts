import type { Repeat, Task } from './types'

export interface Snapshot {
  tasks: Task[]
  checkins: string[]
  dayStartHour: number
  repeats?: Repeat[]
  sync?: Sync | null
}

/** 여기까지 받았다는 표시. 다음에는 그 뒤에 바뀐 것만 받는다 */
export interface Sync {
  userId: string
  /** 받은 것 중 가장 늦은 서버 시각 */
  since: string
  /** 마지막으로 전체를 받은 시각 */
  fullAt: number
}

const PREFIX = 'cache:'

/** 마지막으로 본 데이터. 앱을 열 때 서버 응답을 기다리지 않고 먼저 보여 준다 */
export function readCache(userId: string): Snapshot | null {
  try {
    const s = JSON.parse(localStorage.getItem(PREFIX + userId) ?? 'null') as Snapshot | null
    return s && Array.isArray(s.tasks) && Array.isArray(s.checkins) ? s : null
  } catch {
    return null
  }
}

export function writeCache(userId: string, s: Snapshot) {
  try {
    localStorage.setItem(PREFIX + userId, JSON.stringify(s))
  } catch {
    /* 저장 공간이 없으면 다음에 서버에서 받는다 */
  }
}

/** 로그아웃하면 기기에 남기지 않는다 */
export function clearCache() {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX)) localStorage.removeItem(k)
  } catch {
    /* ignore */
  }
}
