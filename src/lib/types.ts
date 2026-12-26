export type TaskStatus = 'todo' | 'done' | 'dropped'

export interface Task {
  id: string
  user_id: string
  project_id: string | null
  title: string
  status: TaskStatus
  scheduled_date: string | null
  target_week: string | null
  target_month: string | null
  rollover_count: number
  completed_at: string | null
  created_at: string
  updated_at: string
}
