import { supabase } from './supabase'
import type { Rule, Task } from './types'

type DbError = { message: string; code?: string } | null

/** 서버에 닿지 못함 (응답 상태가 0). 연결되면 다시 시도해도 되는 오류 */
export class OfflineError extends Error {}

export function check(r: { error: DbError; status?: number }) {
  if (!r.error) return
  throw r.status === 0 ? new OfflineError(r.error.message) : new Error(r.error.message)
}

const PAGE = 1000

/** 서버는 한 번에 1,000줄까지만 돌려주므로 끝까지 나눠 받는다 */
export async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: DbError; status?: number }>,
): Promise<T[]> {
  const out: T[] = []
  for (;;) {
    const r = await page(out.length, out.length + PAGE - 1)
    check(r)
    out.push(...((r.data ?? []) as T[]))
    if ((r.data?.length ?? 0) < PAGE) return out
  }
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
    | 'deleted_at'
    | 'repeat_id'
    | 'star_on'
    | 'scale'
  >
>

/** 응답을 못 받아 다시 보낸 추가는 이미 저장돼 있을 수 있다 */
const DUPLICATE = '23505'

export async function apiInsertTask(row: Record<string, unknown>) {
  const r = await supabase.from('tasks').insert(row)
  if (r.error?.code !== DUPLICATE) check(r)
}

export async function apiUpdateTask(id: string, patch: TaskPatch) {
  check(await supabase.from('tasks').update(patch).eq('id', id))
}

export async function apiDeleteTask(id: string) {
  check(await supabase.from('tasks').delete().eq('id', id))
}

export async function apiLogEvent(
  taskId: string,
  type: string,
  date: string,
  reason?: string,
  from?: string | null,
  to?: string | null,
  fromSort?: number | null,
  id: string = crypto.randomUUID(),
) {
  const r = await supabase.from('task_events').insert({
    id,
    task_id: taskId,
    type,
    event_date: date,
    reason: reason ?? null,
    from_date: from ?? null,
    to_date: to ?? null,
    from_sort: fromSort ?? null,
  })
  if (r.error?.code !== DUPLICATE) check(r)
}

export async function apiCheckIn(date: string) {
  const r = await supabase.from('checkins').insert({ date, kind: 'done' })
  if (r.error?.code !== DUPLICATE) check(r)
}

export async function apiSaveRepeat(id: string, title: string, rule: Rule, taskId: string | null) {
  check(
    await supabase.rpc('save_repeat', {
      p_id: id,
      p_title: title,
      p_days: rule.days,
      p_month_day: rule.month_day,
      p_task: taskId,
    }),
  )
}

export async function apiStopRepeat(id: string, keepId: string | null) {
  check(await supabase.rpc('stop_repeat', { p_id: id, p_keep: keepId }))
}

export async function apiDeleteEvent(id: string) {
  check(await supabase.from('task_events').delete().eq('id', id))
}

/** 처음 온 사람이면 true. 여러 기기에서 동시에 열어도 한 곳에서만 true 가 된다 */
export async function apiWelcome(userId: string): Promise<boolean> {
  const r = await supabase
    .from('user_settings')
    .update({ welcomed_at: new Date().toISOString() })
    .eq('user_id', userId)
    .is('welcomed_at', null)
    .select('user_id')
  check(r)
  return (r.data?.length ?? 0) > 0
}

/** sunday 에 시작하는 주에 지난주 카드를 아직 안 봤으면 true. 기기가 여럿이어도 한 곳에서만 true 가 된다 */
export async function apiWeekSeen(userId: string, sunday: string): Promise<boolean> {
  const r = await supabase
    .from('user_settings')
    .update({ week_seen: sunday })
    .eq('user_id', userId)
    .or(`week_seen.is.null,week_seen.lt.${sunday}`)
    .select('user_id')
  check(r)
  return (r.data?.length ?? 0) > 0
}

/** 서버가 이 기기와 같은 "오늘"을 쓰도록 시간대를 맞춘다 */
export async function apiSaveZone(userId: string, tz: string) {
  check(await supabase.from('user_settings').update({ tz }).eq('user_id', userId))
}

export async function apiSaveDayStart(userId: string, hour: number) {
  check(await supabase.from('user_settings').update({ day_start_hour: hour }).eq('user_id', userId))
}
