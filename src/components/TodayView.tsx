import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Actions } from '../hooks/useAppData'
import { addDays, dateRange, daysBetween, monthDay, relativeShort, weekdayKo } from '../lib/dates'
import { movePath, type Ghost } from '../lib/column'
import { TONE_COUNT } from '../lib/tones'
import type { Stat, Tree } from '../lib/tree'
import type { Task, TaskEvent } from '../lib/types'
import DayColumn from './DayColumn'
import { COLUMN_BOX } from '../lib/column'
import { getDrag, setDrag } from '../lib/dnd'
import { useGlide } from '../hooks/useGlide'
import { useDragPaging } from '../hooks/useDragPaging'
import { useRecentDrops, wasAt } from '../lib/drops'
import GoalsStrip from './GoalsStrip'
import RolloverArrows, { type RolloverLink } from './RolloverArrows'
import { IconChevronLeft, IconChevronRight } from './Icons'

const EMPTY_TASKS: Task[] = []
const EMPTY_GHOSTS: Ghost[] = []

/** 보고 있는 날짜에서 이만큼 떨어진 칸까지만 내용을 그린다 */
const NEAR = 4

/** 플래너에서 넘겨 볼 수 있는 가장 먼 날 */
const MAX_AHEAD = 180
/** 지난 기록을 넘겨 볼 수 있는 기간 (이보다 오래된 완료 항목은 불러오지 않는다) */
const MAX_BACK = 45

const DAY_TONE: Record<string, string> = { 일: 'text-danger', 토: 'text-sat' }

interface Props {
  tasks: Task[]
  events: TaskEvent[]
  tree: Tree
  stats: Map<string, Stat>
  today: string
  /** 처음에 보여 줄 날짜 */
  start: string
  actions: Actions
  onOpen: (t: Task) => void
  onPlan: () => void
  onGuide: () => void
}

