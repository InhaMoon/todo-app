import { supabase } from './supabase'
import type { Task } from './types'

type DbError = { message: string; code?: string } | null

function check(r: { error: DbError }) {
  if (r.error) throw new Error(r.error.message)
}

export type TaskPatch = Partial<
  Pick<
    Task,
    | 'title'
    | 'status'
    | 'scheduled_date'
    | 'target_week'
    | 'target_month'
    | 'target_year'
    | 'life_stage'
    | 'parent_id'
    | 'after_id'
    | 'sort_order'
    | 'rollover_count'
    | 'completed_at'
  >
>

export async function apiInsertTask(row: Record<string, unknown>) {
  check(await supabase.from('tasks').insert(row))
}

export async function apiUpdateTask(id: string, patch: TaskPatch) {
  check(await supabase.from('tasks').update(patch).eq('id', id))
}

export async function apiLogEvent(
  taskId: string,
  type: string,
  date: string,
  reason?: string,
  from?: string | null,
  to?: string | null,
  fromSort?: number | null,
) {
  check(
    await supabase.from('task_events').insert({
      task_id: taskId,
      type,
      event_date: date,
      reason: reason ?? null,
      from_date: from ?? null,
      to_date: to ?? null,
      from_sort: fromSort ?? null,
    }),
  )
}

export async function apiSetGhostSort(taskId: string, from: string, sort: number) {
  check(await supabase.from('task_events').update({ from_sort: sort }).eq('task_id', taskId).eq('from_date', from))
}

export async function apiCheckIn(date: string, kind: 'cleanup' | 'confirm_empty') {
  const r = await supabase.from('checkins').insert({ date, kind })
  if (r.error && r.error.code !== '23505') throw new Error(r.error.message)
}

export async function apiSaveDayStart(userId: string, hour: number) {
  check(await supabase.from('user_settings').update({ day_start_hour: hour }).eq('user_id', userId))
}
