import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { logicalToday } from '../lib/dates'
import type { Task } from '../lib/types'

export function useAppData() {
  const [dayStartHour, setDayStartHour] = useState(2)
  const [now, setNow] = useState(() => new Date())
  const [rawOffset, setRawOffset] = useState(() => {
    try {
      return Number(localStorage.getItem('debugDayOffset') ?? 0) || 0
    } catch {
      return 0
    }
  })
  const [droppedTasks, setDroppedTasks] = useState<Task[]>([])
  const [backlog, setBacklog] = useState<Task[]>([])
  const [todayTasks, setTodayTasks] = useState<Task[]>([])
  const [overdue, setOverdue] = useState<Task[]>([])
  const [checkinDates, setCheckinDates] = useState<string[]>([])
  const [loadedFor, setLoadedFor] = useState('')
  const [error, setError] = useState('')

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

  const reload = useCallback(async () => {
    const [y, m, d] = today.split('-').map(Number)
    const dayStart = new Date(y, m - 1, d, dayStartHour).toISOString()
    const dayEnd = new Date(y, m - 1, d + 1, dayStartHour).toISOString()
    const [s, t, o, c, dr, bl] = await Promise.all([
      supabase.from('user_settings').select('day_start_hour').maybeSingle(),
      supabase
        .from('tasks')
        .select('*')
        .eq('scheduled_date', today)
        .neq('status', 'dropped')
        .order('created_at'),
      supabase
        .from('tasks')
        .select('*')
        .eq('status', 'todo')
        .lt('scheduled_date', today)
        .order('scheduled_date')
        .order('created_at'),
      supabase.from('checkins').select('date').order('date', { ascending: false }).limit(400),
      supabase
        .from('tasks')
        .select('*')
        .eq('status', 'dropped')
        .gte('updated_at', dayStart)
        .lt('updated_at', dayEnd)
        .order('updated_at'),
      supabase
        .from('tasks')
        .select('*')
        .eq('status', 'todo')
        .is('scheduled_date', null)
        .is('target_week', null)
        .is('target_month', null)
        .order('created_at'),
    ])
    const err = s.error ?? t.error ?? o.error ?? c.error ?? dr.error ?? bl.error
    if (err) {
      setError(err.message)
      return
    }
    setError('')
    if (s.data) setDayStartHour(s.data.day_start_hour as number)
    setTodayTasks((t.data ?? []) as Task[])
    setOverdue((o.data ?? []) as Task[])
    setDroppedTasks((dr.data ?? []) as Task[])
    setBacklog((bl.data ?? []) as Task[])
    setCheckinDates((c.data ?? []).map((r) => r.date as string))
    setLoadedFor(today)
  }, [today, dayStartHour])

  useEffect(() => {
    const id = setTimeout(() => void reload(), 0)
    return () => clearTimeout(id)
  }, [reload])

  useEffect(() => {
    const ch = supabase
      .channel('app-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, () => void reload())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'checkins' }, () => void reload())
      .subscribe()
    return () => {
      void supabase.removeChannel(ch)
    }
  }, [reload])

  useEffect(() => {
    const tick = () => setNow(new Date())
    const id = setInterval(tick, 60_000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])

  return { today, dayStartHour, todayTasks, droppedTasks, backlog, dayOffset, setDayOffset, overdue, checkinDates, ready: loadedFor === today, error, reload }
}