/** 날짜별 칼럼을 좌우로 넘기는 플래너 */
export default function TodayView({
  tasks,
  events,
  tree,
  stats,
  today,
  start,
  actions,
  onOpen,
  onPlan,
  onGuide,
}: Props) {
  // 2주보다 먼 날짜에 할 일이 있으면 거기까지 넘길 수 있게 늘린다
  const lastDay = useMemo(() => {
    const limit = addDays(today, MAX_AHEAD)
    let last = addDays(today, 14)
    for (const t of tasks) {
      const d = t.scale === 'day' && t.status !== 'dropped' ? t.scheduled_date : null
      if (d && d > last) last = d > limit ? limit : d
    }
    return start > last ? start : last
  }, [tasks, today, start])
  const firstDay = useMemo(() => {
    const limit = addDays(today, -MAX_BACK)
    let first = addDays(today, -14)
    if (start < first) first = start
    const see = (d: string | null) => {
      if (d && d < first) first = d < limit ? limit : d
    }
    for (const t of tasks) if (t.scale === 'day' && t.status !== 'dropped') see(t.scheduled_date)
    for (const e of events) see(e.from_date)
    return first
  }, [tasks, events, today, start])
  const days = useMemo(() => dateRange(firstDay, lastDay), [firstDay, lastDay])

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

  const { items: recent, moves } = useRecentDrops()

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
    // 방금 옮긴 것은 원래 자리에 실행 취소로 보여 준다
    for (const [id, { was }] of moves) {
      const t = byId.get(id)
      const from = was.scheduled_date
      if (!t || !from || t.scale !== 'day' || t.status === 'dropped' || t.scheduled_date === from) continue
      const rest = (g.get(from) ?? []).filter((x) => x.task.id !== id)
      g.set(from, [...rest, { task: wasAt(t, was), to: t.scheduled_date, sort: was.sort_order, undo: true }])
    }
    return { ghostsByDate: g, links: out, tones: tone }
  }, [events, byId, moves])

  const scroller = useRef<HTMLDivElement>(null)
  /** 끌고 있는 항목이 있던 날짜. 그 칸이 사라지면 끌기가 끊기므로 계속 그린다 */
  const [dragDate, setDragDate] = useState<string | null>(null)
  const strip = useRef<HTMLDivElement>(null)
  const raf = useRef(0)
  const [focus, setFocus] = useState(start)

  const glide = useGlide(scroller)
  const scrollToDate = useCallback(
    (date: string, smooth: boolean) => {
      // 이동하는 동안 칸이 새로 그려지면 요소가 바뀌므로 매번 다시 찾는다
      const at = () => {
        const box = scroller.current
        const el = box?.querySelector<HTMLElement>(`[data-date="${date}"]`)
        return box && el ? el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2 : null
      }
      glide(at, smooth)
    },
    [glide],
  )

  useLayoutEffect(() => {
    scrollToDate(start, false)
  }, [start, scrollToDate])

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

  // 오늘 근처를 보는 동안에는 그제부터 나흘 뒤까지가 그대로 보인다. 벗어나면 보고 있는 날을 따라간다
  const near = focus >= addDays(today, -2) && focus <= addDays(today, 4)
  const lead = near ? addDays(today, -2) : addDays(focus, -3)
  const shown = useRef('')
  useEffect(() => {
    const box = strip.current
    if (!box) return
    const align = (behavior: ScrollBehavior) => {
      const chip = box.querySelector<HTMLElement>(`[data-chip="${lead}"]`)
      if (chip) box.scrollTo({ left: chip.offsetLeft, behavior })
    }
    align(shown.current ? 'smooth' : 'instant')
    shown.current = lead
    let first = true
    const watch = new ResizeObserver(() => {
      if (!first) align('instant')
      first = false
    })
    watch.observe(box)
    return () => watch.disconnect()
  }, [lead, focus])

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
  const page = useCallback((dir: 1 | -1) => scrollToDate(addDays(focusRef.current, dir), true), [scrollToDate])
  useDragPaging(scroller, page)

  const stat = (d: string) => {
    const list = (byDate.get(d) ?? []).filter((t) => t.status !== 'dropped' && !recent.has(t.id))
    return { done: list.filter((t) => t.status === 'done').length, total: list.length }
  }

  /** 날짜 줄에 놓으면 그날로 옮긴다 */
  const [overChip, setOverChip] = useState<string | null>(null)
  const chipDrop = (d: string) => ({
    onDragOver: (e: React.DragEvent) => {
      const g = getDrag()
      const t = g && !g.ghost && !g.plan ? byId.get(g.id) : undefined
      if (!t || (d < today && t.status === 'todo')) return
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
      if (overChip !== d) setOverChip(d)
    },
    onDragLeave: () => setOverChip(null),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault()
      const t = byId.get(getDrag()?.id ?? '')
      setOverChip(null)
      setDragDate(null)
      setDrag(null)
      if (t && t.scheduled_date !== d) actions.moveTask(t, d)
    },
  })

  const focusAt = days.indexOf(focus)

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="mx-auto flex w-full items-center gap-1 px-2 py-1.5 md:max-w-xl">
        <button
          onClick={() => scrollToDate(addDays(focus, -1), true)}
          aria-label="이전 날"
          className="flex h-8 w-7 shrink-0 items-center justify-center rounded-lg text-sub hover:bg-card hover:text-ink max-[359px]:hidden"
        >
          <IconChevronLeft />
        </button>
        <div ref={strip} className="no-scrollbar @container relative flex min-w-0 flex-1 overflow-x-auto">
          {days.map((d) => {
            const s = stat(d)
            const isFocus = d === focus
            const by = daysBetween(today, d)
            const close = Math.abs(by) <= 1
            return (
              <button
                key={d}
                data-chip={d}
                onClick={() => scrollToDate(d, true)}
                {...chipDrop(d)}
                aria-current={d === today ? 'date' : undefined}
                aria-label={`${monthDay(d)}(${weekdayKo(d)})${close ? ` ${relativeShort(d, today)}` : ''}`}
                className={`flex shrink-0 flex-col items-center justify-end rounded-lg py-1 text-center transition-colors ${
                  close ? 'w-[18cqw] min-w-9' : 'w-[11.5cqw] min-w-5.5'
                } ${overChip === d ? 'outline-2 -outline-offset-2 outline-accent' : ''} ${
                  isFocus ? 'bg-accent text-on-accent' : d === today ? 'bg-accent/10 text-accent' : 'hover:bg-card'
                }`}
              >
                <span
                  className={`whitespace-nowrap ${close ? 'text-xs font-bold' : 'text-[10px]'} ${
                    isFocus || close ? '' : (DAY_TONE[weekdayKo(d)] ?? 'opacity-80')
                  }`}
                >
                  {close ? relativeShort(d, today) : weekdayKo(d)}
                </span>
                <span
                  className={close ? 'text-xl font-extrabold leading-tight' : 'text-sm font-semibold leading-tight'}
                >
                  {d.slice(8).replace(/^0/, '')}
                </span>
                <span
                  className={`mt-0.5 h-1 overflow-hidden rounded-full ${close ? 'w-7' : 'w-4'} ${isFocus ? 'bg-on-accent/30' : 'bg-line'}`}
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
          className="flex h-8 w-7 shrink-0 items-center justify-center rounded-lg text-sub hover:bg-card hover:text-ink max-[359px]:hidden"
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

      {/* 휴대폰을 눕히면 목록이 보일 자리가 없어지므로 요약을 숨긴다 */}
      <div className="[@media(max-height:480px)]:hidden">
        <GoalsStrip tasks={tasks} focus={focus} stats={stats} actions={actions} onOpen={onOpen} onPlan={onPlan} />
      </div>

      <div
        ref={scroller}
        onScroll={onScroll}
        onDragStart={() => setDragDate(getDrag()?.date ?? null)}
        onDragEnd={() => setDragDate(null)}
        onDropCapture={() => setDragDate(null)}
        className="relative isolate flex min-h-0 flex-1 touch-pan-x snap-x snap-mandatory gap-5 overflow-x-auto overflow-y-hidden overscroll-x-contain px-3 py-3 md:gap-12 md:px-5"
      >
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
              onGuide={onGuide}
              tones={tones}
            />
          )
        })}
        <RolloverArrows boxRef={scroller} links={links} />
      </div>
    </div>
  )
}
