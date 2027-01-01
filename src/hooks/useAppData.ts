import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { readCache, writeCache, type Sync } from '../lib/cache'
import { formatDate, logicalToday } from '../lib/dates'
import { periodKeyOf, periodPatch, taskPeriod } from '../lib/tree'
import {
  RetryError,
  apiDeleteTask,
  apiSaveZone,
  apiWelcome,
  check,
  fetchAll,
  type EventRow,
  type Step,
  type TaskPatch,
} from '../lib/actions'
import { dismissAttend } from '../lib/celebrate'
import { Outbox, overlay, overlayRepeats, rowToTask, type Op } from '../lib/outbox'
import { keepInRange, mergeTasks, sameRow } from '../lib/merge'
import { endSort } from '../lib/sort'
import { joined } from '../lib/joined'
import { useAutoUpdate } from '../lib/update'
import type { Repeat, Rule, Scale, Task } from '../lib/types'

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

const OFFLINE = '서버에 연결하지 못했습니다. 바꾼 내용은 이 기기에 남아 있고, 연결되면 저장됩니다.'
/** 기기에 적어 둘 공간이 없을 때 */
const OFFLINE_OPEN = '서버에 연결하지 못했습니다. 이 화면을 열어 두면 바꾼 내용은 연결된 뒤 저장됩니다.'
const isOffline = (e: string) => e === OFFLINE || e === OFFLINE_OPEN
const REFUSED = '저장하지 못해 바꾸기 전으로 되돌렸습니다. 다시 시도하세요.'
const UNLOADED = '목록을 불러오지 못했습니다. 화면을 새로 고치세요.'

/** 이보다 오래 지나면 바뀐 것만이 아니라 전체를 다시 받는다 */
const FULL_MS = 7 * 86_400_000
/** 서버에서 늦게 끝난 저장을 놓치지 않게 겹쳐 받는 시간 */
const OVERLAP_MS = 5 * 60_000
/** 불러오지 못했을 때 다시 해 보는 간격 */
const RETRY_LOAD_MS = 10_000

const later = (a: string | null, b: string) => (a === null || Date.parse(b) > Date.parse(a) ? b : a)

const fetchCheckins = async () =>
  (
    await fetchAll<{ date: string }>((from, to) =>
      supabase.from('checkins').select('date').order('date', { ascending: false }).range(from, to),
    )
  ).map((r) => r.date)

