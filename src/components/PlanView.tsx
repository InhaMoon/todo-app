import { useMemo, useState } from 'react'
import type { Actions } from '../hooks/useAppData'
import { addDays, monthDay, monthStart, parseDate, weekRelative, weekStart, weekdayKo, yearStart } from '../lib/dates'
import { chainTasks, linkChanges, releaseLinks } from '../lib/chain'
import { getDrag, pulledRight, setDrag } from '../lib/dnd'
import { canHold, holder, monthWeeks, shownInside, slotTasks } from '../lib/plan'
import { endSort, placeSorts } from '../lib/sort'
import { DEFAULT_STAGES, descendants, shiftKey, taskPeriod, type Stat, type Tree } from '../lib/tree'
import type { Scale, Task } from '../lib/types'
import { IconChevronLeft, IconChevronRight } from './Icons'
import PlanList, { type PlanCtx, type Zone } from './PlanRow'

interface Props {
  tasks: Task[]
  tree: Tree
  stats: Map<string, Stat>
  today: string
  actions: Actions
  onOpen: (t: Task) => void
  onDay: (date: string) => void
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']
const dayTone = (i: number) => (i === 0 ? 'text-danger' : i === 6 ? 'text-sat' : '')

function QuickAdd({ hint, onAdd }: { hint: string; onAdd: (title: string) => void }) {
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
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder={`+ ${hint}`}
        aria-label={hint}
        className="w-full rounded-lg border border-transparent bg-transparent px-3 py-2 text-sm outline-none transition-colors placeholder:text-sub hover:border-line focus:border-accent focus:bg-card"
      />
    </form>
  )
}

function PageButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sub hover:bg-card hover:text-ink"
    >
      {children}
    </button>
  )
}

