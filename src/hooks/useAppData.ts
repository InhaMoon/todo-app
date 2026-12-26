import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { formatDate, logicalToday } from '../lib/dates'
import { periodKeyOf, periodPatch, taskPeriod } from '../lib/tree'
import {
  apiCheckIn,
  apiInsertTask,
  apiLogEvent,
  apiSaveDayStart,
  apiSetGhostSort,
  apiUpdateTask,
  type TaskPatch,
} from '../lib/actions'
import { endSort } from '../lib/sort'
import type { Scale, Task, TaskEvent } from '../lib/types'

export interface NewNode {
  title: string
  scale: Scale
  key: string | null
  parent_id?: string | null
  after_id?: string | null
  sort_order?: number
}

function eventKey(e: Pick<TaskEvent, 'task_id' | 'from_date' | 'to_date' | 'event_date'>) {
  return `${e.task_id}|${e.from_date}|${e.to_date}|${e.event_date}`
}

export function useAppData(userId: string) {
  const [dayStartHour, setDayStartHour] = useState(2)
  const [now, setNow] = useState(() => new Date())
  const [rawOffset, setRawOffset] = useState(() => {
    try {
      return Number(localStorage.getItem('debugDayOffset') ?? 0) || 0
    } catch {
      return 0
    }
  })
  const [tasks, setTasks] = useState<Task[]>([])
  const [events, setEvents] = useState<TaskEvent[]>([])
  const [checkinDates, setCheckinDates] = useState<string[]>([])
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')

  const pending = useRef(new Map<string, number>())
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
    const cutoff = new Date(Date.now() - 45 * 86_400_000)
    const [s, a, b, c, ev, ck] = await Promise.all([
      supabase.from('user_settings').select('day_start_hour').maybeSingle(),
      supabase.from('tasks').select('*').eq('status', 'todo'),
      supabase.from('tasks').select('*').neq('status', 'todo').gte('updated_at', cutoff.toISOString()),
      supabase.from('tasks').select('*').neq('status', 'todo').neq('scale', 'day'),
      supabase
        .from('task_events')
        .select('id,task_id,type,from_date,to_date,event_date,from_sort')
        .in('type', ['rollover', 'edit'])
        .gte('event_date', formatDate(cutoff))
        .order('created_at'),
      supabase.from('checkins').select('date').order('date', { ascending: false }).limit(400),
    ])
    const err = s.error ?? a.error ?? b.error ?? c.error ?? ck.error
    if (err) {
      setError(err.message)
      return
    }
    if (s.data) setDayStartHour(s.data.day_start_hour as number)
    const merged = new Map<string, Task>()
    for (const t of [...(a.data ?? []), ...(b.data ?? []), ...(c.data ?? [])] as Task[]) merged.set(t.id, t)
    setTasks([...merged.values()])
    // 이력은 보조 정보이므로 실패해도 앱은 계속 동작
    if (!ev.error) setEvents((ev.data ?? []) as TaskEvent[])
    setCheckinDates((ck.data ?? []).map((r) => r.date as string))
    setReady(true)
  }, [])

  useEffect(() => {
    const id = setTimeout(() => void load(), 0)
    return () => clearTimeout(id)
  }, [load])

  useEffect(() => {
    const refreshCheckins = async () => {
      const r = await supabase
        .from('checkins')
        .select('date')
        .order('date', { ascending: false })
        .limit(400)
      if (!r.error) setCheckinDates((r.data ?? []).map((x) => x.date as string))
    }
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
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'task_events' }, (p) => {
        const row = p.new as unknown as TaskEvent & { type: string }
        if (!row.from_date || !row.to_date) return
        setEvents((prev) => (prev.some((e) => eventKey(e) === eventKey(row)) ? prev : [...prev, row]))
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'checkins' }, () => {
        void refreshCheckins()
      })
      .subscribe()
    return () => {
      void supabase.removeChannel(ch)
    }
  }, [])

  useEffect(() => {
    const tick = () => setNow(new Date())
    const onVisible = () => {
      tick()
      if (document.visibilityState === 'visible' && pending.current.size === 0) void load()
    }
    const id = setInterval(tick, 60_000)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [load])

  /** 같은 항목에 대한 서버 요청은 순서대로 실행하고, 실패하면 서버 상태로 되돌린다 */
  const enqueue = useCallback(
    (id: string, fn: () => Promise<void>) => {
      pending.current.set(id, (pending.current.get(id) ?? 0) + 1)
      const prev = chains.current.get(id) ?? Promise.resolve()
      const next = prev
        .then(fn)
        .catch((e: unknown) => {
          setError(e instanceof Error ? e.message : String(e))
          void load()
        })
        .finally(() => {
          const n = (pending.current.get(id) ?? 1) - 1
          if (n <= 0) pending.current.delete(id)
          else pending.current.set(id, n)
        })
      chains.current.set(id, next)
    },
    [load],
  )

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

    const setParent = (task: Task, parentId: string | null) => {
      patchLocal(task.id, { parent_id: parentId })
      enqueue(task.id, () => apiUpdateTask(task.id, { parent_id: parentId }))
    }

    const setSort = (task: Task, n: number) => {
      patchLocal(task.id, { sort_order: n })
      enqueue(task.id, () => apiUpdateTask(task.id, { sort_order: n }))
    }

    /** 이월 흔적의 순서 변경 */
    const setGhostSort = (task: Task, from: string, n: number) => {
      setEvents((prev) =>
        prev.map((e) => (e.task_id === task.id && e.from_date === from ? { ...e, from_sort: n } : e)),
      )
      enqueue(task.id, () => apiSetGhostSort(task.id, from, n))
    }

    const setAfter = (task: Task, afterId: string | null) => {
      patchLocal(task.id, { after_id: afterId })
      enqueue(task.id, () => apiUpdateTask(task.id, { after_id: afterId }))
    }

    /** 기간/날짜 이동. to=null 이면 백로그(일 단위만). 현재 기간 이하에서 앞으로 미루면 이월 +1 */
    const moveTask = (task: Task, to: string | null, reason?: string, sort?: number) => {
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
          id: `local-${crypto.randomUUID()}`,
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
        await apiLogEvent(task.id, type, today, reason, from, to, task.sort_order)
      })
    }

    const moveKid = (kids: Task[], i: number, dir: -1 | 1) => {
      const j = i + dir
      if (j < 0 || j >= kids.length) return
      const next = kids.slice()
      ;[next[i], next[j]] = [next[j], next[i]]
      next.forEach((k, p) => {
        const linked = p > 0 && k.after_id === next[p - 1].id
        const patch: TaskPatch = { sort_order: p, after_id: linked ? next[p - 1].id : null }
        patchLocal(k.id, patch)
        enqueue(k.id, () => apiUpdateTask(k.id, patch))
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

    /** 방금 포기한 항목을 원래 상태(날짜 포함) 그대로 되돌림 */
    const undoDrop = (task: Task) => {
      patchLocal(task.id, { status: task.status })
      enqueue(task.id, async () => {
        await apiUpdateTask(task.id, { status: task.status })
        await apiLogEvent(task.id, 'reopen', today)
      })
    }

    const restoreTask = (task: Task) => {
      const patch: TaskPatch =
        task.scale === 'day' ? { status: 'todo', scheduled_date: today } : { status: 'todo' }
      patchLocal(task.id, patch)
      enqueue(task.id, async () => {
        await apiUpdateTask(task.id, patch)
        await apiLogEvent(task.id, 'reopen', today)
      })
    }

    const checkIn = (kind: 'cleanup' | 'confirm_empty') => {
      setCheckinDates((prev) => (prev.includes(today) ? prev : [today, ...prev]))
      enqueue(`checkin-${today}`, () => apiCheckIn(today, kind))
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
      setParent,
      setAfter,
      setSort,
      setGhostSort,
      moveKid,
      moveTask,
      setPeriod,
      moveMany,
      dropTask,
      restoreTask,
      undoDrop,
      patchTask,
      checkIn,
      saveDayStart,
    }
  }, [userId, today, enqueue, patchLocal])

  const clearError = useCallback(() => setError(''), [])

  return {
    today,
    dayStartHour,
    tasks,
    events,
    checkinDates,
    ready,
    error,
    clearError,
    dayOffset,
    setDayOffset,
    actions,
  }
}

export type AppData = ReturnType<typeof useAppData>
export type Actions = AppData['actions']
