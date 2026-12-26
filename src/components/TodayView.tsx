import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Actions } from '../hooks/useAppData'
import { addDays, dateRange, relativeShort, weekdayKo } from '../lib/dates'
import { movePath, type ColNode, type Ghost } from '../lib/column'
import type { Stat, Tree } from '../lib/tree'
import type { Task, TaskEvent } from '../lib/types'
import DayColumn from './DayColumn'
import GoalsStrip from './GoalsStrip'
import RolloverArrows, { type RolloverLink } from './RolloverArrows'
import { IconChevronLeft, IconChevronRight } from './Icons'

const EMPTY_TASKS: Task[] = []
const EMPTY_GHOSTS: Ghost[] = []

interface Props {
  tasks: Task[]
  events: TaskEvent[]
  tree: Tree
  stats: Map<string, Stat>
  today: string
  actions: Actions
  onOpen: (t: Task) => void
}

function Ring({ pct, active }: { pct: number; active: boolean }) {
  const R = 11
  const C = 2 * Math.PI * R
  return (
    <svg viewBox="0 0 28 28" className="h-7 w-7 shrink-0 -rotate-90">
      <circle cx="14" cy="14" r={R} fill="none" strokeWidth="3" className="stroke-line" />
      <circle
        cx="14"
        cy="14"
        r={R}
        fill="none"
        strokeWidth="3"
        strokeLinecap="round"
        className={active ? 'stroke-accent' : 'stroke-sub'}
        strokeDasharray={C}
        strokeDashoffset={C * (1 - pct)}
      />
    </svg>
  )
}

