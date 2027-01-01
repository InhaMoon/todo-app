import { useCallback, useEffect, useMemo, useRef, useState, type ComponentPropsWithoutRef } from 'react'
import { celebrate, celebrateTask, justTouched } from '../lib/celebrate'
import { say } from '../lib/announce'
import { addDays, computeStreak, daysBetween, monthDay, relativeShort, weekStart, weekdayKo } from '../lib/dates'
import { useAppData, type Actions, type NewNode } from '../hooks/useAppData'
import { useDialog } from '../hooks/useDialog'
import { useTabDrag } from '../hooks/useTabDrag'
import { SCALE_LABEL, buildTree, computeStats, descendants } from '../lib/tree'
import { STAR_MAX, isStar, kidsOnDay, pickStars } from '../lib/star'
import { RecentDropsContext, UNDO_MS, type RecentMove } from '../lib/drops'
import { apiWeekSeen, type TaskPatch } from '../lib/actions'
import { taskPeriod } from '../lib/tree'
import { weekSummary } from '../lib/record'
import type { Task } from '../lib/types'
import TodayView from './TodayView'
import PlanView from './PlanView'
import NodeSheet from './NodeSheet'
import BacklogView from './BacklogView'
import Celebration from './Celebration'
import CleanupModal from './CleanupModal'
import Guide from './Guide'
import Live from './Live'
import Logo from './Logo'
import Settings from './Settings'
import AttendCard from './AttendCard'
import { IconX } from './Icons'
import StatsView from './StatsView'
import StreakCard from './StreakCard'
import WeekCard from './WeekCard'

/** 포커스를 가두는 창 */
function DialogBox({ className, ...rest }: ComponentPropsWithoutRef<'div'>) {
  const box = useDialog<HTMLDivElement>()
  return <div ref={box} tabIndex={-1} role="dialog" className={`outline-none ${className ?? ''}`} {...rest} />
}

const TABS = ['planner', 'plan', 'backlog'] as const
type Tab = (typeof TABS)[number]

interface Ask {
  kind: 'done' | 'drop' | 'delete'
  task: Task
  rest: Task[]
  reason?: string
}

