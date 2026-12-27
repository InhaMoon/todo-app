import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Actions } from '../hooks/useAppData'
import { addDays, dateRange, relativeShort, weekdayKo } from '../lib/dates'
import { movePath, type Ghost } from '../lib/column'
import { TONE_COUNT } from '../lib/tones'
import type { Stat, Tree } from '../lib/tree'
import type { Task, TaskEvent } from '../lib/types'
import DayColumn from './DayColumn'
import { COLUMN_BOX } from '../lib/column'
import { getDrag } from '../lib/dnd'
import { useDragPaging } from '../hooks/useDragPaging'
import { useRecentDrops } from '../lib/drops'
import GoalsStrip from './GoalsStrip'
import RolloverArrows, { type RolloverLink } from './RolloverArrows'
import { IconChevronLeft, IconChevronRight } from './Icons'

const EMPTY_TASKS: Task[] = []
const EMPTY_GHOSTS: Ghost[] = []

/** 보고 있는 날짜에서 이만큼 떨어진 칸까지만 내용을 그린다 */
const NEAR = 4

/** 끌면서 옆 날짜로 넘어가는 데 걸리는 시간 */
const PAGE_MS = 280

const DAY_TONE: Record<string, string> = { 일: 'text-danger', 토: 'text-sat' }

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
  const { ghostsByDate, links, tones } = useMemo(() => {
    const byTask = new Map<string, TaskEvent[]>()
    for (const e of events) {
      const a = byTask.get(e.task_id)
      if (a) a.push(e)
      else byTask.set(e.task_id, [e])
    }
    const g = new Map<string, Ghost[]>()
    const out: RolloverLink[] = []
    const tone = new Map<string, number>()
    for (const [id, evs] of byTask) {
      const t = byId.get(id)
      if (!t || t.scale !== 'day' || t.status === 'dropped') continue
      const path = movePath(evs, t.scheduled_date)
      if (path.length) tone.set(id, tone.size % TONE_COUNT)
      for (const p of path) {
        const arr = g.get(p.from) ?? []
        arr.push({ task: t, to: p.to, sort: p.sort })
        g.set(p.from, arr)
        out.push({ key: `${id}|${p.from}|${p.to}`, id, from: p.from, to: p.to, tone: tone.get(id) ?? 0 })
      }
    }
    return { ghostsByDate: g, links: out, tones: tone }
  }, [events, byId])

  const { items: recent } = useRecentDrops()
  const scroller = useRef<HTMLDivElement>(null)
  const track = useRef<HTMLDivElement>(null)
  /** 끌고 있는 항목이 있던 날짜. 그 칸이 사라지면 끌기가 끊기므로 계속 그린다 */
  const [dragDate, setDragDate] = useState<string | null>(null)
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
      for (const child of box.querySelectorAll<HTMLElement>('[data-date]')) {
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

  const onJump = useCallback((date: string) => scrollToDate(date, true), [scrollToDate])

  const focusRef = useRef(focus)
  useEffect(() => {
    focusRef.current = focus
  }, [focus])
  // 끄는 중에는 브라우저의 부드러운 스크롤이 동작하지 않아 직접 옮긴다
  const page = useCallback((dir: 1 | -1) => {
    const box = scroller.current
    const el = box?.querySelector<HTMLElement>(`[data-date="${addDays(focusRef.current, dir)}"]`)
    if (!box || !el) return
    const from = box.scrollLeft
    const to = el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2
    const start = performance.now()
    box.style.scrollSnapType = 'none'
    const step = (now: number) => {
      const k = Math.min(1, Math.max(0, (now - start) / PAGE_MS))
      box.scrollLeft = from + (to - from) * (1 - (1 - k) ** 3)
      if (k < 1) requestAnimationFrame(step)
      else box.style.scrollSnapType = ''
    }
    requestAnimationFrame(step)
  }, [])
  useDragPaging(scroller, page)

  // 긴 날을 내려 보다가 짧은 날로 넘기면 빈 곳만 보이므로 맨 위로 올린다
  useEffect(() => {
    const box = scroller.current
    if (!box) return
    const onEnd = () => {
      if (getDrag() || box.scrollTop === 0) return
      const col = box.querySelector(`[data-date="${focusRef.current}"]`)
      const head = col?.querySelector('[data-col-head]')
      const end = col?.querySelector('[data-col-body]')?.lastElementChild
      if (head && (!end || end.getBoundingClientRect().bottom < head.getBoundingClientRect().bottom + 24))
        box.scrollTo({ top: 0, behavior: 'smooth' })
    }
    box.addEventListener('scrollend', onEnd)
    return () => box.removeEventListener('scrollend', onEnd)
  }, [])

  const stat = (d: string) => {
    const list = (byDate.get(d) ?? []).filter((t) => t.status !== 'dropped' && !recent.has(t.id))
    return { done: list.filter((t) => t.status === 'done').length, total: list.length }
  }

  const focusAt = days.indexOf(focus)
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
            const isSun = weekdayKo(d) === '일'
            return (
              <button
                key={d}
                data-chip={d}
                onClick={() => scrollToDate(d, true)}
                className={`flex w-10 shrink-0 flex-col items-center rounded-lg py-1 text-center transition-colors ${
                  isSun ? 'ml-1.5' : ''
                } ${isFocus ? 'bg-accent text-on-accent' : d === today ? 'bg-accent/10 text-accent' : 'hover:bg-card'}`}
              >
                <span className={`text-[10px] ${isFocus ? 'opacity-80' : (DAY_TONE[weekdayKo(d)] ?? 'opacity-80')}`}>
                  {weekdayKo(d)}
                </span>
                <span className="text-sm font-semibold leading-tight">{d.slice(8).replace(/^0/, '')}</span>
                <span
                  className={`mt-0.5 h-1 w-5 overflow-hidden rounded-full ${isFocus ? 'bg-on-accent/30' : 'bg-line'}`}
                >
                  <span
                    className={`block h-full ${isFocus ? 'bg-on-accent' : 'bg-accent'}`}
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
          className={`ml-1 shrink-0 rounded-full border-2 border-accent px-4 py-2 text-sm font-bold transition-colors ${
            focus === today
              ? 'text-accent hover:bg-accent/10'
              : 'bg-accent text-on-accent shadow-md hover:bg-accent-hover'
          }`}
        >
          오늘
        </button>
      </div>

      <GoalsStrip tasks={tasks} focus={focus} stats={stats} actions={actions} onOpen={onOpen} />

      <div
        ref={scroller}
        onScroll={onScroll}
        onDragStart={() => setDragDate(getDrag()?.date ?? null)}
        onDragEnd={() => setDragDate(null)}
        onDropCapture={() => setDragDate(null)}
        className="isolate min-h-0 flex-1 snap-x snap-mandatory overflow-auto overscroll-contain"
      >
        <div ref={track} className="relative flex min-h-full w-max gap-5 px-3 py-3 md:gap-12 md:px-5">
          {days.map((d, i) => {
            if (Math.abs(i - focusAt) > NEAR && d !== dragDate)
              return <section key={d} data-date={d} className={`${COLUMN_BOX} border-line bg-paper`} />
            return (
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
                tones={tones}
              />
            )
          })}
          <RolloverArrows boxRef={track} links={links} />
        </div>
      </div>
    </div>
  )
}
