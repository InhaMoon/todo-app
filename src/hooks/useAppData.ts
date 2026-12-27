import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { readCache, writeCache } from '../lib/cache'
import { formatDate, logicalToday } from '../lib/dates'
import { periodKeyOf, periodPatch, taskPeriod } from '../lib/tree'
import {
  OfflineError,
  apiCheckIn,
  apiDeleteEvent,
  apiDeleteTask,
  apiInsertTask,
  apiLogEvent,
  apiSaveDayStart,
  apiSaveRepeat,
  apiSaveZone,
  apiSetGhostSort,
  apiStopRepeat,
  apiUpdateTask,
  apiWelcome,
  check,
  fetchAll,
  type TaskPatch,
} from '../lib/actions'
import { endSort } from '../lib/sort'
import { useAutoUpdate } from '../lib/update'
import type { Repeat, Rule, Scale, Task, TaskEvent } from '../lib/types'

export interface NewNode {
  title: string
  scale: Scale
  key: string | null
  parent_id?: string | null
  after_id?: string | null
  sort_order?: number
  star_on?: string | null
}

/** 탭을 오갈 때 전체 다시 불러오기의 최소 간격 */
const RELOAD_GAP_MS = 15_000

/** 삭제한 뒤 이 시간이 지나면 다른 기기에서도 되돌리지 않는 것으로 보고 완전히 지운다 */
const PURGE_MS = 60_000

/** 처음 온 사람이 바로 눌러 볼 수 있는 연습용 할 일 */
const SAMPLES = ['ToDomino 사용법 읽기', '기지개 펴기', '물 한 잔 마시기']

const OFFLINE = '인터넷 연결이 끊겼습니다. 이 화면을 열어 두면 바꾼 내용은 연결된 뒤 저장됩니다.'

/** 다시 연결되거나 5초가 지날 때까지 기다린다 */
const reconnect = () =>
  new Promise<void>((done) => {
    const go = () => {
      clearTimeout(timer)
      window.removeEventListener('online', go)
      done()
    }
    const timer = setTimeout(go, 5000)
    window.addEventListener('online', go)
  })