/** 작은 달력 옆에 주간 계획을, 위에 월간·연간 계획을 크게 놓는 화면 */
export default function PlanView({ tasks, tree, stats, today, actions, onOpen, onDay }: Props) {
  const [month, setMonth] = useState(() => monthStart(today))
  const [stage, setStage] = useState(DEFAULT_STAGES[0])
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set())
  const [drop, setDrop] = useState<PlanCtx['drop']>(null)
  /** 끌고 있는 항목이 올라간 칸 (기간 또는 날짜) */
  const [over, setOver] = useState<string | null>(null)
  const [pointed, setPointed] = useState<string | null>(null)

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
    return d?.plan ? tree.byId.get(d.id) : undefined
  }
  const linkedTo = (me: Task) => !!me.after_id || tasks.some((x) => x.after_id === me.id)

  /** 같은 단위: 위/아래 끝 = 순서, 가운데 왼쪽 = 하위로, 가운데 오른쪽 = 이어서. 더 큰 단위 위 = 하위로 */
  const zoneOf = (e: React.DragEvent, t: Task): PlanCtx['drop'] => {
    const d = getDrag()
    const me = dragged()
    if (!d || !me) return null
    const r = e.currentTarget.getBoundingClientRect()
    const right = e.clientX >= r.left + r.width / 2
    if (me.id === t.id) return linkedTo(me) ? { id: t.id, zone: pulledRight(d, e.clientX, r) ? 'release' : 'keep' } : null
    if (descendants(tree, me.id).has(t.id) || !canHold(t, me)) return null
    if (me.after_id === t.id && right) return { id: t.id, zone: 'release' }
    if (t.scale !== me.scale) return me.parent_id === t.id ? null : { id: t.id, zone: 'hold' }
    const f = (e.clientY - r.top) / r.height
    const openKids = !collapsed.has(t.id) && (tree.children.get(t.id) ?? []).some((k) => shownInside(t, k))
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

  const place = (me: Task, t: Task, zone: Zone) => {
    if (zone === 'keep') return
    if (zone === 'release') return release(me.id)
    const inside = zone === 'nest' || zone === 'hold'
    const box = holder(tree, t)
    const key = taskPeriod(t)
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
      setDrop(null)
      setDrag(null)
      if (z && me) place(me, t, z.zone)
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
      if (me.scale !== scale) return null
      if (taskPeriod(me) !== key) return () => toPeriod(me, key)
      return linkedTo(me) ? () => release(me.id) : null
    })
  const lit = (id: string) => (over === id ? 'outline-2 outline-accent' : '')

  const section = (scale: 'week' | 'month' | 'year', key: string, now: string, word: string) => {
    const list = slotTasks(tasks, tree, scale, key)
    const cur = key === now
    const left = cur
      ? tasks.filter((t) => {
          const p = t.scale === scale && t.status === 'todo' ? taskPeriod(t) : null
          return p !== null && p < now
        })
      : []
    return (
      <>
        {list.length > 0 && <PlanList list={list} ctx={ctx} />}
        {(scale !== 'week' || key >= now || list.length > 0) && (
          <QuickAdd
          hint={cur ? `${word} 이루고 싶은 것` : '계획 추가'}
          onAdd={(title) => actions.addNode({ title, scale, key, sort_order: endSort() })}
        />
        )}
        {left.length > 0 && (
          <button
            onClick={() => actions.moveMany(left, now)}
            title={left.map((t) => t.title).join(', ')}
            className="rounded-lg px-3 py-1.5 text-xs text-sub hover:bg-card hover:text-accent"
          >
            지난 계획 {left.length}개 이어서 하기
          </button>
        )}
      </>
    )
  }

  const thisWeek = weekStart(today)
  const thisMonth = monthStart(today)
  const m = parseDate(month)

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

      <div {...slot('year', year)} className={`mb-2 rounded-2xl border border-line bg-card/60 p-3 ${lit(`${year}year`)}`}>
        <div className="mb-2 flex items-center gap-1">
          <PageButton label="이전 해" onClick={() => setMonth(shiftKey('year', year, -1).slice(0, 4) + month.slice(4))}>
            <IconChevronLeft />
          </PageButton>
          <h2 className="text-lg font-bold">{m.getFullYear()}년</h2>
          <PageButton label="다음 해" onClick={() => setMonth(shiftKey('year', year, 1).slice(0, 4) + month.slice(4))}>
            <IconChevronRight />
          </PageButton>
          <div className="ml-1 grid min-w-0 flex-1 grid-cols-6 gap-1 sm:grid-cols-12">
            {Array.from({ length: 12 }, (_, i) => {
              const key = shiftKey('month', year, i)
              const list = tasks.filter((t) => t.scale === 'month' && t.target_month === key && t.status !== 'dropped')
              const done = list.filter((t) => t.status === 'done').length
              return (
                <button
                  key={key}
                  onClick={() => setMonth(key)}
                  aria-pressed={key === month}
                  title={list.length ? `월간 계획 ${done}/${list.length}` : undefined}
                  {...target(`chip${key}`, (me) =>
                    me.scale === 'month' && taskPeriod(me) !== key ? () => toPeriod(me, key) : null,
                  )}
                  className={`flex h-8 flex-col items-center justify-center rounded-lg text-xs ${
                    key === month
                      ? 'bg-accent font-bold text-on-accent'
                      : `hover:bg-paper ${key === thisMonth ? 'font-bold text-accent' : 'text-sub'}`
                  } ${lit(`chip${key}`)}`}
                >
                  {i + 1}월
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
        className={`mb-3 rounded-2xl border-2 border-accent/30 bg-card/60 p-3 ${lit(`${month}month`)}`}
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

      <div className="mb-1 grid w-full grid-cols-7 text-center text-[11px] text-sub md:w-58" aria-hidden>
        {WEEKDAYS.map((w, i) => (
          <span key={w} className={dayTone(i)}>
            {w}
          </span>
        ))}
      </div>
      <ul className="space-y-2">
        {weeks.map((w, i) => {
          const days = Array.from({ length: 7 }, (_, k) => addDays(w, k))
          const sum = days.reduce(
            (a, d) => ({ done: a.done + (byDate.get(d)?.done ?? 0), total: a.total + (byDate.get(d)?.total ?? 0) }),
            { done: 0, total: 0 },
          )
          return (
            <li key={w} data-week={w} className="flex flex-col gap-1.5 md:flex-row md:gap-3">
              <div className="grid w-full shrink-0 grid-cols-7 self-start md:w-58 md:pt-2">
                {days.map((d) => {
                  const s = byDate.get(d)
                  const all = s && s.done === s.total
                  return (
                    <button
                      key={d}
                      data-day={d}
                      onClick={() => onDay(d)}
                      title={s ? `${monthDay(d)}(${weekdayKo(d)}) 할 일 ${s.done}/${s.total}` : `${monthDay(d)}(${weekdayKo(d)})`}
                      {...target(d, (me) => {
                        if (me.scale === 'life') return null
                        if (me.scale !== 'day')
                          return () =>
                            actions.addNode({
                              title: me.title,
                              scale: 'day',
                              key: d,
                              parent_id: me.id,
                              sort_order: endSort(),
                            })
                        return me.scheduled_date === d ? null : () => actions.moveTask(me, d)
                      })}
                      className={`mx-auto flex h-8 w-8 flex-col items-center justify-center rounded-lg text-xs hover:bg-accent/10 ${
                        d === today ? 'bg-accent! font-bold text-on-accent' : all ? 'bg-done' : dayTone(parseDate(d).getDay())
                      } ${monthStart(d) === month ? '' : 'opacity-40'} ${
                        related.has(d) ? 'outline-2 outline-flame' : lit(d)
                      }`}
                    >
                      {parseDate(d).getDate()}
                      <span
                        className={`mt-0.5 h-1 w-4 overflow-hidden rounded-full ${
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
                    </button>
                  )
                })}
              </div>
              <div
                {...slot('week', w)}
                className={`min-w-0 flex-1 rounded-2xl border p-2 ${
                  w === thisWeek ? 'border-accent/60 bg-today' : 'border-line bg-card/60'
                } ${lit(`${w}week`)}`}
              >
                <div className="flex items-baseline gap-2 px-1 py-0.5">
                  <h3 className="text-base font-bold">{i + 1}주차</h3>
                  <span className="text-xs text-sub">
                    {monthDay(w)} ~ {monthDay(days[6])}
                  </span>
                  <span className={`text-xs ${w === thisWeek ? 'font-bold text-accent' : 'text-sub'}`}>
                    {weekRelative(w, today)}
                  </span>
                  {sum.done > 0 && <span className="ml-auto text-xs text-sub">할 일 {sum.done}개 완료</span>}
                </div>
                {section('week', w, thisWeek, '이번 주에')}
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