export default function Main({ userId, email }: { userId: string; email: string }) {
  const d = useAppData(userId)
  const [showSettings, setShowSettings] = useState(false)
  const [showGuide, setShowGuide] = useState(false)
  const [showStats, setShowStats] = useState(false)
  /** 처음 온 사람에게 저절로 열린 사용법을 닫았는지 */
  const [greeted, setGreeted] = useState(false)
  const [tab, setTab] = useState<Tab>('planner')
  /** 장기계획의 달력에서 고른 날짜. 없으면 오늘 */
  const [startDate, setStartDate] = useState<string | null>(null)
  const [sheetId, setSheetId] = useState<string | null>(null)
  const streak = useMemo(() => computeStreak(d.checkinDates, d.today), [d.checkinDates, d.today])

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
  /** 방금 날짜를 옮긴 할 일. 원래 자리에 잠시 실행 취소를 보여 준다 */
  const [moves, setMoves] = useState<ReadonlyMap<string, RecentMove>>(() => new Map())
  const moveTimers = useRef(new Map<string, number>())
  const forgetMove = useCallback((id: string) => {
    clearTimeout(moveTimers.current.get(id))
    setMoves((prev) => {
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

  /** 하위가 남은 채로 완료·포기·삭제하려는 상위 계획 */
  const [ask, setAsk] = useState<Ask | null>(null)

  // actions가 데이터가 바뀔 때마다 새로 만들어지면 모든 행이 다시 그려지므로 최신 값은 ref로 읽는다
  const todayList = useMemo(
    () => d.tasks.filter((t) => t.scale === 'day' && t.scheduled_date === d.today && t.status !== 'dropped'),
    [d.tasks, d.today],
  )
  const picks = useMemo(() => pickStars(todayList), [todayList])
  const todayDone = todayList.filter((t) => t.status === 'done').length
  const { today } = d
  const latest = useRef({ tree, recent, todayList })
  /** 방금 옮겨서 아직 tree 에 반영되지 않은 날짜 */
  const moved = useRef(new Map<string, string | null>())
  useEffect(() => {
    moved.current.clear()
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
      celebrate({ kind: 'finale', what: 'goal', title: `${name} 달성!`, count: goal.title.length })
    } else if (mine && n === day.length && n > 1)
      celebrate({ kind: 'finale', what: 'day', title: `오늘 할 일 ${n}개 끝!`, count: n })
    else {
      const stars = pickStars(day).list
      const before = stars.filter((t) => t.status === 'done').length
      const now = stars.filter((t) => t.status !== 'done' && list.some((x) => x.id === t.id)).length
      // 별이 3개보다 많아도 3개째를 끝내는 순간에 축하한다
      if (before < STAR_MAX && before + now >= STAR_MAX)
        celebrate({ kind: 'finale', what: 'top', title: 'Top 3 완료!', count: n })
    }
  }, [])

  const timers = useRef(new Map<string, number>())
  /** 상위와 함께 포기·삭제한 하위들. 상위를 되돌리면 같이 되돌린다 */
  const together = useRef(new Map<string, string[]>())
  const { dropTask, undoDrop, deleteTask, undoDelete, purgeTask, undoMove, patchTask } = d.actions
  const removeAll = useCallback(
    (kind: 'drop' | 'delete', list: Task[], reason?: string) => {
      together.current.set(
        list[0].id,
        list.slice(1).map((t) => t.id),
      )
      for (const t of list) {
        say(t.title, kind === 'drop' ? '포기함' : '삭제함')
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
    /** 날짜가 바뀐 할 일을 10초 동안 되돌릴 수 있게 적어 둔다 */
    const remember = (t: Task, to: string | null, eventId: string | null) => {
      const { tree } = latest.current
      const was = tree.byId.get(t.id)
      if (!was || was.scale !== 'day' || was.scheduled_date === to) return
      const links = new Map([...tree.byId.values()].map((x) => [x.id, x.after_id]))
      setMoves((prev) => new Map(prev).set(t.id, { was, links, eventId }))
      clearTimeout(moveTimers.current.get(t.id))
      moveTimers.current.set(
        t.id,
        window.setTimeout(() => forgetMove(t.id), UNDO_MS),
      )
    }
    /** 끝내지 않은 할 일을 지난 날짜에 놓으면 그날 출석이 막힌다 */
    const tooEarly = (t: Task, to: string | null) =>
      t.scale === 'day' && t.status === 'todo' && !!to && to < today && to !== t.scheduled_date
    const below = (id: string, openOnly: boolean) => {
      const { tree, recent } = latest.current
      return [...descendants(tree, id)].flatMap((k) => {
        const c = tree.byId.get(k)
        return c && (openOnly ? c.status === 'todo' : c.status !== 'dropped') && !recent.has(k) ? [c] : []
      })
    }
    /** 별이 붙은 상위 아래로, 같은 날에 새로 들어온 하위에도 별을 붙인다 */
    const join = (id: string, parentId: string | null | undefined, date: string | null) => {
      const { tree } = latest.current
      const t = tree.byId.get(id)
      const up = parentId ? tree.byId.get(parentId) : undefined
      if (t?.scale === 'day' && date && up && isStar(up) && up.scheduled_date === date)
        d.actions.setStar(t, true, date, kidsOnDay(tree, id, date))
    }
    const dateOf = (id: string) =>
      moved.current.has(id)
        ? (moved.current.get(id) ?? null)
        : (latest.current.tree.byId.get(id)?.scheduled_date ?? null)
    const moveTask: Actions['moveTask'] = (t, to, reason, sort, eventId = crypto.randomUUID()) => {
      if (tooEarly(t, to)) return
      remember(t, to, eventId)
      const near = to && t.scale === 'day' && Math.abs(daysBetween(today, to)) <= 1
      const where = t.scale !== 'day' ? '' : !to ? '대기로 ' : `${near ? relativeShort(to, today) : monthDay(to)}로 `
      say(t.title, `${where}옮김`)
      d.actions.moveTask(t, to, reason, sort, eventId)
      moved.current.set(t.id, to)
      join(t.id, t.parent_id, to)
    }
    /** 주간 이상의 목표는 그 안에 든 같은 기간의 하위 목표와 함께 옮긴다 */
    const inner = (t: Task): Task[] =>
      t.scale === 'day'
        ? []
        : (latest.current.tree.children.get(t.id) ?? []).flatMap((k) =>
            k.scale === t.scale && taskPeriod(k) === taskPeriod(t) && k.status === 'todo' ? [k, ...inner(k)] : [],
          )
    const moveAll: Actions['moveTask'] = (t, to, ...rest) => {
      const kids = inner(t)
      moveTask(t, to, ...rest)
      for (const k of kids) moveTask(k, to)
    }
    return {
      ...d.actions,
      moveTask: moveAll,
      moveMany: (list: Task[], to: string | null) => {
        const carried = new Set(list.flatMap((t) => inner(t).map((k) => k.id)))
        for (const t of list) if (!carried.has(t.id)) moveAll(t, to)
      },
      setPeriod: (t: Task, key: string | null) => {
        if (tooEarly(t, key)) return
        for (const k of inner(t)) d.actions.setPeriod(k, key)
        d.actions.setPeriod(t, key)
        remember(t, key, null)
        join(t.id, t.parent_id, key)
      },
      patchTask: (id: string, patch: TaskPatch) => {
        d.actions.patchTask(id, patch)
        if (patch.parent_id) join(id, patch.parent_id, dateOf(id))
      },
      // 별은 같은 날의 하위까지 함께 붙이고 뗀다
      setStar: (t: Task, on: boolean, date = t.scheduled_date) =>
        d.actions.setStar(t, on, date, kidsOnDay(latest.current.tree, t.id, date)),
      addTask: (title: string, date: string | null) => {
        say(title, '추가함')
        d.actions.addTask(title, date)
      },
      addNode: (p: NewNode) => {
        say(p.title, '추가함')
        const up = p.parent_id ? latest.current.tree.byId.get(p.parent_id) : undefined
        d.actions.addNode(up && isStar(up) && p.key === up.scheduled_date ? { ...p, star_on: p.key } : p)
      },
      toggleDone: (t: Task) => {
        const rest = t.status === 'done' ? [] : below(t.id, true)
        if (rest.length) setAsk({ kind: 'done', task: t, rest })
        else {
          if (t.status !== 'done') cheer([t])
          say(t.title, t.status === 'done' ? '완료 취소함' : '완료함')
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
  }, [d.actions, today, removeAll, cheer, forgetMove])

  const drops = useMemo(() => {
    const undoAll = (ids: string[]) => {
      for (const k of ids) {
        const t = recent.get(k)
        clearTimeout(timers.current.get(k))
        if (t) (d.tasks.find((x) => x.id === k)?.deleted_at ? undoDelete : undoDrop)(t)
        forget(k)
      }
    }
    return {
      items: recent,
      undo: (id: string) => undoAll([id, ...(together.current.get(id) ?? [])]),
      undoAll,
      moves,
      undoMove: (id: string) => {
        const m = moves.get(id)
        forgetMove(id)
        if (!m) return
        const { was, links } = m
        const now = new Map(d.tasks.map((t) => [t.id, t]))
        // 그사이 지워진 할 일로는 다시 잇지 않는다
        const alive = (k: string | null) => (k && now.has(k) ? k : null)
        undoMove(
          was,
          {
            scheduled_date: was.scheduled_date,
            sort_order: was.sort_order,
            rollover_count: was.rollover_count,
            star_on: was.star_on,
            parent_id: alive(was.parent_id),
            after_id: alive(was.after_id),
          },
          m.eventId,
        )
        // 빠지거나 끼어들면서 바뀐 앞뒤 연결도 되돌린다
        for (const t of d.tasks) {
          const before = links.get(t.id)
          if (t.id === id || before === undefined || before === t.after_id) continue
          if (before === id || t.after_id === id) patchTask(t.id, { after_id: alive(before) })
        }
      },
    }
  }, [recent, moves, d.tasks, undoDrop, undoDelete, undoMove, patchTask, forget, forgetMove])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.isComposing) return
      // 입력 중이던 내용이 저장되도록 먼저 포커스를 뺀다
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      if (ask) setAsk(null)
      else if (sheetId) setSheetId(null)
      else {
        setShowSettings(false)
        setShowGuide(false)
        setGreeted(true)
        setShowStats(false)
      }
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
      for (const t of [ask.task, ...rest]) say(t.title, '완료함')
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
  const openTab = useCallback((k: Tab) => {
    setStartDate(null)
    setTab(k)
  }, [])
  const openPlan = useCallback(() => openTab('plan'), [openTab])
  const openGuide = useCallback(() => setShowGuide(true), [])
  const { from, over, target } = useTabDrag(tab, openTab)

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
  /** 마지막 것까지 정리한 뒤에도 되돌릴 수 있는 동안은 정리 창을 열어 둔다 */
  const [holding, setHolding] = useState(false)
  const tidying = d.fresh && (holding || (overdue.length > 0 && cleaned !== d.today))

  /** 일요일에 처음 열면 지난주 요약을 한 번 보여 준다. 지난 할 일 정리가 먼저다 */
  const [weekCard, setWeekCard] = useState<string | null>(null)
  const askedWeek = useRef('')
  const lastWeek =
    d.fresh &&
    cleaned === today &&
    weekStart(today) === today &&
    weekSummary(d.tasks, d.checkinDates, addDays(today, -7)).done
      ? addDays(today, -7)
      : null
  useEffect(() => {
    if (!lastWeek || askedWeek.current === lastWeek) return
    askedWeek.current = lastWeek
    apiWeekSeen(userId, today).then(
      (yes) => yes && setWeekCard(lastWeek),
      () => {},
    )
  }, [lastWeek, today, userId])

  // 출석: 지난 할 일을 모두 정리하고, Top 3를 고르고, 오늘 할 일을 하나 이상 완료했을 때 (서버도 같은 기준으로 기록한다)
  const earned = d.fresh && !streak.checkedToday && overdue.length === 0 && picks.decided && todayDone > 0
  const { checkIn } = d.actions
  const progress = `${todayDone}/${overdue.length}/${picks.decided}`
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

  const view = (k: Tab) =>
    k === 'planner' ? (
      <TodayView
        tasks={tasks}
        tree={tree}
        stats={stats}
        today={d.today}
        start={startDate ?? d.today}
        actions={actions}
        onOpen={openNode}
        onPlan={openPlan}
        onGuide={openGuide}
      />
    ) : k === 'plan' ? (
      <PlanView
        tasks={tasks}
        tree={tree}
        stats={stats}
        today={d.today}
        actions={actions}
        onOpen={openNode}
        onDay={openDay}
        carrying={from !== null}
      />
    ) : (
      <BacklogView
        tasks={backlog}
        repeats={d.repeats}
        tree={tree}
        today={d.today}
        actions={actions}
        onOpen={openNode}
      />
    )

  return (
    <RecentDropsContext value={drops}>
      <div className="flex h-dvh w-full flex-col bg-paper pb-[env(safe-area-inset-bottom)] text-ink">
        <header className="flex items-center gap-1 border-b border-line px-2 py-2 md:gap-3 md:px-3">
          <div className="hidden flex-1 lg:block" />
          <div className="flex min-w-0 flex-1 items-center justify-between gap-2 md:gap-4 lg:min-w-1/3 lg:flex-none">
            <Logo />
            <StreakCard
              streak={streak}
              checkinDates={d.checkinDates}
              today={d.today}
              onOpen={() => setShowStats(true)}
            />
          </div>
          <div className="flex justify-end lg:flex-1">
            <button
              onClick={() => setShowSettings(true)}
              className="shrink-0 rounded-lg px-1.5 py-1.5 text-sm text-sub hover:bg-card hover:text-ink md:px-2"
            >
              설정
            </button>
          </div>
        </header>

        <nav className="flex shrink-0 border-b border-line bg-card md:justify-center md:gap-2 md:px-3">
          {(
            [
              ['planner', '일일계획'],
              ['plan', '장기계획'],
              ['backlog', `대기 ${backlog.filter((t) => !recent.has(t.id)).length}`],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => openTab(k)}
              aria-current={tab === k ? 'page' : undefined}
              {...target(k)}
              className={`flex-1 py-2 text-sm font-medium transition-colors md:flex-none md:px-6 ${
                over === k ? 'bg-accent/15' : ''
              } ${tab === k ? 'text-accent' : 'text-sub hover:text-ink'}`}
            >
              {label}
              <span className={`mx-auto mt-1 block h-0.5 w-8 rounded ${tab === k ? 'bg-accent' : ''}`} />
            </button>
          ))}
        </nav>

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
          <Settings
            email={email}
            dayStartHour={d.dayStartHour}
            onDayStart={d.actions.saveDayStart}
            onGuide={() => {
              setShowSettings(false)
              setShowGuide(true)
            }}
            onClose={() => setShowSettings(false)}
          />
        )}
        {showStats && (
          <div
            className="fixed inset-0 z-30 flex items-center justify-center bg-black/40 min-[560px]:p-4"
            onClick={() => setShowStats(false)}
          >
            <DialogBox
              aria-label="통계"
              onClick={(e) => e.stopPropagation()}
              className="flex h-dvh w-full max-w-2xl flex-col bg-paper shadow-xl min-[560px]:h-[90dvh] min-[560px]:rounded-2xl"
            >
              <div className="flex items-center justify-between border-b border-line px-4 py-2">
                <h2 className="text-base font-bold">통계</h2>
                <button
                  onClick={() => setShowStats(false)}
                  aria-label="닫기"
                  className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-card"
                >
                  <IconX className="h-5 w-5" />
                </button>
              </div>
              <StatsView tasks={tasks} checkinDates={d.checkinDates} today={d.today}>
                <AttendCard
                  attended={streak.checkedToday}
                  shields={streak.shields}
                  done={todayDone}
                  total={todayList.length}
                  overdue={overdue.length}
                  picked={picks.list.length}
                  decided={picks.decided}
                  onClean={() => {
                    setShowStats(false)
                    setCleaned(null)
                  }}
                />
              </StatsView>
            </DialogBox>
          </div>
        )}
        {(showGuide || (d.newcomer && !greeted)) && (
          <Guide
            first={d.newcomer && !greeted}
            onClose={() => {
              setShowGuide(false)
              setGreeted(true)
            }}
          />
        )}

        {d.error && (
          <div role="alert" className="flex items-center justify-between bg-warn/10 px-4 py-2 text-sm text-warn">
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
        ) : (
          <main className="relative flex min-h-0 flex-1 flex-col">
            {TABS.filter((k) => k === tab || k === from).map((k) => (
              // 끌기 시작한 화면이 사라지면 끌기가 끊기므로, 놓을 때까지 안 보이게 남겨 둔다
              <div
                key={k}
                data-parked={k === tab ? undefined : ''}
                className={
                  k === tab
                    ? 'flex min-h-0 w-full flex-1 flex-col'
                    : 'pointer-events-none invisible absolute inset-0 flex flex-col'
                }
              >
                {view(k)}
              </div>
            ))}
          </main>
        )}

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
            <DialogBox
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
            </DialogBox>
          </div>
        )}

        {tidying && (
          <CleanupModal
            key={d.today}
            items={overdue}
            todayList={todayList}
            tree={tree}
            today={d.today}
            streak={streak.streak}
            actions={actions}
            onSkip={(list) => list.forEach((t) => removeAll('drop', [t]))}
            onHold={setHolding}
            onUndo={() => setCleaned(null)}
          />
        )}
        {weekCard && !tidying && (
          <WeekCard
            recs={tasks}
            checkinDates={d.checkinDates}
            week={weekCard}
            today={d.today}
            onClose={() => setWeekCard(null)}
          />
        )}
        <Celebration />
        <Live />
      </div>
    </RecentDropsContext>
  )
}