export function useAppData(userId: string) {
  const [cached] = useState(() => readCache(userId))
  const [dayStartHour, setDayStartHour] = useState(cached?.dayStartHour ?? 2)
  const [now, setNow] = useState(() => new Date())
  const [rawOffset, setRawOffset] = useState(() => {
    try {
      return Number(localStorage.getItem('debugDayOffset') ?? 0) || 0
    } catch {
      return 0
    }
  })
  const [tasks, setTasks] = useState<Task[]>(cached?.tasks ?? [])
  const [events, setEvents] = useState<TaskEvent[]>(cached?.events ?? [])
  const [checkinDates, setCheckinDates] = useState<string[]>(cached?.checkins ?? [])
  const [repeats, setRepeats] = useState<Repeat[]>(cached?.repeats ?? [])
  /** 서버에서 한 번이라도 받았는지. 그 전에는 저장해 둔 내용을 보여 준다 */
  const [fresh, setFresh] = useState(false)
  const [error, setError] = useState('')
  /** 방금 가입해서 처음 들어온 사람 */
  const [newcomer, setNewcomer] = useState(false)
  const seeded = useRef(false)

  const pending = useRef(new Map<string, number>())
  /** 항목별로 마지막 저장이 끝난 시각 */
  const savedAt = useRef(new Map<string, number>())
  const loadedAt = useRef(0)
  const chains = useRef(new Map<string, Promise<void>>())

  // 디버그용 날짜 이동: 개발 서버(npm run dev)에서만 동작하고 배포 빌드에서는 항상 0
  const dayOffset = import.meta.env.DEV ? rawOffset : 0
  const today = logicalToday(dayStartHour, new Date(now.getTime() + dayOffset * 86_400_000))

  const setDayOffset = useCallback((n: number) => {
    setRawOffset(n)
    try {
      localStorage.setItem('debugDayOffset', String(n))
    } catch {
      /* ignore */
    }
  }, [])

  const load = useCallback(async () => {
    const started = Date.now()
    loadedAt.current = started
    const cutoff = formatDate(new Date(started - 45 * 86_400_000))
    try {
      const [s, rows, evs, ck, rp] = await Promise.all([
        supabase.from('user_settings').select('day_start_hour,tz,welcomed_at').maybeSingle(),
        // 끝난 할 일은 최근 45일 것만. 단, 상위 계획의 진행률에 쓰이는 하위와 주간 이상 목표는 모두
        fetchAll<Task>((from, to) =>
          supabase
            .from('tasks')
            .select('*')
            .or(`status.eq.todo,updated_at.gte.${cutoff},scale.neq.day,and(status.eq.done,parent_id.not.is.null)`)
            .order('id')
            .range(from, to),
        ),
        fetchAll<TaskEvent>((from, to) =>
          supabase
            .from('task_events')
            .select('id,task_id,type,from_date,to_date,event_date,from_sort')
            .in('type', ['rollover', 'edit'])
            .gte('event_date', cutoff)
            .order('created_at')
            .order('id')
            .range(from, to),
        ),
        supabase.from('checkins').select('date').order('date', { ascending: false }).limit(1000),
        supabase.from('repeats').select('id,title,days,month_day').order('created_at'),
      ])
      check(s)
      check(ck)
      check(rp)
      // 받는 사이에 바꾼 항목은 응답이 더 오래된 내용이므로 화면의 것을 유지한다
      const mine = new Set(pending.current.keys())
      for (const [id, at] of savedAt.current) if (at >= started) mine.add(id)
      const saved = s.data as { day_start_hour: number; tz: string; welcomed_at: string | null } | null
      const hour = saved?.day_start_hour
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
      if (saved && zone && saved.tz !== zone) apiSaveZone(userId, zone).catch(() => {})
      if (hour !== undefined && !mine.has('settings')) setDayStartHour(hour)
      setTasks((prev) => [...rows.filter((t) => !mine.has(t.id)), ...prev.filter((t) => mine.has(t.id))])
      setEvents((prev) => [...evs.filter((e) => !mine.has(e.task_id)), ...prev.filter((e) => mine.has(e.task_id))])
      setRepeats((prev) => {
        const kept = prev.filter((r) => mine.has(`repeat-${r.id}`))
        return [...((rp.data ?? []) as Repeat[]).filter((r) => !mine.has(`repeat-${r.id}`)), ...kept]
      })
      const dates = ((ck.data ?? []) as { date: string }[]).map((r) => r.date)
      setCheckinDates((prev) => [...prev.filter((x) => mine.has(`checkin-${x}`) && !dates.includes(x)), ...dates])
      setError((e) => (e === OFFLINE ? '' : e))
      setFresh(true)
      if (saved && !saved.welcomed_at && (await apiWelcome(userId)) && rows.length === 0) setNewcomer(true)
      // 되돌릴 시간이 지났는데 앱을 닫아서 남은 삭제 항목을 마저 지운다
      for (const t of rows)
        if (t.deleted_at && started - Date.parse(t.deleted_at) > PURGE_MS && !mine.has(t.id))
          apiDeleteTask(t.id).catch(() => {})
    } catch (e) {
      setError(
        e instanceof OfflineError ? OFFLINE : `불러오지 못했습니다: ${e instanceof Error ? e.message : String(e)}`,
      )
    }
  }, [userId])

  useEffect(() => {
    if (!fresh) return
    const id = setTimeout(
      () => writeCache(userId, { tasks, events, checkins: checkinDates, dayStartHour, repeats }),
      500,
    )
    return () => clearTimeout(id)
  }, [fresh, userId, tasks, events, checkinDates, dayStartHour, repeats])

  useEffect(() => {
    const id = setTimeout(() => void load(), 0)
    return () => clearTimeout(id)
  }, [load])

  useEffect(() => {
    const refreshCheckins = async () => {
      const r = await supabase.from('checkins').select('date').order('date', { ascending: false }).limit(1000)
      if (!r.error) setCheckinDates((r.data ?? []).map((x) => x.date as string))
    }
    let joined = false
    const ch = supabase
      .channel('app-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, (p) => {
        if (p.eventType === 'DELETE') {
          const id = (p.old as { id?: string }).id
          if (id) setTasks((prev) => prev.filter((t) => t.id !== id))
          return
        }
        const row = p.new as unknown as Task
        if ((pending.current.get(row.id) ?? 0) > 0) return
        setTasks((prev) => {
          const i = prev.findIndex((t) => t.id === row.id)
          if (i < 0) return [...prev, row]
          const next = prev.slice()
          next[i] = row
          return next
        })
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'task_events' }, (p) => {
        if (p.eventType === 'DELETE') {
          const id = (p.old as { id?: string }).id
          if (id) setEvents((prev) => (prev.some((e) => e.id === id) ? prev.filter((e) => e.id !== id) : prev))
          return
        }
        const row = p.new as unknown as TaskEvent
        if (!row.from_date || !row.to_date || (pending.current.get(row.task_id) ?? 0) > 0) return
        setEvents((prev) => {
          const i = prev.findIndex((e) => e.id === row.id)
          return i < 0 ? [...prev, row] : prev.map((e, k) => (k === i ? row : e))
        })
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'checkins' }, () => {
        void refreshCheckins()
      })
      .subscribe((status) => {
        if (status !== 'SUBSCRIBED') return
        // 끊긴 동안 놓친 변경을 다시 받는다
        if (joined) void load()
        joined = true
      })
    return () => {
      void supabase.removeChannel(ch)
    }
  }, [load])

  useEffect(() => {
    // "오늘"은 시간 단위로만 바뀌므로 같은 시간대에는 다시 그리지 않는다
    const hour = (d: Date) => Math.floor(d.getTime() / 3_600_000)
    const tick = () =>
      setNow((prev) => {
        const n = new Date()
        return hour(n) === hour(prev) ? prev : n
      })
    const onVisible = () => {
      tick()
      if (document.visibilityState !== 'visible') return
      if (Date.now() - loadedAt.current > RELOAD_GAP_MS) void load()
    }
    const id = setInterval(tick, 60_000)
    const onOnline = () => void load()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onOnline)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', onOnline)
    }
  }, [load])

  /** 같은 항목에 대한 서버 요청은 순서대로 실행한다. 연결이 끊기면 기다렸다 다시 보내고, 거절되면 서버 상태로 되돌린다 */
  const enqueue = useCallback(
    (id: string, fn: () => Promise<void>) => {
      pending.current.set(id, (pending.current.get(id) ?? 0) + 1)
      const send = async () => {
        for (;;) {
          try {
            await fn()
            setError((e) => (e === OFFLINE ? '' : e))
            return
          } catch (e) {
            if (!(e instanceof OfflineError)) throw e
            setError(OFFLINE)
            await reconnect()
          }
        }
      }
      const settle = (ok: boolean) => {
        const n = (pending.current.get(id) ?? 1) - 1
        if (n > 0) pending.current.set(id, n)
        else {
          pending.current.delete(id)
          chains.current.delete(id)
        }
        if (ok) savedAt.current.set(id, Date.now())
        else {
          savedAt.current.delete(id)
          void load()
        }
      }
      const prev = chains.current.get(id) ?? Promise.resolve()
      const next = prev.then(send).then(
        () => settle(true),
        (e: unknown) => {
          setError(`저장하지 못했습니다: ${e instanceof Error ? e.message : String(e)}`)
          settle(false)
        },
      )
      chains.current.set(id, next)
    },
    [load],
  )

  const saving = useCallback(() => pending.current.size > 0, [])
  useAutoUpdate(saving)

  const patchLocal = useCallback((id: string, patch: TaskPatch) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)))
  }, [])

  const actions = useMemo(() => {
    const addNode = (p: NewNode) => {
      const id = crypto.randomUUID()
      const ts = new Date().toISOString()
      const pp = periodPatch(p.scale, p.key)
      const t: Task = {
        id,
        user_id: userId,
        project_id: null,
        title: p.title,
        status: 'todo',
        scale: p.scale,
        ...pp,
        parent_id: p.parent_id ?? null,
        after_id: p.after_id ?? null,
        sort_order: p.sort_order ?? 0,
        rollover_count: 0,
        completed_at: null,
        created_at: ts,
        updated_at: ts,
        deleted_at: null,
        repeat_id: null,
        star_on: p.star_on ?? null,
      }
      setTasks((prev) => [...prev, t])
      const plain = p.scale === 'day' && !p.parent_id
      enqueue(id, () =>
        apiInsertTask(
          plain
            ? { id, title: p.title, scheduled_date: p.key, sort_order: p.sort_order ?? 0 }
            : {
                id,
                title: p.title,
                scale: p.scale,
                parent_id: p.parent_id ?? null,
                after_id: p.after_id ?? null,
                sort_order: p.sort_order ?? 0,
                ...(p.star_on ? { star_on: p.star_on } : {}),
                ...pp,
              },
        ),
      )
    }

    const addTask = (title: string, date: string | null) =>
      addNode({ title, scale: 'day', key: date, sort_order: endSort() })

    const toggleDone = (task: Task) => {
      const done = task.status !== 'done'
      const patch: TaskPatch = {
        status: done ? 'done' : 'todo',
        completed_at: done ? new Date().toISOString() : null,
      }
      patchLocal(task.id, patch)
      enqueue(task.id, () => apiUpdateTask(task.id, patch))
    }

    const renameTask = (task: Task, title: string) => {
      patchLocal(task.id, { title })
      enqueue(task.id, () => apiUpdateTask(task.id, { title }))
    }

    const setSort = (task: Task, n: number) => {
      patchLocal(task.id, { sort_order: n })
      enqueue(task.id, () => apiUpdateTask(task.id, { sort_order: n }))
    }

    /** 이월 흔적의 순서 변경 */
    const setGhostSort = (task: Task, from: string, n: number) => {
      setEvents((prev) => prev.map((e) => (e.task_id === task.id && e.from_date === from ? { ...e, from_sort: n } : e)))
      enqueue(task.id, () => apiSetGhostSort(task.id, from, n))
    }

    /** 기간/날짜 이동. to=null 이면 백로그(일 단위만). 현재 기간 이하에서 앞으로 미루면 이월 +1. eventId = 남길 기록의 id */
    const moveTask = (
      task: Task,
      to: string | null,
      reason?: string,
      sort?: number,
      eventId: string = crypto.randomUUID(),
    ) => {
      const from = taskPeriod(task)
      const cur = periodKeyOf(task.scale, today)
      const isRollover = task.scale !== 'life' && to !== null && from !== null && from <= cur && to > from
      const isDayMove = task.scale === 'day' && from !== null && to !== null && from !== to
      const patch: TaskPatch = {
        ...periodPatch(task.scale, to),
        ...(isRollover ? { rollover_count: task.rollover_count + 1 } : {}),
        ...(sort !== undefined ? { sort_order: sort } : task.scale === 'day' ? { sort_order: endSort() } : {}),
      }
      patchLocal(task.id, patch)
      const type = isRollover ? 'rollover' : to === null ? 'backlog' : 'edit'
      if (isDayMove) {
        const ev: TaskEvent = {
          id: eventId,
          task_id: task.id,
          type: isRollover ? 'rollover' : 'edit',
          from_date: from,
          to_date: to,
          event_date: today,
          from_sort: task.sort_order,
        }
        setEvents((prev) => [...prev, ev])
      }
      enqueue(task.id, async () => {
        await apiUpdateTask(task.id, patch)
        await apiLogEvent(task.id, type, today, reason, from, to, task.sort_order, eventId)
      })
    }

    /** 방금 한 이동을 없던 일로 한다. was = 옮기기 전 모습 */
    const undoMove = (was: Task, patch: TaskPatch, eventId: string | null) => {
      patchLocal(was.id, patch)
      if (eventId) setEvents((prev) => prev.filter((e) => e.id !== eventId))
      enqueue(was.id, async () => {
        await apiUpdateTask(was.id, patch)
        if (eventId) await apiDeleteEvent(eventId)
      })
    }

    /** 이월 횟수 증가 없이 기간/날짜만 변경 (시트에서 직접 수정할 때) */
    const setPeriod = (task: Task, key: string | null) => {
      const patch: TaskPatch = periodPatch(task.scale, key)
      patchLocal(task.id, patch)
      enqueue(task.id, () => apiUpdateTask(task.id, patch))
    }

    const patchTask = (id: string, patch: TaskPatch) => {
      patchLocal(id, patch)
      enqueue(id, () => apiUpdateTask(id, patch))
    }

    /** date 의 Top 3로 고르거나 뺀다. kids = 같이 바꿀 하위 */
    const setStar = (task: Task, on: boolean, date = task.scheduled_date, kids: Task[] = []) => {
      for (const t of [task, ...kids]) if (!on || t.star_on !== date) patchTask(t.id, { star_on: on ? date : null })
    }

    /** 할 일을 주간·월간·연간 계획으로 바꾼다 */
    const toPlan = (task: Task, scale: Scale, key: string | null, parentId: string | null) =>
      patchTask(task.id, { scale, ...periodPatch(scale, key), parent_id: parentId, sort_order: endSort() })

    const moveMany = (list: Task[], to: string | null) => {
      for (const t of list) moveTask(t, to)
    }

    const dropTask = (task: Task, reason?: string) => {
      patchLocal(task.id, { status: 'dropped' })
      enqueue(task.id, async () => {
        await apiUpdateTask(task.id, { status: 'dropped' })
        await apiLogEvent(task.id, 'drop', today, reason)
      })
    }

    /** 삭제 표시. 되돌릴 시간이 지나면 purgeTask로 완전히 지운다 */
    const deleteTask = (task: Task) => {
      const patch: TaskPatch = { status: 'dropped', deleted_at: new Date().toISOString() }
      patchLocal(task.id, patch)
      enqueue(task.id, () => apiUpdateTask(task.id, patch))
    }

    const undoDelete = (task: Task) => {
      const patch: TaskPatch = { status: task.status, deleted_at: null }
      patchLocal(task.id, patch)
      enqueue(task.id, () => apiUpdateTask(task.id, patch))
    }

    const purgeTask = (id: string) => {
      setTasks((prev) =>
        prev.flatMap((t) => {
          if (t.id === id) return []
          if (t.parent_id !== id && t.after_id !== id) return [t]
          return [
            {
              ...t,
              parent_id: t.parent_id === id ? null : t.parent_id,
              after_id: t.after_id === id ? null : t.after_id,
            },
          ]
        }),
      )
      setEvents((prev) => prev.filter((e) => e.task_id !== id))
      enqueue(id, () => apiDeleteTask(id))
    }

    /** 방금 포기한 항목을 원래 상태(날짜 포함) 그대로 되돌림 */
    const undoDrop = (task: Task) => {
      patchLocal(task.id, { status: task.status })
      enqueue(task.id, async () => {
        await apiUpdateTask(task.id, { status: task.status })
        await apiLogEvent(task.id, 'reopen', today)
      })
    }

    const restoreTask = (task: Task) => {
      const patch: TaskPatch = task.scale === 'day' ? { status: 'todo', scheduled_date: today } : { status: 'todo' }
      patchLocal(task.id, patch)
      enqueue(task.id, async () => {
        await apiUpdateTask(task.id, patch)
        await apiLogEvent(task.id, 'reopen', today)
      })
    }

    const checkIn = () => {
      setCheckinDates((prev) => (prev.includes(today) ? prev : [today, ...prev]))
      enqueue(`checkin-${today}`, () => apiCheckIn(today))
    }

    /** 반복 규칙을 만들거나 고친다. 앞으로의 항목은 서버가 만들어 실시간으로 내려온다 */
    const saveRepeat = (id: string, title: string, rule: Rule, task: Task | null) => {
      setRepeats((prev) => {
        const next = { id, title, ...rule }
        return prev.some((r) => r.id === id) ? prev.map((r) => (r.id === id ? next : r)) : [...prev, next]
      })
      if (task && !task.repeat_id) patchLocal(task.id, { repeat_id: id })
      enqueue(`repeat-${id}`, async () => {
        // 방금 추가한 할 일이면 먼저 저장되어야 규칙과 이어진다
        if (task) await chains.current.get(task.id)
        await apiSaveRepeat(id, title, rule, task?.id ?? null)
        void load()
      })
    }

    const stopRepeat = (id: string, keep: Task | null) => {
      setRepeats((prev) => prev.filter((r) => r.id !== id))
      setTasks((prev) => prev.map((t) => (t.repeat_id === id ? { ...t, repeat_id: null } : t)))
      enqueue(`repeat-${id}`, async () => {
        await apiStopRepeat(id, keep?.id ?? null)
        void load()
      })
    }

    const saveDayStart = (hour: number) => {
      setDayStartHour(hour)
      enqueue('settings', () => apiSaveDayStart(userId, hour))
    }

    return {
      addNode,
      addTask,
      toggleDone,
      renameTask,
      setSort,
      setGhostSort,
      moveTask,
      undoMove,
      setPeriod,
      moveMany,
      dropTask,
      restoreTask,
      undoDrop,
      deleteTask,
      undoDelete,
      purgeTask,
      patchTask,
      setStar,
      toPlan,
      checkIn,
      saveRepeat,
      stopRepeat,
      saveDayStart,
    }
  }, [userId, today, enqueue, patchLocal, load])

  // 연습용 할 일은 받아 온 목록과 섞이지 않게 처음 불러온 뒤에 넣는다
  useEffect(() => {
    if (!newcomer || seeded.current) return
    seeded.current = true
    SAMPLES.forEach((title, i) => actions.addNode({ title, scale: 'day', key: today, sort_order: i }))
  }, [newcomer, actions, today])

  const clearError = useCallback(() => setError(''), [])

  return {
    today,
    dayStartHour,
    tasks,
    events,
    checkinDates,
    repeats,
    ready: fresh || cached !== null,
    fresh,
    newcomer,
    error,
    clearError,
    dayOffset,
    setDayOffset,
    actions,
  }
}

export type AppData = ReturnType<typeof useAppData>
export type Actions = AppData['actions']
