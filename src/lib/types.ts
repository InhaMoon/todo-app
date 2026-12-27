export type TaskStatus = 'todo' | 'done' | 'dropped'
export type Scale = 'day' | 'week' | 'month' | 'year' | 'life'

export interface Task {
  id: string
  user_id: string
  project_id: string | null
  title: string
  status: TaskStatus
  scale: Scale
  scheduled_date: string | null
  target_week: string | null
  target_month: string | null
  target_year: string | null
  life_stage: string | null
  parent_id: string | null
  after_id: string | null
  sort_order: number
  rollover_count: number
  completed_at: string | null
  created_at: string
  updated_at: string
  /** 삭제한 시각. 잠시 되돌릴 수 있게 두었다가 완전히 지운다 */
  deleted_at: string | null
  /** 반복 규칙이 만든 항목 */
  repeat_id: string | null
  /** 이 날짜의 "오늘의 3"으로 고름. 다른 날로 옮기면 효력이 없다 */
  star_on: string | null
}

/** 반복 규칙: 매주 정한 요일(0 = 일요일) 또는 매월 정한 날짜 */
export interface Repeat {
  id: string
  title: string
  days: number[] | null
  month_day: number | null
}

export type Rule = Pick<Repeat, 'days' | 'month_day'>

export interface TaskEvent {
  id: string
  task_id: string
  type: string
  from_date: string | null
  to_date: string | null
  event_date: string
  /** 출발 칸에서의 순서 (이월 흔적 정렬용) */
  from_sort: number | null
}
