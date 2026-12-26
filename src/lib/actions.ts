import { supabase } from './supabase'
import type { Task } from './types'

function check(r: { error: { message: string; code?: string } | null }) {
  if (r.error) throw new Error(r.error.message)
}

export async function addTask(title: string, date: string | null) {
  check(await supabase.from('tasks').insert({ title, scheduled_date: date }))
}

export async function pullToToday(task: Task, today: string) {
  check(await supabase.from('tasks').update({ scheduled_date: today }).eq('id', task.id))
  await logEvent(task, 'edit', today)
}

export async function toggleDone(task: Task) {
  const done = task.status !== 'done'
  check(
    await supabase
      .from('tasks')
      .update({ status: done ? 'done' : 'todo', completed_at: done ? new Date().toISOString() : null })
      .eq('id', task.id),
  )
}

async function logEvent(task: Task, type: string, today: string, reason?: string) {
  check(
    await supabase
      .from('task_events')
      .insert({ task_id: task.id, type, event_date: today, reason: reason ?? null }),
  )
}

export async function rolloverTask(task: Task, today: string, reason?: string) {
  check(
    await supabase
      .from('tasks')
      .update({ scheduled_date: today, rollover_count: task.rollover_count + 1 })
      .eq('id', task.id),
  )
  await logEvent(task, 'rollover', today, reason)
}

export async function backlogTask(task: Task, today: string, reason?: string) {
  check(await supabase.from('tasks').update({ scheduled_date: null }).eq('id', task.id))
  await logEvent(task, 'backlog', today, reason)
}

export async function dropTask(task: Task, today: string, reason?: string) {
  check(await supabase.from('tasks').update({ status: 'dropped' }).eq('id', task.id))
  await logEvent(task, 'drop', today, reason)
}

export async function checkIn(date: string, kind: 'cleanup' | 'confirm_empty') {
  const r = await supabase.from('checkins').insert({ date, kind })
  if (r.error && r.error.code !== '23505') throw new Error(r.error.message)
}

export async function saveDayStart(userId: string, hour: number) {
  check(await supabase.from('user_settings').update({ day_start_hour: hour }).eq('user_id', userId))
}

export async function restoreTask(task: Task, today: string) {
  check(await supabase.from('tasks').update({ status: 'todo', scheduled_date: today }).eq('id', task.id))
  await logEvent(task, 'reopen', today)
}
