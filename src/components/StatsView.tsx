import { useEffect, useMemo, useState } from 'react'
import { fetchAll } from '../lib/actions'
import { addDays, computeStreak, monthDay, weekStart, weekdayKo } from '../lib/dates'
import { REC_COLUMNS, doneDate, milestone, rangeOf, tally, type Range, type Rec } from '../lib/record'
import { supabase } from '../lib/supabase'
import type { Scale, Task } from '../lib/types'
import { IconFlame } from './Icons'
import WeekCard from './WeekCard'

const RANGES: { id: Range; label: string }[] = [
  { id: 'week', label: '이번 주' },
  { id: 'month', label: '이번 달' },
  { id: 'year', label: '올해' },
  { id: 'all', label: '전체' },
]
const PLANS: { scale: Scale; label: string }[] = [
  { scale: 'day', label: '일일 계획' },
  { scale: 'week', label: '주간 계획' },
  { scale: 'month', label: '월간 계획' },
  { scale: 'year', label: '연간 계획' },
]
const GRID_WEEKS = 16
const BAR_WEEKS = 8
/** 하루에 해낸 개수의 진하기 단계 */
const LEVELS = [0, 1, 3, 5, 8]
const shade = (n: number) => {
  const i = LEVELS.filter((x) => n >= x).length - 1
  return i === 0
    ? 'var(--color-line)'
    : `color-mix(in srgb, var(--color-accent) ${[0, 35, 55, 78, 100][i]}%, var(--color-card))`
}

const card = 'rounded-2xl border border-line bg-card p-4'

function Tile({ value, unit, label }: { value: number; unit: string; label: string }) {
  return (
    <div className={card}>
      <p className="text-2xl font-extrabold leading-none">
        {value.toLocaleString()}
        <span className="ml-0.5 text-sm font-bold">{unit}</span>
      </p>
      <p className="mt-1.5 text-xs text-sub">{label}</p>
    </div>
  )
}

