import { useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { Actions } from '../hooks/useAppData'
import { addDays, monthDay, monthStart, parseDate, weekRelative, weekStart, weekdayKo, yearStart } from '../lib/dates'
import { chainTasks, linkChanges, releaseLinks } from '../lib/chain'
import { getDrag, setDrag } from '../lib/dnd'
import { canHold, holder, makePlan, monthWeeks, shownInside, slotTasks } from '../lib/plan'
import { endSort, placeSorts } from '../lib/sort'
import { DEFAULT_STAGES, descendants, shiftKey, taskPeriod, type Stat, type Tree } from '../lib/tree'
import type { Scale, Task } from '../lib/types'
import { IconChevronLeft, IconChevronRight, IconPlus } from './Icons'
import PlanList, { type PlanCtx, type Zone } from './PlanRow'
import WeekArrows from './WeekArrows'

interface Props {
  tasks: Task[]
  tree: Tree
  stats: Map<string, Stat>
  today: string
  actions: Actions
  onOpen: (t: Task) => void
  onDay: (date: string) => void
  /** 다른 탭에서 할 일을 끌고 온 중. 목표가 없는 주도 놓을 자리로 보여 준다 */
  carrying: boolean
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']
const dayTone = (i: number) => (i === 0 ? 'text-danger' : i === 6 ? 'text-sat' : '')

function QuickAdd({
  hint,
  onAdd,
  autoFocus,
  onLeave,
}: {
  hint: string
  onAdd: (title: string) => void
  autoFocus?: boolean
  /** 빈 채로 벗어났을 때 */
  onLeave?: () => void
}) {
  const [title, setTitle] = useState('')
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const t = title.trim()
        if (!t) return
        onAdd(t)
        setTitle('')
      }}
    >
      <input
        autoFocus={autoFocus}
        onBlur={() => !title.trim() && onLeave?.()}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder={`+ ${hint}`}
        aria-label={hint}
        className="w-full rounded-lg border border-transparent bg-transparent px-2 py-2 text-sm outline-none transition-colors placeholder:text-sub hover:border-line md:px-3 focus:border-accent focus:bg-card"
      />
    </form>
  )
}

const wide = matchMedia('(min-width: 768px)')
const watchWide = (fn: () => void) => {
  wide.addEventListener('change', fn)
  return () => wide.removeEventListener('change', fn)
}

function PageButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      className="relative flex h-9 w-7 shrink-0 items-center justify-center rounded-lg text-sub before:absolute before:-inset-x-1.5 before:-inset-y-0.5 before:content-[''] hover:bg-card hover:text-ink md:w-9"
    >
      {children}
    </button>
  )
}

