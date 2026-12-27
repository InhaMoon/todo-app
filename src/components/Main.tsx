import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { celebrate, celebrateTask, justTouched } from '../lib/celebrate'
import { addDays, computeStreak, weekStart, weekdayKo } from '../lib/dates'
import { setSound, soundOn } from '../lib/sound'
import { useAppData } from '../hooks/useAppData'
import { SCALE_LABEL, buildTree, computeStats, descendants } from '../lib/tree'
import { RecentDropsContext, UNDO_MS } from '../lib/drops'
import { THEMES, applyTheme, loadTheme } from '../lib/theme'
import type { Task } from '../lib/types'
import TodayView from './TodayView'
import PlanView from './PlanView'
import NodeSheet from './NodeSheet'
import BacklogView from './BacklogView'
import Celebration from './Celebration'
import CleanupModal from './CleanupModal'
import Logo from './Logo'
import StatsView from './StatsView'
import StreakCard from './StreakCard'

interface Ask {
  kind: 'done' | 'drop' | 'delete'
  task: Task
  rest: Task[]
  reason?: string
}

export default function Main({ userId, email }: { userId: string; email: string }) {
  const d = useAppData(userId)
  const [showSettings, setShowSettings] = useState(false)
  const [tab, setTab] = useState<'planner' | 'plan' | 'backlog' | 'stats'>('planner')
  /** 장기계획의 달력에서 고른 날짜. 없으면 오늘 */
  const [startDate, setStartDate] = useState<string | null>(null)
  const [sheetId, setSheetId] = useState<string | null>(null)
  const streak = useMemo(() => computeStreak(d.checkinDates, d.today), [d.checkinDates, d.today])
  const [sound, setSoundState] = useState(soundOn)

  // 방금 포기한 항목은 잠시 원래 자리에 남겨 실행 취소를 보여 준다 (저장은 이미 된 상태)
  const [recent, setRecent] = useState<ReadonlyMap<string, Task>>(() => new Map())
  const forget = useCallback((id: string) => {
    setRecent((prev) => {
      if (!prev.has(id)) return prev
      const next = new Map(prev)
      next.delete(id)
      return next
    })
  }, [])
  const tasks = useMemo(() => {
    if (recent.size === 0 && !d.tasks.some((t) => t.deleted_at)) return d.tasks
    return d.tasks.flatMap((t) => {
      const was = t.status === 'dropped' ? recent.get(t.id) : undefined
      if (was) return [{ ...t, status: was.status }]
      return t.deleted_at ? [] : [t]
    })
  }, [d.tasks, recent])

  const tree = useMemo(() => buildTree(tasks), [tasks])
  const stats = useMemo(() => computeStats(tree), [tree])

  const [theme, setTheme] = useState(loadTheme)
  /** 하위가 남은 채로 완료·포기·삭제하려는 상위 계획 */
  const [ask, setAsk] = useState<Ask | null>(null)

  // actions가 데이터가 바뀔 때마다 새로 만들어지면 모든 행이 다시 그려지므로 최신 값은 ref로 읽는다
  const todayList = useMemo(
    () => d.tasks.filter((t) => t.scale === 'day' && t.scheduled_date === d.today && t.status !== 'dropped'),
    [d.tasks, d.today],
  )
  const todayDone = todayList.filter((t) => t.status === 'done').length
  const latest = useRef({ tree, recent, todayList })
  useEffect(() => {
    latest.current = { tree, recent, todayList }
  }, [tree, recent, todayList])

  /** 방금 완료한 항목들을 축하한다 */
  const cheer = useCallback((list: Task[]) => {
    const day = latest.current.todayList
    const mine = day.filter((t) => t.status !== 'done' && list.some((x) => x.id === t.id)).length
    const n = day.filter((t) => t.status === 'done').length + mine
    celebrateTask(mine ? n : 1, mine ? `오늘 ${n}개` : '')
    const goal = list.findLast((t) => t.scale !== 'day')
    if (goal) {
      const name = goal.scale === 'life' ? '인생 목표' : `${SCALE_LABEL[goal.scale]}간 계획`
      celebrate({ kind: 'finale', title: `${name} 달성!`, count: goal.title.length })
    } else if (mine && n === day.length && n > 1)
      celebrate({ kind: 'finale', title: `오늘 할 일 ${n}개 끝!`, count: n })
  }, [])

  const timers = useRef(new Map<string, number>())
  /** 상위와 함께 포기·삭제한 하위들. 상위를 되돌리면 같이 되돌린다 */
  const together = useRef(new Map<string, string[]>())
  const { dropTask, undoDrop, deleteTask, undoDelete, purgeTask } = d.actions
  const removeAll = useCallback(
    (kind: 'drop' | 'delete', list: Task[], reason?: string) => {
      together.current.set(
        list[0].id,
        list.slice(1).map((t) => t.id),
      )
      for (const t of list) {
        if (kind === 'drop') dropTask(t, reason)
        else deleteTask(t)
        clearTimeout(timers.current.get(t.id))
        timers.current.set(
          t.id,
          window.setTimeout(() => {
            forget(t.id)
            if (kind === 'delete') purgeTask(t.id)
          }, UNDO_MS),
        )
      }
      setRecent((prev) => new Map([...prev, ...list.map((t) => [t.id, t] as const)]))
    },
    [dropTask, deleteTask, purgeTask, forget],
  )

  const actions = useMemo(() => {
    const below = (id: string, openOnly: boolean) => {
      const { tree, recent } = latest.current
      return [...descendants(tree, id)].flatMap((k) => {
        const c = tree.byId.get(k)
        return c && (openOnly ? c.status === 'todo' : c.status !== 'dropped') && !recent.has(k) ? [c] : []
      })
    }
    return {
      ...d.actions,
      toggleDone: (t: Task) => {
        const rest = t.status === 'done' ? [] : below(t.id, true)
        if (rest.length) setAsk({ kind: 'done', task: t, rest })
        else {
          if (t.status !== 'done') cheer([t])
          d.actions.toggleDone(t)
        }
      },
      dropTask: (t: Task, reason?: string) => {
        const rest = below(t.id, true)
        if (rest.length) setAsk({ kind: 'drop', task: t, rest, reason })
        else removeAll('drop', [t], reason)
      },
      deleteTask: (t: Task) => {
        const rest = below(t.id, false)
        if (rest.length) setAsk({ kind: 'delete', task: t, rest })
        else removeAll('delete', [t])
      },
    }
  }, [d.actions, removeAll, cheer])

  const drops = useMemo(
    () => ({
      items: recent,
      undo: (id: string) => {
        for (const k of [id, ...(together.current.get(id) ?? [])]) {
          const t = recent.get(k)
          clearTimeout(timers.current.get(k))
          if (t) (d.tasks.find((x) => x.id === k)?.deleted_at ? undoDelete : undoDrop)(t)
          forget(k)
        }
      },
    }),
    [recent, d.tasks, undoDrop, undoDelete, forget],
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.isComposing) return
      // 입력 중이던 내용이 저장되도록 먼저 포커스를 뺀다
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      if (ask) setAsk(null)
      else if (sheetId) setSheetId(null)
      else setShowSettings(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ask, sheetId])

  const finish = (withKids: boolean) => {
    if (!ask) return
    const rest = withKids ? ask.rest : []
    if (ask.kind !== 'done') removeAll(ask.kind, [ask.task, ...rest], ask.reason)
    else {
      cheer([...rest, ask.task])
      for (const t of [...rest, ask.task]) d.actions.toggleDone(t)
    }
    setAsk(null)
  }

  const verb = ask?.kind === 'drop' ? '포기' : ask?.kind === 'delete' ? '삭제' : '완료'

  const openNode = useCallback((t: { id: string }) => setSheetId(t.id), [])

  const openDay = useCallback((date: string) => {
    setStartDate(date)
    setTab('planner')
  }, [])

  const backlog = useMemo(
    () => tasks.filter((t) => t.scale === 'day' && t.status === 'todo' && !t.scheduled_date),
    [tasks],
  )
  const overdue = useMemo(
    () =>
      d.tasks.filter((t) => t.scale === 'day' && t.status === 'todo' && t.scheduled_date && t.scheduled_date < d.today),
    [d.tasks, d.today],
  )
  /** 지난 할 일을 모두 정리한 날짜. 정리한 뒤에는 그날 다시 막지 않는다 */
  const [cleaned, setCleaned] = useState<string | null>(null)
  if (d.fresh && overdue.length === 0 && cleaned !== d.today) setCleaned(d.today)

  // 출석: 지난 할 일을 모두 정리했고 오늘 할 일을 하나 이상 완료했을 때 (서버도 같은 기준으로 기록한다)
  const earned = d.fresh && !streak.checkedToday && overdue.length === 0 && todayDone > 0
  const { checkIn } = d.actions
  const progress = `${todayDone}/${overdue.length}`
  const counted = useRef(progress)
  useEffect(() => {
    // 여기서 방금 완료하거나 정리했을 때만 적는다. 다른 기기에서 한 일은 서버가 적는다
    const changed = counted.current !== progress
    counted.current = progress
    if (!earned || !changed || !justTouched()) return
    const next = computeStreak([d.today, ...d.checkinDates], d.today)
    const on = new Set([d.today, ...d.checkinDates])
    checkIn()
    celebrate({
      kind: 'attend',
      streak: next.streak,
      shield: next.shields > streak.shields,
      week: Array.from({ length: 7 }, (_, i) => addDays(weekStart(d.today), i)).map((x) => ({
        on: on.has(x),
        today: x === d.today,
        label: weekdayKo(x),
      })),
    })
  }, [earned, progress, checkIn, d.checkinDates, d.today, streak.shields])

  return (
    <RecentDropsContext value={drops}>
      <div className="flex h-dvh w-full flex-col bg-paper text-ink">
        <header className="order-[-2] flex items-center gap-1 border-b border-line px-2 py-2 md:gap-3 md:px-3">
          <div className="hidden flex-1 md:block" />
          <div className="flex min-w-0 flex-1 items-center justify-between gap-2 md:gap-4">
            <Logo />
            <StreakCard
              streak={streak}
              checkinDates={d.checkinDates}
              today={d.today}
              done={todayDone}
              total={todayList.length}
              overdue={overdue.length}
              onClean={() => setCleaned(null)}
            />
          </div>
          <div className="flex justify-end md:flex-1">
            <button
              onClick={() => setShowSettings(true)}
              className="shrink-0 rounded-lg px-1.5 py-1.5 text-sm text-sub hover:bg-card hover:text-ink md:px-2"
            >
              설정
            </button>
          </div>
        </header>

        {import.meta.env.DEV && (
          <div className="flex flex-wrap items-center gap-2 border-b border-dashed border-line px-3 py-1.5 text-xs text-sub">
            <span>
              DEBUG 날짜: {d.today} ({d.dayOffset >= 0 ? '+' : ''}
              {d.dayOffset}일)
            </span>
            <button
              onClick={() => d.setDayOffset(d.dayOffset - 1)}
              className="rounded bg-card border border-line px-2 py-0.5 hover:bg-line"
            >
              ◀ 하루 전
            </button>
            <button
              onClick={() => d.setDayOffset(d.dayOffset + 1)}
              className="rounded bg-card border border-line px-2 py-0.5 hover:bg-line"
            >
              하루 후 ▶
            </button>
            <button
              onClick={() => d.setDayOffset(0)}
              className="rounded bg-card border border-line px-2 py-0.5 hover:bg-line"
            >
              오늘로
            </button>
          </div>
        )}

        {showSettings && (
          <div
            className="fixed inset-0 z-30 flex items-center justify-center bg-black/40 p-4"
            onClick={() => setShowSettings(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm space-y-4 rounded-2xl bg-card p-5 text-sm shadow-xl"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold">설정</h2>
                <button onClick={() => setShowSettings(false)} className="rounded-lg px-2 py-1 text-sub hover:bg-paper">
                  닫기
                </button>
              </div>
              <div className="text-sub">{email}</div>
              <label className="flex items-center justify-between gap-2">
                하루 시작 시각
                <select
                  value={d.dayStartHour}
                  onChange={(e) => d.actions.saveDayStart(Number(e.target.value))}
                  className="rounded border border-line bg-paper px-2 py-1.5"
                >
                  {Array.from({ length: 24 }, (_, h) => (
                    <option key={h} value={h}>
                      {String(h).padStart(2, '0')}:00
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center justify-between gap-2">
                효과음
                <input
                  type="checkbox"
                  checked={sound}
                  onChange={(e) => {
                    setSound(e.target.checked)
                    setSoundState(e.target.checked)
                  }}
                  className="h-5 w-5 accent-accent"
                />
              </label>
              <div className="space-y-2">
                <p>테마</p>
                <div className="grid grid-cols-5 gap-1.5">
                  {THEMES.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => {
                        applyTheme(t.id)
                        setTheme(t.id)
                      }}
                      aria-pressed={theme === t.id}
                      className={`rounded-xl border-2 p-1.5 text-xs ${
                        theme === t.id ? 'border-accent font-bold' : 'border-line text-sub hover:text-ink'
                      }`}
                    >
                      <span
                        className="mb-1 flex h-9 items-center justify-center gap-1 rounded-lg border border-line"
                        style={{ background: t.swatch[0] }}
                      >
                        <span className="h-3 w-3 rounded-full" style={{ background: t.swatch[1] }} />
                        <span className="h-3 w-3 rounded-full" style={{ background: t.swatch[2] }} />
                      </span>
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
              <button onClick={() => void supabase.auth.signOut()} className="text-danger">
                로그아웃
              </button>
            </div>
          </div>
        )}

        {d.error && (
          <div className="flex items-center justify-between bg-warn/10 px-4 py-2 text-sm text-warn">
            <span>{d.error}</span>
            <button onClick={d.clearError}>닫기</button>
          </div>
        )}

        {!d.ready ? (
          <div className="flex flex-1 gap-3 overflow-hidden p-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-full flex-1 animate-pulse rounded-2xl bg-line/60" />
            ))}
          </div>
        ) : tab === 'planner' ? (
          <TodayView
            tasks={tasks}
            events={d.events}
            tree={tree}
            stats={stats}
            today={d.today}
            start={startDate ?? d.today}
            actions={actions}
            onOpen={openNode}
          />
        ) : (
          <div className="flex min-h-0 w-full flex-1 flex-col">
            {tab === 'plan' ? (
              <PlanView
                tasks={tasks}
                tree={tree}
                stats={stats}
                today={d.today}
                actions={actions}
                onOpen={openNode}
                onDay={openDay}
              />
            ) : tab === 'stats' ? (
              <StatsView tasks={tasks} checkinDates={d.checkinDates} today={d.today} />
            ) : (
              <BacklogView
                tasks={backlog}
                repeats={d.repeats}
                tree={tree}
                today={d.today}
                actions={actions}
                onOpen={openNode}
              />
            )}
          </div>
        )}

        <nav className="flex border-t border-line bg-card pb-[env(safe-area-inset-bottom)] md:order-[-1] md:justify-center md:gap-2 md:border-b md:border-t-0 md:px-3 md:pb-0">
          {(
            [
              ['planner', '일일계획'],
              ['plan', '장기계획'],
              ['backlog', `대기 ${backlog.filter((t) => !recent.has(t.id)).length}`],
              ['stats', '통계'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => {
                setStartDate(null)
                setTab(k)
              }}
              className={`flex-1 py-3 text-sm font-medium transition-colors md:flex-none md:px-6 md:py-2 ${
                tab === k ? 'text-accent' : 'text-sub hover:text-ink'
              }`}
            >
              {label}
              {tab === k && <span className="mx-auto mt-1 block h-0.5 w-8 rounded bg-accent" />}
            </button>
          ))}
        </nav>

        {sheetId && (
          <NodeSheet
            taskId={sheetId}
            tasks={tasks}
            repeats={d.repeats}
            tree={tree}
            stats={stats}
            today={d.today}
            actions={actions}
            onOpen={openNode}
            onClose={() => setSheetId(null)}
          />
        )}

        {ask && (
          <div
            className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4"
            onClick={() => setAsk(null)}
          >
            <div
              role="dialog"
              aria-label={`하위 계획 ${verb} 확인`}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm space-y-3 rounded-2xl bg-card p-5 shadow-xl"
            >
              <p className="font-bold">
                하위 계획 {ask.rest.length}개도 {verb}할까요?
              </p>
              <p className="truncate text-sm text-sub">{ask.rest.map((t) => t.title).join(', ')}</p>
              <div className="flex gap-2 text-sm">
                <button
                  onClick={() => finish(true)}
                  className="flex-1 rounded-lg bg-accent py-2.5 font-semibold text-on-accent hover:bg-accent-hover"
                >
                  모두 {verb}
                </button>
                <button
                  onClick={() => finish(false)}
                  className="flex-1 rounded-lg border border-line py-2.5 hover:bg-paper"
                >
                  이것만 {verb}
                </button>
                <button onClick={() => setAsk(null)} className="rounded-lg px-3 py-2.5 text-sub hover:bg-paper">
                  취소
                </button>
              </div>
            </div>
          </div>
        )}

        {d.fresh && overdue.length > 0 && cleaned !== d.today && (
          <CleanupModal
            key={d.today}
            items={overdue}
            todayList={todayList}
            today={d.today}
            streak={streak.streak}
            actions={actions}
          />
        )}
        <Celebration />
      </div>
    </RecentDropsContext>
  )
}
