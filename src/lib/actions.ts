import { supabase } from './supabase'
import type { Rule, Task } from './types'

type DbError = { message: string; code?: string } | null

/** 잠시 뒤 다시 보내면 되는 오류 */
export class RetryError extends Error {
  /** 서버에 아예 닿지 못함 */
  unreachable: boolean
  constructor(message: string, unreachable: boolean) {
    super(message)
    this.unreachable = unreachable
  }
}

/** 연결 실패(0), 만료된 로그인을 새로 받는 중, 요청이 몰림, 서버가 잠시 멈춤 */
const passing = (status: number, code = '') =>
  status === 0 || status === 408 || status === 429 || status >= 502 || (status === 401 && code.startsWith('PGRST30'))

export function check(r: { error: DbError; status?: number }) {
  if (!r.error) return
  if (r.status !== undefined && passing(r.status, r.error.code)) throw new RetryError(r.error.message, r.status === 0)
  throw new Error(r.error.message)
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

export interface EventRow {
  id: string
  task_id: string
  type: string
  event_date: string
  reason: string | null
  from_date: string | null
  to_date: string | null
  from_sort: number | null
}

/** 서버에 보낼 일 하나. 여러 번 보내도 결과가 같다 */
export type Step =
  | { do: 'insert'; row: Partial<Task> & { id: string; title: string } }
  | { do: 'update'; id: string; patch: TaskPatch }
  | { do: 'delete'; id: string }
  | { do: 'event'; row: EventRow }
  | { do: 'unevent'; id: string }
  | { do: 'checkin'; date: string }
  | { do: 'repeat'; id: string; title: string; rule: Rule; task: string | null }
  | { do: 'stop'; id: string; keep: string | null }
  | { do: 'hour'; userId: string; hour: number }

/** 응답을 못 받아 다시 보낸 추가는 이미 저장돼 있을 수 있다 */
const DUPLICATE = '23505'
/** 이어질 할 일이 서버에 없음 (다른 기기에서 지웠거나 저장이 거절됨) */
const MISSING = '23503'

export async function runStep(s: Step) {
  switch (s.do) {
    case 'insert': {
      let r = await supabase.from('tasks').insert(s.row)
      // 상위나 앞 계획이 없어졌어도 적은 내용은 남긴다
      if (r.error?.code === MISSING)
        r = await supabase.from('tasks').insert({ ...s.row, parent_id: null, after_id: null })
      if (r.error?.code !== DUPLICATE) check(r)
      return
    }
    case 'update':
      return check(await supabase.from('tasks').update(s.patch).eq('id', s.id))
    case 'delete':
      return apiDeleteTask(s.id)
    case 'event': {
      const r = await supabase.from('task_events').insert(s.row)
      if (r.error?.code !== DUPLICATE && r.error?.code !== MISSING) check(r)
      return
    }
    case 'unevent':
      return check(await supabase.from('task_events').delete().eq('id', s.id))
    case 'checkin': {
      const r = await supabase.from('checkins').insert({ date: s.date, kind: 'done' })
      if (r.error?.code !== DUPLICATE) check(r)
      return
    }
    case 'repeat':
      return check(
        await supabase.rpc('save_repeat', {
          p_id: s.id,
          p_title: s.title,
          p_days: s.rule.days,
          p_month_day: s.rule.month_day,
          p_task: s.task,
        }),
      )
    case 'stop':
      return check(await supabase.rpc('stop_repeat', { p_id: s.id, p_keep: s.keep }))
    case 'hour':
      return check(await supabase.from('user_settings').update({ day_start_hour: s.hour }).eq('user_id', s.userId))
  }
}

export async function apiDeleteTask(id: string) {
  check(await supabase.from('tasks').delete().eq('id', id))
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