/** 위에 연간·월간 계획, 아래에 작은 달력과 화살표로 이어진 주간 계획을 놓는 화면. 폭이 좁아져도 배치는 같다 */
export default function PlanView({ tasks, tree, stats, today, actions, onOpen, onDay, carrying }: Props) {
  const [month, setMonth] = useState(() => monthStart(today))
  const [stage, setStage] = useState(DEFAULT_STAGES[0])
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set())
  const [drop, setDrop] = useState<PlanCtx['drop']>(null)
  /** 끌고 있는 항목이 올라간 칸 (기간 또는 날짜) */
  const [over, setOver] = useState<string | null>(null)
  const [pointed, setPointed] = useState<string | null>(null)
  /** 목표가 없지만 적으려고 연 주 */
  const [writing, setWriting] = useState<string | null>(null)
  const big = useSyncExternalStore(watchWide, () => wide.matches)
  const board = useRef<HTMLDivElement>(null)

  const year = yearStart(month)
  const weeks = useMemo(() => monthWeeks(month), [month])
  const stages = Array.from(
    new Set([...DEFAULT_STAGES, ...tasks.map((t) => t.life_stage).filter((x): x is string => !!x)]),
  )
  const lifeCount = tasks.filter((t) => t.scale === 'life' && t.status !== 'dropped').length

  /** 날짜별 할 일의 완료/전체 */
  const byDate = useMemo(() => {
    const m = new Map<string, Stat>()
    for (const t of tasks) {
      if (t.scale !== 'day' || t.status === 'dropped' || !t.scheduled_date) continue
      const s = m.get(t.scheduled_date) ?? { done: 0, total: 0 }
      s.total++
      if (t.status === 'done') s.done++
      m.set(t.scheduled_date, s)
    }
    return m
  }, [tasks])

  const related = useMemo(() => {
    const out = new Set<string>()
    if (!pointed) return out
    for (const id of [pointed, ...descendants(tree, pointed)]) {
      const d = tree.byId.get(id)?.scheduled_date
      if (d) out.add(d)
    }
    return out
  }, [pointed, tree])

  const dragged = () => {
    const d = getDrag()
    const t = d ? tree.byId.get(d.id) : undefined
    return d?.plan || t?.status === 'todo' ? t : undefined
  }
  /** 다른 탭에서 끌고 온 할 일은 놓은 칸의 계획으로 바뀐다 */
  const turns = (me: Task, scale: Scale) => !getDrag()?.plan && me.scale === 'day' && scale !== 'day'
  const linkedTo = (me: Task) => !!me.after_id || tasks.some((x) => x.after_id === me.id)

  /** 같은 단위: 위/아래 끝 = 순서, 가운데 왼쪽 = 하위로, 가운데 오른쪽 = 이어서. 더 큰 단위 위 = 하위로 */
  const zoneOf = (e: React.DragEvent, t: Task): PlanCtx['drop'] => {
    const d = getDrag()
    const me = dragged()
    if (!d || !me) return null
    const r = e.currentTarget.getBoundingClientRect()
    const right = e.clientX >= r.left + r.width / 2
    if (me.id === t.id) return linkedTo(me) ? { id: t.id, zone: 'keep' } : null
    if (descendants(tree, me.id).has(t.id) || !canHold(t, me)) return null
    if (me.after_id === t.id && right) return { id: t.id, zone: 'release' }
    const f = (e.clientY - r.top) / r.height
    const openKids = !collapsed.has(t.id) && (tree.children.get(t.id) ?? []).some((k) => shownInside(t, k))
    if (t.scale !== me.scale) {
      if (turns(me, t.scale) && (f < 0.25 || (f > 0.75 && !openKids)))
        return { id: t.id, zone: f < 0.25 ? 'before' : 'after' }
      return me.parent_id === t.id ? null : { id: t.id, zone: 'hold' }
    }
    return { id: t.id, zone: f < 0.25 ? 'before' : f > 0.75 && !openKids ? 'after' : right ? 'link' : 'nest' }
  }

  const release = (id: string) => {
    for (const [k, after] of releaseLinks(tasks, id)) actions.patchTask(k, { after_id: after })
  }

  /** 계획을 다른 기간으로 옮긴다. 다른 카드 안에 있었다면 밖으로 나온다 */
  const toPeriod = (me: Task, key: string) => {
    if (holder(tree, me)) actions.patchTask(me.id, { parent_id: null })
    actions.moveTask(me, key)
  }

  const place = (me: Task, t: Task, zone: Zone, turn: boolean) => {
    if (zone === 'keep') return
    if (zone === 'release') return release(me.id)
    const inside = zone === 'nest' || zone === 'hold'
    const box = holder(tree, t)
    const key = taskPeriod(t)
    if (turn && !inside) makePlan(me, t.scale, key, tree, actions)
    const parent = inside ? t.id : box ? box.id : holder(tree, me) ? null : me.parent_id
    const list = inside
      ? []
      : chainTasks(
          box
            ? (tree.children.get(box.id) ?? []).filter((k) => shownInside(box, k))
            : slotTasks(tasks, tree, t.scale, key ?? ''),
        ).filter((x) => x.id !== me.id)
    const at = list.findIndex((x) => x.id === t.id) + (zone === 'before' ? 0 : 1)
    const links = linkChanges(tasks, {
      id: me.id,
      mode: inside ? 'nest' : zone === 'link' ? 'link' : 'line',
      prev: list[at - 1]?.id ?? null,
      next: list[at]?.id ?? null,
      release: false,
    })
    list.splice(at, 0, me)
    const sorts = placeSorts(
      list.map((x) => ({ id: x.id, sort: x.sort_order })),
      me.id,
    )
    for (const x of list) {
      const v = sorts.get(x.id)
      if (v !== undefined && x.id !== me.id) actions.setSort(x, v)
    }
    if (me.scale === t.scale && me.scale !== 'day' && key && taskPeriod(me) !== key) actions.moveTask(me, key)
    actions.patchTask(me.id, {
      parent_id: parent,
      sort_order: inside ? endSort() : (sorts.get(me.id) ?? endSort()),
      ...(links.has(me.id) ? { after_id: links.get(me.id) ?? null } : {}),
    })
    for (const [id, after] of links) if (id !== me.id) actions.patchTask(id, { after_id: after })
  }

  const ctx: PlanCtx = {
    drop,
    over: (e, t) => {
      const z = zoneOf(e, t)
      e.stopPropagation()
      if (z) e.preventDefault()
      if (over) setOver(null)
      if (z?.id !== drop?.id || z?.zone !== drop?.zone) setDrop(z)
    },
    put: (e, t) => {
      e.preventDefault()
      e.stopPropagation()
      const z = zoneOf(e, t)
      const me = dragged()
      const turn = !!me && turns(me, t.scale)
      setDrop(null)
      setDrag(null)
      if (z && me) place(me, t, z.zone, turn)
    },
    tree,
    stats,
    today,
    actions,
    onOpen,
    collapsed,
    toggle: (id) =>
      setCollapsed((prev) => {
        const n = new Set(prev)
        if (n.has(id)) n.delete(id)
        else n.add(id)
        return n
      }),
    point: setPointed,
  }

  /** 칸(기간·날짜) 위에 놓기. run이 null을 돌려주면 놓을 수 없다 */
  const target = (id: string, run: (me: Task) => (() => void) | null) => ({
    onDragOver: (e: React.DragEvent) => {
      const me = dragged()
      const ok = me && run(me)
      e.stopPropagation()
      if (ok) e.preventDefault()
      if (drop) setDrop(null)
      if (over !== (ok ? id : null)) setOver(ok ? id : null)
    },
    onDrop: (e: React.DragEvent) => {
      e.stopPropagation()
      const me = dragged()
      const go = me && run(me)
      setOver(null)
      setDrag(null)
      if (!go) return
      e.preventDefault()
      go()
    },
  })
  const slot = (scale: Scale, key: string) =>
    target(key + scale, (me) => {
      if (turns(me, scale)) return () => makePlan(me, scale, key, tree, actions)
      if (me.scale !== scale) return null
      if (taskPeriod(me) !== key) return () => toPeriod(me, key)
      return linkedTo(me) ? () => release(me.id) : null
    })
  const lit = (id: string) => (over === id ? 'outline-2 outline-accent' : '')

  /** 이번 기간보다 앞선 칸에 남은 계획을 이어서 하는 단추 */
  const leftover = (scale: 'week' | 'month' | 'year', now: string) => {
    const left = tasks.filter((t) => {
      const p = t.scale === scale && t.status === 'todo' ? taskPeriod(t) : null
      return p !== null && p < now
    })
    return left.length > 0 ? (
      <button
        onClick={() => actions.moveMany(left, now)}
        title={left.map((t) => t.title).join(', ')}
        className="rounded-lg px-2 py-1.5 text-left text-xs text-sub hover:bg-card hover:text-accent md:px-3"
      >
        지난 계획 {left.length}개 이어서 하기
      </button>
    ) : null
  }

  const section = (scale: 'month' | 'year', key: string, now: string, word: string) => {
    const list = slotTasks(tasks, tree, scale, key)
    return (
      <>
        {list.length > 0 && <PlanList list={list} ctx={ctx} />}
        <QuickAdd
          hint={key === now ? `${word} 이루고 싶은 것` : '계획 추가'}
          onAdd={(title) => actions.addNode({ title, scale, key, sort_order: endSort() })}
        />
        {key === now && leftover(scale, now)}
      </>
    )
  }

  const thisWeek = weekStart(today)
  const thisMonth = monthStart(today)
  const m = parseDate(month)

  /** 목표가 있는 주만 카드를 만든다 */
  const cards = weeks
    .map((w, i) => ({ w, i, list: slotTasks(tasks, tree, 'week', w) }))
    .filter((c) => c.list.length > 0 || writing === c.w || carrying)

  const dayCell = (d: string) => {
    const s = byDate.get(d)
    const all = s && s.done === s.total
    // 좁은 화면에서는 한 주가 통째로 단추 하나라서 날짜는 그 안의 칸이다
    const Cell = big ? 'button' : 'span'
    return (
      <Cell
        key={d}
        data-day={d}
        onClick={big ? () => onDay(d) : undefined}
        title={`${monthDay(d)}(${weekdayKo(d)})${s ? ` 할 일 ${s.done}/${s.total}` : ''}`}
        {...target(d, (me) => {
          if (me.scale === 'life') return null
          // 지난 날짜에는 새 할 일을 만들지 않는다
          if (me.scale !== 'day' && d < today) return null
          if (me.scale !== 'day')
            return () =>
              actions.addNode({ title: me.title, scale: 'day', key: d, parent_id: me.id, sort_order: endSort() })
          // 끝내지 않은 할 일은 지난 날짜로 옮기지 않는다
          return me.scheduled_date === d || (d < today && me.status === 'todo') ? null : () => actions.moveTask(me, d)
        })}
        className={`flex h-7 min-w-0 flex-col items-center justify-center rounded-md text-[10px] hover:bg-accent/10 md:h-8 md:rounded-lg md:text-xs ${
          d === today ? 'bg-accent! font-bold text-on-accent' : all ? 'bg-done' : dayTone(parseDate(d).getDay())
        } ${monthStart(d) === month ? '' : 'opacity-40'} ${related.has(d) ? 'outline-2 outline-flame' : lit(d)}`}
      >
        {parseDate(d).getDate()}
        <span
          className={`mt-0.5 h-[3px] w-3 overflow-hidden rounded-full md:h-1 md:w-4 ${
            s ? (d === today ? 'bg-on-accent/35' : 'bg-line') : ''
          }`}
        >
          {s && (
            <span
              className={`block h-full ${d === today ? 'bg-on-accent' : 'bg-accent'}`}
              style={{ width: `${(s.done / s.total) * 100}%` }}
            />
          )}
        </span>
      </Cell>
    )
  }

  const weekDays = (w: string) => Array.from({ length: 7 }, (_, k) => dayCell(addDays(w, k)))

  return (
    <section
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return
        setDrop(null)
        setOver(null)
      }}
      onDragEnd={() => {
        setDrop(null)
        setOver(null)
      }}
      className="min-h-0 flex-1 overflow-y-auto px-[max(0.75rem,calc(50%-26rem))] py-3"
    >
      <details className="mb-2 rounded-2xl border border-line bg-card/60 px-3 py-2">
        <summary className="cursor-pointer select-none text-sm font-semibold text-sub">
          인생 목표 <span className="font-normal">{lifeCount || ''}</span>
        </summary>
        <div className="space-y-2 pt-2">
          {stages.map((st) => {
            const list = slotTasks(tasks, tree, 'life', st)
            if (!list.length) return null
            return (
              <div key={st} {...slot('life', st)} className={`rounded-xl ${lit(`${st}life`)}`}>
                <p className="mb-1 px-1 text-xs text-sub">{st}</p>
                <PlanList list={list} ctx={ctx} />
              </div>
            )
          })}
          <div className="flex flex-wrap items-center gap-1.5">
            {stages.map((st) => (
              <button
                key={st}
                onClick={() => setStage(st)}
                aria-pressed={stage === st}
                className={`rounded-full px-3 py-1 text-xs ${
                  stage === st ? 'bg-accent text-on-accent' : 'border border-line bg-paper text-sub'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
          <QuickAdd
            hint={`${stage}에 이루고 싶은 것`}
            onAdd={(title) => actions.addNode({ title, scale: 'life', key: stage, sort_order: endSort() })}
          />
        </div>
      </details>

      <div
        {...slot('year', year)}
        className={`mb-2 rounded-2xl border border-line bg-card/60 p-2 md:p-3 ${lit(`${year}year`)}`}
      >
        <div className="mb-2 flex items-center md:gap-1">
          <PageButton label="이전 해" onClick={() => setMonth(shiftKey('year', year, -1).slice(0, 4) + month.slice(4))}>
            <IconChevronLeft />
          </PageButton>
          <h2 className="shrink-0 text-base font-bold md:text-lg">
            {m.getFullYear()}
            <span className="hidden md:inline">년</span>
          </h2>
          <PageButton label="다음 해" onClick={() => setMonth(shiftKey('year', year, 1).slice(0, 4) + month.slice(4))}>
            <IconChevronRight />
          </PageButton>
          <div className="grid min-w-0 flex-1 grid-cols-12 max-[339px]:grid-cols-6 md:ml-1 md:gap-1">
            {Array.from({ length: 12 }, (_, i) => {
              const key = shiftKey('month', year, i)
              const list = tasks.filter((t) => t.scale === 'month' && t.target_month === key && t.status !== 'dropped')
              const done = list.filter((t) => t.status === 'done').length
              return (
                <button
                  key={key}
                  onClick={() => setMonth(key)}
                  aria-pressed={key === month}
                  aria-label={`${i + 1}월`}
                  title={list.length ? `월간 계획 ${done}/${list.length}` : undefined}
                  {...target(`chip${key}`, (me) =>
                    me.scale === 'month' && taskPeriod(me) !== key ? () => toPeriod(me, key) : null,
                  )}
                  className={`relative flex h-8 flex-col items-center justify-center rounded-lg text-xs before:absolute before:inset-x-0 before:-inset-y-1 before:content-[''] ${
                    key === month
                      ? 'bg-accent font-bold text-on-accent'
                      : `hover:bg-paper ${key === thisMonth ? 'font-bold text-accent' : 'text-sub'}`
                  } ${lit(`chip${key}`)}`}
                >
                  <span>
                    {i + 1}
                    <span className="hidden md:inline">월</span>
                  </span>
                  <span
                    className={`h-1 w-1 rounded-full ${
                      list.length === 0 ? '' : key === month ? 'bg-on-accent' : 'bg-accent'
                    }`}
                  />
                </button>
              )
            })}
          </div>
        </div>
        {section('year', year, yearStart(today), '올해')}
      </div>

      <div
        {...slot('month', month)}
        className={`mb-3 rounded-2xl border-2 border-accent/30 bg-card/60 p-2 md:p-3 ${lit(`${month}month`)}`}
      >
        <div className="mb-2 flex items-center gap-1">
          <PageButton label="이전 달" onClick={() => setMonth(shiftKey('month', month, -1))}>
            <IconChevronLeft />
          </PageButton>
          <h2 className="text-2xl font-bold">{m.getMonth() + 1}월</h2>
          <PageButton label="다음 달" onClick={() => setMonth(shiftKey('month', month, 1))}>
            <IconChevronRight />
          </PageButton>
          {month !== thisMonth && (
            <button
              onClick={() => setMonth(thisMonth)}
              className="ml-auto rounded-full bg-accent px-4 py-1.5 text-sm font-bold text-on-accent hover:bg-accent-hover"
            >
              이번 달
            </button>
          )}
        </div>
        {section('month', month, thisMonth, '이번 달에')}
      </div>

      <div ref={board} className="relative flex items-start gap-6 max-[339px]:flex-col max-[339px]:gap-3 md:gap-14">
        <div className="shrink-0 rounded-xl border border-line bg-card/60 p-1 md:rounded-2xl md:p-2">
          <div className="grid grid-cols-[repeat(7,1.0625rem)_1.375rem] text-center text-[10px] text-sub md:grid-cols-[repeat(7,2rem)_2rem] md:text-[11px]">
            {WEEKDAYS.map((w, i) => (
              <span key={w} className={dayTone(i)}>
                {w}
              </span>
            ))}
          </div>
          {weeks.map((w, i) => (
            <div
              key={w}
              data-week={w}
              {...slot('week', w)}
              className={`grid grid-cols-[repeat(7,1.0625rem)_1.375rem] rounded-lg md:grid-cols-[repeat(7,2rem)_2rem] ${
                w === thisWeek ? 'bg-today outline-1 -outline-offset-1 outline-accent/40' : ''
              } ${lit(`${w}week`)}`}
            >
              {big ? (
                weekDays(w)
              ) : (
                <button
                  onClick={(e) => {
                    const day = (e.target as HTMLElement).closest<HTMLElement>('[data-day]')?.dataset.day
                    onDay(day ?? (w === thisWeek ? today : w))
                  }}
                  aria-label={`${monthDay(w)} ~ ${monthDay(addDays(w, 6))} 일일계획 보기`}
                  className="col-span-7 grid grid-cols-7 rounded-lg active:bg-accent/15"
                >
                  {weekDays(w)}
                </button>
              )}
              <button
                onClick={() => setWriting(w)}
                title={`${i + 1}주차 목표 추가`}
                aria-label={`${i + 1}주차 목표 추가`}
                className="relative flex h-7 items-center justify-center rounded-lg text-sub before:absolute before:inset-y-0 before:-right-5 before:left-0 before:content-[''] md:before:content-none hover:bg-accent/10 hover:text-accent md:h-8"
              >
                <IconPlus className="h-3.5 w-3.5 md:h-4 md:w-4" />
              </button>
            </div>
          ))}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-2 max-[339px]:w-full">
          {cards.map(({ w, i, list }) => (
            <div
              key={w}
              data-week-card={w}
              {...slot('week', w)}
              className={`rounded-2xl border p-1.5 md:p-2 ${
                w === thisWeek ? 'border-accent/60 bg-today' : 'border-line bg-card/60'
              } ${lit(`${w}week`)}`}
            >
              <div className="flex flex-wrap items-baseline gap-x-2 px-1 py-0.5">
                <h3 className="text-sm font-bold md:text-base">{i + 1}주차</h3>
                <span className="text-[11px] text-sub md:text-xs">
                  {monthDay(w)} ~ {monthDay(addDays(w, 6))}
                </span>
                <span className={`hidden text-xs md:inline ${w === thisWeek ? 'font-bold text-accent' : 'text-sub'}`}>
                  {weekRelative(w, today)}
                </span>
              </div>
              {list.length > 0 && <PlanList list={list} ctx={ctx} />}
              {writing === w && (
                <QuickAdd
                  key={w}
                  autoFocus
                  hint="주간 목표"
                  onAdd={(title) => actions.addNode({ title, scale: 'week', key: w, sort_order: endSort() })}
                  onLeave={() => setWriting((v) => (v === w ? null : v))}
                />
              )}
            </div>
          ))}
          {cards.length === 0 && (
            <p className="px-1 py-2 text-sm text-sub">달력의 + 를 누르면 그 주의 목표를 적을 수 있습니다.</p>
          )}
          {month === thisMonth && leftover('week', thisWeek)}
        </div>
        <WeekArrows boxRef={board} />
      </div>
    </section>
  )
}