export default function StatsView({
  children,
  tasks,
  checkinDates,
  today,
}: {
  /** 맨 위에 놓을 것 */
  children?: React.ReactNode
  tasks: Task[]
  checkinDates: string[]
  today: string
}) {
  const [range, setRange] = useState<Range>('month')
  /** 평소에는 불러오지 않는 오래된 기록까지 */
  const [old, setOld] = useState<Rec[]>([])
  const [failed, setFailed] = useState(false)
  const [day, setDay] = useState<string | null>(null)
  const [bar, setBar] = useState<string | null>(null)
  /** 펼쳐 본 한 주 요약 */
  const [weekCard, setWeekCard] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    fetchAll<Rec>((from, to) =>
      supabase.from('tasks').select(REC_COLUMNS).eq('status', 'done').order('id').range(from, to),
    ).then(
      (r) => live && setOld(r),
      () => live && setFailed(true),
    )
    return () => {
      live = false
    }
  }, [])

  const recs = useMemo(() => {
    const m = new Map<string, Rec>(old.map((t) => [t.id, t]))
    for (const t of tasks) m.set(t.id, t)
    return [...m.values()].filter((t) => !t.deleted_at)
  }, [old, tasks])

  const all = useMemo(() => {
    const byDay = new Map<string, number>()
    const plan = new Map<string, { done: number; total: number }>()
    let done = 0
    let moved = 0
    let late = 0
    for (const t of recs) {
      if (t.status === 'dropped') continue
      moved += t.rollover_count
      if (t.status === 'done') {
        done++
        if (t.rollover_count > 0) late++
      }
      if (t.scale !== 'day') continue
      const d = doneDate(t)
      if (d) byDay.set(d, (byDay.get(d) ?? 0) + 1)
      if (t.scheduled_date && t.scheduled_date <= today) {
        const p = plan.get(t.scheduled_date) ?? { done: 0, total: 0 }
        p.total++
        if (t.status === 'done') p.done++
        plan.set(t.scheduled_date, p)
      }
    }
    return {
      byDay,
      done,
      moved,
      late,
      full: [...plan.values()].filter((p) => p.done === p.total).length,
      best: Math.max(0, ...byDay.values()),
    }
  }, [recs, today])

  const { streak, longest } = useMemo(() => computeStreak(checkinDates, today), [checkinDates, today])
  const next = milestone(all.done)
  const span = rangeOf(range, today)
  const week = weekStart(today)

  const gridDays = Array.from({ length: GRID_WEEKS }, (_, w) =>
    Array.from({ length: 7 }, (_, i) => addDays(week, (w - GRID_WEEKS + 1) * 7 + i)),
  )
  const bars = Array.from({ length: BAR_WEEKS }, (_, i) => {
    const w = addDays(week, (i - BAR_WEEKS + 1) * 7)
    let n = 0
    for (let k = 0; k < 7; k++) n += all.byDay.get(addDays(w, k)) ?? 0
    return { w, n }
  })
  const top = Math.max(1, ...bars.map((b) => b.n))
  const peak = bars.findLast((b) => b.n === top)?.w
  const seenBar = bars.find((b) => b.w === bar)

  return (
    <section className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-4 md:px-4">
      {children}
      <div className="rounded-2xl bg-accent p-5 text-on-accent">
        <p className="text-sm font-medium opacity-90">지금까지 해낸 일</p>
        <p className="mt-1 text-5xl font-extrabold leading-none">
          {all.done.toLocaleString()}
          <span className="ml-1 text-2xl">개</span>
        </p>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-on-accent/25">
          <div
            className="h-full rounded-full bg-on-accent"
            style={{ width: `${((all.done - next.from) / (next.to - next.from)) * 100}%` }}
          />
        </div>
        <p className="mt-1.5 text-sm">
          {next.to.toLocaleString()}개까지 {(next.to - all.done).toLocaleString()}개 남음
        </p>
      </div>
      {failed && <p className="px-1 text-xs text-sub">오래된 기록을 불러오지 못해 최근 기록만 셌습니다.</p>}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className={card}>
          <p className="flex items-center text-2xl font-extrabold leading-none text-flame">
            <IconFlame className="-ml-1 h-7 w-7" />
            {streak}
            <span className="ml-0.5 text-sm font-bold">일</span>
          </p>
          <p className="mt-1 text-xs text-sub">연속 출석 (최장 {longest}일)</p>
        </div>
        <Tile value={checkinDates.length} unit="일" label="함께한 날" />
        <Tile value={all.full} unit="일" label="계획을 다 해낸 날" />
        <Tile value={all.best} unit="개" label="하루 최고 기록" />
      </div>

      <div className={card}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold">계획</h2>
          <div className="flex gap-1">
            {RANGES.map((r) => (
              <button
                key={r.id}
                onClick={() => setRange(r.id)}
                aria-pressed={range === r.id}
                className={`rounded-full px-3 py-1.5 text-xs ${
                  range === r.id ? 'bg-accent font-bold text-on-accent' : 'text-sub hover:bg-paper'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
        <ul className="space-y-3">
          {PLANS.map(({ scale, label }) => {
            const s = tally(recs, scale, span, today)
            const pct = s.total ? Math.round((s.done / s.total) * 100) : 0
            return (
              <li key={scale} data-stat={scale}>
                <div className="flex items-baseline gap-2 text-sm">
                  <span className="font-medium">{label}</span>
                  <span className="text-xs text-sub">
                    {s.total ? (s.done ? `${s.total}개 중 ${s.done}개 완료` : `${s.total}개 진행 중`) : '아직 없음'}
                  </span>
                  {s.done > 0 && <span className="ml-auto font-bold">{pct}%</span>}
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-line">
                  <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${pct}%` }} />
                </div>
              </li>
            )
          })}
        </ul>
      </div>

      <div className={card}>
        <h2 className="font-bold">이월</h2>
        <p className="mt-1 text-sm">
          미뤘지만 끝내 해낸 일 <b className="text-lg">{all.late}개</b>
        </p>
        <p className="mt-0.5 text-xs text-sub">지금까지 이월한 횟수 {all.moved.toLocaleString()}번</p>
      </div>

      <div className={card}>
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <h2 className="font-bold">매일의 기록</h2>
          <span className="text-xs text-sub">
            {day ? `${monthDay(day)}(${weekdayKo(day)}) ${all.byDay.get(day) ?? 0}개 완료` : `최근 ${GRID_WEEKS}주`}
          </span>
        </div>
        <div className="flex justify-between gap-[3px]" onMouseLeave={() => setDay(null)}>
          {gridDays.map((col) => (
            <div key={col[0]} className="flex max-w-8 flex-1 flex-col gap-[3px]">
              {col.map((d) => (
                <span
                  key={d}
                  onMouseEnter={() => d <= today && setDay(d)}
                  onClick={() => d <= today && setDay(d)}
                  className={`aspect-square w-full rounded-[4px] ${d > today ? 'opacity-0' : ''} ${
                    d === day ? 'outline-2 outline-ink' : ''
                  }`}
                  style={{ background: shade(all.byDay.get(d) ?? 0) }}
                />
              ))}
            </div>
          ))}
        </div>
        <div className="mt-2 flex items-center justify-end gap-1 text-[11px] text-sub">
          적음
          {LEVELS.map((n) => (
            <span key={n} className="h-2.5 w-2.5 rounded-[3px]" style={{ background: shade(n) }} />
          ))}
          많음
        </div>
      </div>

      <div className={card}>
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <h2 className="font-bold">주별로 해낸 일</h2>
          <span className="text-xs text-sub">
            {seenBar
              ? `${monthDay(seenBar.w)} ~ ${monthDay(addDays(seenBar.w, 6))} ${seenBar.n}개`
              : `최근 ${BAR_WEEKS}주`}
          </span>
        </div>
        <div className="flex h-36 items-end gap-2 border-b border-line" onMouseLeave={() => setBar(null)}>
          {bars.map((b) => (
            <div
              key={b.w}
              onMouseEnter={() => setBar(b.w)}
              onClick={() => setBar(b.w)}
              className="flex h-full flex-1 flex-col items-center justify-end"
            >
              {b.n > 0 && (b.w === peak || b.w === week || b.w === bar) && (
                <span className="mb-1 text-xs font-bold">{b.n}</span>
              )}
              <span
                className={`w-full max-w-6 rounded-t-[4px] ${b.w === week || b.w === bar ? 'bg-accent' : 'bg-accent/55'}`}
                style={{ height: `${(b.n / top) * 82}%` }}
              />
            </div>
          ))}
        </div>
        <div className="mt-1 flex gap-2 text-center text-[11px] text-sub">
          {bars.map((b) => (
            <span key={b.w} className={`flex-1 whitespace-nowrap ${b.w === week ? 'font-bold text-accent' : ''}`}>
              {b.w === week ? '이번 주' : monthDay(b.w)}
            </span>
          ))}
        </div>
        <button
          onClick={() => setWeekCard(addDays(week, -7))}
          className="mt-3 w-full rounded-lg border border-line py-2.5 text-sm hover:bg-paper"
        >
          지난주 요약 보기
        </button>
      </div>
      {weekCard && (
        <WeekCard
          recs={recs}
          checkinDates={checkinDates}
          week={weekCard}
          today={today}
          onWeek={setWeekCard}
          onClose={() => setWeekCard(null)}
        />
      )}
    </section>
  )
}