/** 날짜별 칼럼을 좌우로 넘기는 플래너 */
export default function TodayView({ tasks, events, tree, stats, today, actions, onOpen }: Props) {
  const days = useMemo(() => dateRange(addDays(today, -14), addDays(today, 14)), [today])

  const dayTasks = useMemo(() => tasks.filter((t) => t.scale === 'day'), [tasks])
  const byDate = useMemo(() => {
    const m = new Map<string, Task[]>()
    for (const t of dayTasks) {
      if (!t.scheduled_date) continue
      const a = m.get(t.scheduled_date)
      if (a) a.push(t)
      else m.set(t.scheduled_date, [t])
    }
    return m
  }, [dayTasks])
  const byId = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks])

  // 이동 이력: 출발 칸에 남는 흔적과, 흔적 → 다음 위치 화살표
  const { ghostsByDate, links } = useMemo(() => {
    const byTask = new Map<string, TaskEvent[]>()
    for (const e of events) {
      const a = byTask.get(e.task_id)
      if (a) a.push(e)
      else byTask.set(e.task_id, [e])
    }
    const g = new Map<string, Ghost[]>()
    const out: RolloverLink[] = []
    for (const [id, evs] of byTask) {
      const t = byId.get(id)
      if (!t || t.scale !== 'day' || t.status === 'dropped') continue
      for (const p of movePath(evs, t.scheduled_date)) {
        const arr = g.get(p.from) ?? []
        arr.push({ task: t, to: p.to, sort: p.sort })
        g.set(p.from, arr)
        out.push({ key: `${id}|${p.from}|${p.to}`, id, from: p.from, to: p.to })
      }
    }
    return { ghostsByDate: g, links: out }
  }, [events, byId])

  const wrap = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const strip = useRef<HTMLDivElement>(null)
  const raf = useRef(0)
  const [focus, setFocus] = useState(today)

  const scrollToDate = useCallback((date: string, smooth: boolean) => {
    const box = scroller.current
    const el = box?.querySelector<HTMLElement>(`[data-date="${date}"]`)
    if (!box || !el) return
    box.scrollTo({
      left: el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2,
      behavior: smooth ? 'smooth' : 'auto',
    })
  }, [])

  useLayoutEffect(() => {
    scrollToDate(today, false)
  }, [today, scrollToDate])

  const onScroll = useCallback(() => {
    cancelAnimationFrame(raf.current)
    raf.current = requestAnimationFrame(() => {
      const box = scroller.current
      if (!box) return
      const mid = box.scrollLeft + box.clientWidth / 2
      let best = ''
      let bestD = Infinity
      for (const child of Array.from(box.children) as HTMLElement[]) {
        const d = Math.abs(child.offsetLeft + child.offsetWidth / 2 - mid)
        if (d < bestD) {
          bestD = d
          best = child.dataset.date ?? ''
        }
      }
      if (best) setFocus(best)
    })
  }, [])

  useEffect(() => {
    strip.current
      ?.querySelector(`[data-chip="${focus}"]`)
      ?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })
  }, [focus])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return
      if (e.key === 'ArrowLeft') scrollToDate(addDays(focus, -1), true)
      if (e.key === 'ArrowRight') scrollToDate(addDays(focus, 1), true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [focus, scrollToDate])

  const onReorder = useCallback(
    (id: string, date: string, order: ColNode[]) => {
      order.forEach((n, i) => {
        if (n.ghost) {
          if (n.ghost.sort !== i) actions.setGhostSort(n.task, date, i)
        } else if (n.id === id && n.task.scheduled_date !== date) actions.moveTask(n.task, date, undefined, i)
        else if (n.task.sort_order !== i) actions.setSort(n.task, i)
      })
    },
    [actions],
  )
  const onJump = useCallback((date: string) => scrollToDate(date, true), [scrollToDate])

  const stat = (d: string) => {
    const list = (byDate.get(d) ?? []).filter((t) => t.status !== 'dropped')
    return { done: list.filter((t) => t.status === 'done').length, total: list.length }
  }

  const trio = [addDays(focus, -1), focus, addDays(focus, 1)]

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="mx-auto flex w-full gap-2 px-3 pt-2 md:max-w-xl">
        {trio.map((d) => {
          const s = stat(d)
          const pct = s.total ? s.done / s.total : 0
          return (
            <button
              key={d}
              onClick={() => scrollToDate(d, true)}
              className={`flex min-w-0 flex-1 items-center gap-2 rounded-xl border px-2 py-1.5 text-left transition-colors ${
                d === focus ? 'border-accent bg-accent/10' : 'border-line bg-card hover:bg-paper'
              }`}
            >
              <Ring pct={pct} active={d === focus} />
              <span className="min-w-0">
                <span className="block truncate text-xs font-semibold">{relativeShort(d, today)}</span>
                <span className="block truncate text-[11px] text-sub">{s.total ? `${s.done}/${s.total}` : '-'}</span>
              </span>
            </button>
          )
        })}
      </div>

      <div className="mx-auto flex w-full items-center gap-1 px-2 py-1.5 md:max-w-xl">
        <button
          onClick={() => scrollToDate(addDays(focus, -1), true)}
          aria-label="이전 날"
          className="flex h-8 w-7 shrink-0 items-center justify-center rounded-lg text-sub hover:bg-card hover:text-ink"
        >
          <IconChevronLeft />
        </button>
        <div ref={strip} className="no-scrollbar flex flex-1 gap-0.5 overflow-x-auto">
          {days.map((d) => {
            const s = stat(d)
            const isFocus = d === focus
            const isMon = weekdayKo(d) === '월'
            return (
              <button
                key={d}
                data-chip={d}
                onClick={() => scrollToDate(d, true)}
                className={`flex w-10 shrink-0 flex-col items-center rounded-lg py-1 text-center transition-colors ${
                  isMon ? 'ml-1.5' : ''
                } ${isFocus ? 'bg-accent text-white' : d === today ? 'bg-accent/10 text-accent' : 'hover:bg-card'}`}
              >
                <span className={`text-[10px] ${weekdayKo(d) === '일' && !isFocus ? 'text-danger' : 'opacity-80'}`}>
                  {weekdayKo(d)}
                </span>
                <span className="text-sm font-semibold leading-tight">{d.slice(8).replace(/^0/, '')}</span>
                <span className={`mt-0.5 h-1 w-5 overflow-hidden rounded-full ${isFocus ? 'bg-white/30' : 'bg-line'}`}>
                  <span
                    className={`block h-full ${isFocus ? 'bg-white' : 'bg-accent'}`}
                    style={{ width: s.total ? `${(s.done / s.total) * 100}%` : '0%' }}
                  />
                </span>
              </button>
            )
          })}
        </div>
        <button
          onClick={() => scrollToDate(addDays(focus, 1), true)}
          aria-label="다음 날"
          className="flex h-8 w-7 shrink-0 items-center justify-center rounded-lg text-sub hover:bg-card hover:text-ink"
        >
          <IconChevronRight />
        </button>
        <button
          onClick={() => scrollToDate(today, true)}
          className="shrink-0 rounded-lg border border-line px-2 py-1.5 text-xs hover:bg-card"
        >
          오늘
        </button>
      </div>

      <GoalsStrip tasks={tasks} focus={focus} stats={stats} actions={actions} onOpen={onOpen} />

      <div ref={wrap} className="relative min-h-0 flex-1 overflow-hidden">
      <div
        ref={scroller}
        onScroll={onScroll}
        className="flex h-full snap-x snap-mandatory gap-5 overflow-x-auto px-3 py-3 md:gap-7 md:px-5"
      >
        {days.map((d) => (
          <DayColumn
            key={d}
            date={d}
            today={today}
            tasks={byDate.get(d) ?? EMPTY_TASKS}
            ghosts={ghostsByDate.get(d) ?? EMPTY_GHOSTS}
            tree={tree}
            actions={actions}
            onOpen={onOpen}
            onJump={onJump}
            byId={byId}
            onReorder={onReorder}
          />
        ))}
      </div>
      <RolloverArrows boxRef={wrap} links={links} />
      </div>
    </div>
  )
}