const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i])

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
  const [checkinDates, setCheckinDates] = useState<string[]>(cached?.checkins ?? [])
  const [repeats, setRepeats] = useState<Repeat[]>(cached?.repeats ?? [])
  /** 서버에서 한 번이라도 받았는지. 그 전에는 저장해 둔 내용을 보여 준다 */
  const [fresh, setFresh] = useState(false)
  const [error, setError] = useState('')
  /** 처음 온 사람. 방금 이 화면에서 가입했으면 서버에 묻지 않아도 안다 */
  const [newcomer, setNewcomer] = useState(joined.now)
  const hello = useRef<Promise<boolean> | null>(null)
  const [seed, setSeed] = useState(false)
  const seeded = useRef(false)

  const [box] = useState(() => new Outbox(userId))
  /** 닫힌 화면이 남긴 변경을 이어받았는지 */
  const adopted = useRef<Promise<void>>(Promise.resolve())
  /** 실시간으로 받은 시각. 그보다 먼저 시작한 불러오기가 덮지 않게 한다 */
  const heard = useRef(new Map<string, number>())
  const gone = useRef(new Map<string, number>())
  const loadedAt = useRef(0)
  const shown = useRef(tasks)
  const reload = useRef(() => {})
  const retry = useRef(0)
  /** 비어 있으면 다음에 전체를 받는다 */
  const [sync, setSyncState] = useState<Sync | null>(cached?.sync ?? null)
  const syncRef = useRef(sync)
  const setSync = useCallback((s: Sync | null) => {
    syncRef.current = s
    setSyncState(s)
  }, [])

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
    // 이 기기에 저장된 내용이 없을 때만 처음인지 묻는다. 목록을 다 받을 때까지 기다리지 않는다
    if (!cached && !hello.current) {
      joined.now = false
      hello.current = apiWelcome(userId).catch(() => false)
      void hello.current.then((yes) => yes && setNewcomer(true))
    }
    await adopted.current
    clearTimeout(retry.current)
    const started = Date.now()
    loadedAt.current = started
    const cutoff = formatDate(new Date(started - 45 * 86_400_000))
    const base = syncRef.current
    const from = base && started - base.fullAt < FULL_MS ? base : null
    const edge = from && new Date(Date.parse(from.since) - OVERLAP_MS).toISOString()
    /** 전체: 끝난 할 일은 최근 45일 것만. 단, 상위 계획의 진행률에 쓰이는 하위와 주간 이상 목표는 모두 */
    const fetchFull = () =>
      fetchAll<Task>((a, b) =>
        supabase
          .from('tasks')
          .select('*')
          .or(`status.eq.todo,updated_at.gte.${cutoff},scale.neq.day,and(status.eq.done,parent_id.not.is.null)`)
          .order('id')
          .range(a, b),
      ).then((rows) => ({ rows, removed: null, since: null as string | null }))
    const fetchChanged = async (edge: string, since: string) => {
      const [rows, removed] = await Promise.all([
        fetchAll<Task>((a, b) =>
          supabase.from('tasks').select('*').gt('updated_at', edge).order('id').range(a, b),
        ),
        fetchAll<{ task_id: string; deleted_at: string }>((a, b) =>
          supabase
            .from('task_deletions')
            .select('task_id,deleted_at')
            .gt('deleted_at', edge)
            .order('task_id')
            .range(a, b),
        ),
      ])
      return { rows, removed, since: removed.reduce<string | null>((m, r) => later(m, r.deleted_at), since) }
    }
    const fetchTasks = () =>
      from && edge
        ? fetchChanged(edge, from.since).catch((e) => {
            if (e instanceof RetryError) throw e
            return fetchFull()
          })
        : fetchFull()
    try {
      const [s, got, dates, rp] = await Promise.all([
        supabase.from('user_settings').select('day_start_hour,tz').maybeSingle(),
        fetchTasks(),
        fetchCheckins(),
        supabase.from('repeats').select('id,title,days,month_day').order('created_at'),
      ])
      check(s)
      check(rp)
      const { rows, removed } = got
      // 받는 사이에 저장이 끝났거나 실시간으로 받은 항목은 응답이 더 오래된 내용이므로 화면의 것을 유지한다
      const mine = new Set<string>()
      for (const map of [box.savedAt, heard.current])
        for (const [id, at] of map)
          if (at >= started) mine.add(id)
          else map.delete(id)
      const dead = new Set(removed?.map((r) => r.task_id))
      for (const [id, at] of gone.current)
        if (at >= started) dead.add(id)
        else gone.current.delete(id)
      // 아직 저장되지 않은 변경은 서버 내용 위에 덧입힌다
      const unsent = box.waiting()
      const queued = new Map<string, Op[]>()
      for (const o of unsent) queued.set(o.key, [...(queued.get(o.key) ?? []), o])
      const saved = s.data as { day_start_hour: number; tz: string } | null
      const hour = saved?.day_start_hour
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
      if (saved && zone && saved.tz !== zone) apiSaveZone(userId, zone).catch(() => {})
      if (hour !== undefined && !mine.has('settings') && !queued.has('settings')) setDayStartHour(hour)
      setTasks((prev) =>
        mergeTasks(prev, rows, {
          full: removed === null,
          mine,
          dead,
          queued,
          patch: (t, ops) => overlay(t, ops, userId),
          keep: (t) => keepInRange(t, cutoff),
        }),
      )
      setRepeats((prev) => {
        const held = (r: Repeat) => mine.has(`repeat-${r.id}`)
        const next = [...((rp.data ?? []) as Repeat[]).filter((r) => !held(r)), ...prev.filter(held)]
        return overlayRepeats(next, unsent)
      })
      setCheckinDates((prev) => {
        const held = prev.filter((x) => mine.has(`checkin-${x}`) || queued.has(`checkin-${x}`))
        const next = [...held.filter((x) => !dates.includes(x)), ...dates]
        return sameList(prev, next) ? prev : next
      })
      const since = rows.reduce<string | null>((m, t) => later(m, t.updated_at), got.since)
      // 받는 사이에 거절된 저장이 있으면 화면이 서버와 다를 수 있으므로 표시를 남기지 않는다
      if (syncRef.current === base)
        setSync(since ? { userId, since, fullAt: removed === null ? started : (from as Sync).fullAt } : null)
      setError((e) => (isOffline(e) && !box.waiting().length ? '' : e === UNLOADED ? '' : e))
      setFresh(true)
      // 연습용 할 일은 받아 온 목록과 섞이지 않게 처음 불러온 뒤에 넣는다
      if (removed === null && rows.length === 0 && (await hello.current)) setSeed(true)
      // 되돌릴 시간이 지났는데 앱을 닫아서 남은 삭제 항목을 마저 지운다
      const seen = new Set<string>()
      for (const t of [...rows, ...shown.current])
        if (
          t.deleted_at &&
          started - Date.parse(t.deleted_at) > PURGE_MS &&
          !mine.has(t.id) &&
          !dead.has(t.id) &&
          !queued.has(t.id) &&
          !seen.has(t.id)
        ) {
          seen.add(t.id)
          apiDeleteTask(t.id).catch(() => {})
        }
    } catch (e) {
      const passing = e instanceof RetryError
      if (!passing) console.warn('불러오기 실패', e)
      setError(passing ? (box.safe ? OFFLINE : OFFLINE_OPEN) : UNLOADED)
      if (passing) retry.current = window.setTimeout(() => reload.current(), RETRY_LOAD_MS)
    }
  }, [userId, cached, box, setSync])

  useEffect(() => {
    shown.current = tasks
  }, [tasks])
  useEffect(() => {
    reload.current = () => void load()
    return () => {
      reload.current = () => {}
      clearTimeout(retry.current)
    }
  }, [load])

  useEffect(() => {
    if (!fresh) return
    const id = setTimeout(
      () =>
        writeCache(userId, {
          tasks,
          checkins: checkinDates,
          dayStartHour,
          repeats,
          // 보낼 것을 기기에 적어 두지 못했으면 다음에 전체를 받아 맞춘다
          sync: box.safe ? sync : null,
        }),
      500,
    )
    return () => clearTimeout(id)
  }, [fresh, userId, tasks, checkinDates, dayStartHour, repeats, sync, box])

  // 불러오기보다 먼저 시작해야 남아 있던 변경이 서버 내용에 덮이지 않는다
  useEffect(() => {
    adopted.current = box.start({
      adopted: (ops) => {
        const byKey = new Map<string, Op[]>()
        for (const o of ops) byKey.set(o.key, [...(byKey.get(o.key) ?? []), o])
        setTasks((prev) => {
          const known = new Set(prev.map((t) => t.id))
          const fresh = [...byKey.keys()].filter((k) => !known.has(k)).map((k) => overlay(undefined, byKey.get(k)!, userId))
          const kept = prev.map((t) => (byKey.has(t.id) ? overlay(t, byKey.get(t.id)!, userId) : t))
          return [...kept, ...fresh].filter((t) => t !== undefined)
        })
        setRepeats((prev) => overlayRepeats(prev, ops))
        for (const s of ops.flatMap((o) => o.steps)) {
          if (s.do === 'checkin') setCheckinDates((prev) => (prev.includes(s.date) ? prev : [s.date, ...prev]))
          if (s.do === 'hour') setDayStartHour(s.hour)
        }
      },
      refused: (op) => {
        for (const s of op.steps)
          if (s.do === 'checkin') {
            setCheckinDates((prev) => prev.filter((x) => x !== s.date))
            dismissAttend()
          }
        setError(REFUSED)
        setSync(null)
        reload.current()
      },
      offline: (on) => {
        if (on) setError(box.safe ? OFFLINE : OFFLINE_OPEN)
        else setError((e) => (isOffline(e) ? '' : e))
      },
    })
    return () => box.stop()
  }, [box, userId, setSync])

  useEffect(() => {
    const id = setTimeout(() => void load(), 0)
    return () => clearTimeout(id)
  }, [load])

  useEffect(() => {
    const refreshCheckins = async () => {
      const dates = await fetchCheckins().catch(() => null)
      if (!dates) return
      setCheckinDates((prev) => {
        const held = prev.filter((x) => !dates.includes(x) && box.waiting(`checkin-${x}`).length > 0)
        const next = [...held, ...dates]
        return sameList(prev, next) ? prev : next
      })
    }
    let joined = false
    const ch = supabase
      .channel('app-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, (p) => {
        if (p.eventType === 'DELETE') {
          const id = (p.old as { id?: string }).id
          if (!id) return
          gone.current.set(id, Date.now())
          setTasks((prev) => prev.filter((t) => t.id !== id))
          return
        }
        const row = p.new as unknown as Task
        heard.current.set(row.id, Date.now())
        const next = overlay(row, box.waiting(row.id), userId)
        setTasks((prev) => {
          const i = prev.findIndex((t) => t.id === row.id)
          if (!next) return i < 0 ? prev : prev.filter((t) => t.id !== row.id)
          if (i < 0) return [...prev, next]
          if (sameRow(prev[i], next)) return prev
          return prev.map((t, k) => (k === i ? next : t))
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
  }, [load, box, userId])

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

  useAutoUpdate(box.busy)

  const patchLocal = useCallback((id: string, patch: TaskPatch) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)))
  }, [])

  const actions = useMemo(() => {
    const update = (id: string, patch: TaskPatch, ...more: Step[]) => {
      patchLocal(id, patch)
      void box.push(id, [{ do: 'update', id, patch }, ...more])
    }
    const event = (task_id: string, type: string, reason?: string, rest: Partial<EventRow> = {}): Step => ({
      do: 'event',
      row: {
        id: crypto.randomUUID(),
        task_id,
        type,
        event_date: today,
        reason: reason ?? null,
        from_date: null,
        to_date: null,
        from_sort: null,
        ...rest,
      },
    })

    const addNode = (p: NewNode) => {
      const row = {
        id: crypto.randomUUID(),
        title: p.title,
        scale: p.scale,
        parent_id: p.parent_id ?? null,
        after_id: p.after_id ?? null,
        sort_order: p.sort_order ?? 0,
        ...(p.star_on ? { star_on: p.star_on } : {}),
        ...periodPatch(p.scale, p.key),
      }
      setTasks((prev) => [...prev, rowToTask(row, userId, Date.now())])
      void box.push(row.id, [{ do: 'insert', row }])
    }

    const addTask = (title: string, date: string | null) =>
      addNode({ title, scale: 'day', key: date, sort_order: endSort() })

    const toggleDone = (task: Task) => {
      const done = task.status !== 'done'
      const patch: TaskPatch = {
        status: done ? 'done' : 'todo',
        completed_at: done ? new Date().toISOString() : null,
      }
      update(task.id, patch)
    }

    const renameTask = (task: Task, title: string) => {
      update(task.id, { title })
    }

    const setSort = (task: Task, n: number) => {
      update(task.id, { sort_order: n })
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
      const patch: TaskPatch = {
        ...periodPatch(task.scale, to),
        ...(isRollover ? { rollover_count: task.rollover_count + 1 } : {}),
        ...(sort !== undefined ? { sort_order: sort } : task.scale === 'day' ? { sort_order: endSort() } : {}),
      }
      const type = isRollover ? 'rollover' : to === null ? 'backlog' : 'edit'
      const log = { id: eventId, from_date: from, to_date: to, from_sort: task.sort_order }
      update(task.id, patch, event(task.id, type, reason, log))
    }

    /** 방금 한 이동을 없던 일로 한다. was = 옮기기 전 모습 */
    const undoMove = (was: Task, patch: TaskPatch, eventId: string | null) => {
      update(was.id, patch, ...(eventId ? [{ do: 'unevent', id: eventId } as const] : []))
    }

    /** 이월 횟수 증가 없이 기간/날짜만 변경 (시트에서 직접 수정할 때) */
    const setPeriod = (task: Task, key: string | null) => {
      const patch: TaskPatch = periodPatch(task.scale, key)
      update(task.id, patch)
    }

    const patchTask = (id: string, patch: TaskPatch) => {
      update(id, patch)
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
      update(task.id, { status: 'dropped' }, event(task.id, 'drop', reason))
    }

    /** 삭제 표시. 되돌릴 시간이 지나면 purgeTask로 완전히 지운다 */
    const deleteTask = (task: Task) => {
      const patch: TaskPatch = { status: 'dropped', deleted_at: new Date().toISOString() }
      update(task.id, patch)
    }

    const undoDelete = (task: Task) => {
      const patch: TaskPatch = { status: task.status, deleted_at: null }
      update(task.id, patch)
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
      void box.push(id, [{ do: 'delete', id }])
    }

    /** 방금 포기한 항목을 원래 상태(날짜 포함) 그대로 되돌림 */
    const undoDrop = (task: Task) => {
      update(task.id, { status: task.status }, event(task.id, 'reopen'))
    }

    const restoreTask = (task: Task) => {
      const patch: TaskPatch = task.scale === 'day' ? { status: 'todo', scheduled_date: today } : { status: 'todo' }
      update(task.id, patch, event(task.id, 'reopen'))
    }

    const checkIn = () => {
      setCheckinDates((prev) => (prev.includes(today) ? prev : [today, ...prev]))
      // 함께 끝낸 할 일이 거절되면 출석도 적지 않는다
      void box.push(`checkin-${today}`, [{ do: 'checkin', date: today }], true)
    }

    /** 반복 규칙을 만들거나 고친다. 앞으로의 항목은 서버가 만들어 실시간으로 내려온다 */
    const saveRepeat = (id: string, title: string, rule: Rule, task: Task | null) => {
      setRepeats((prev) => {
        const next = { id, title, ...rule }
        return prev.some((r) => r.id === id) ? prev.map((r) => (r.id === id ? next : r)) : [...prev, next]
      })
      if (task && !task.repeat_id) patchLocal(task.id, { repeat_id: id })
      // 방금 추가한 할 일이면 먼저 저장되어야 규칙과 이어진다
      void box
        .push(`repeat-${id}`, [{ do: 'repeat', id, title, rule, task: task?.id ?? null }])
        .then((ok) => ok && reload.current())
    }

    const stopRepeat = (id: string, keep: Task | null) => {
      setRepeats((prev) => prev.filter((r) => r.id !== id))
      setTasks((prev) => prev.map((t) => (t.repeat_id === id ? { ...t, repeat_id: null } : t)))
      void box
        .push(`repeat-${id}`, [{ do: 'stop', id, keep: keep?.id ?? null }])
        .then((ok) => ok && reload.current())
    }

    const saveDayStart = (hour: number) => {
      setDayStartHour(hour)
      void box.push('settings', [{ do: 'hour', userId, hour }])
    }

    return {
      addNode,
      addTask,
      toggleDone,
      renameTask,
      setSort,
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
  }, [userId, today, box, patchLocal])

  useEffect(() => {
    if (!seed || seeded.current) return
    seeded.current = true
    SAMPLES.forEach((title, i) => actions.addNode({ title, scale: 'day', key: today, sort_order: i }))
  }, [seed, actions, today])

  const clearError = useCallback(() => setError(''), [])

  return {
    today,
    dayStartHour,
    tasks,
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
