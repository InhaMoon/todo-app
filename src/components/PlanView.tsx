import { useMemo, useState } from 'react'
import type { Actions } from '../hooks/useAppData'
import { addDays, monthStart, weekStart, yearStart } from '../lib/dates'
import {
  DEFAULT_STAGES,
  isSequential,
  periodBadge,
  shiftKey,
  taskPeriod,
  type Stat,
  type Tree,
} from '../lib/tree'
import type { Scale, Task } from '../lib/types'
import AddChild from './AddChild'
import { IconArrowRight, IconCheck, IconChevronDown, IconPlus } from './Icons'

const NO_KIDS: Task[] = []

interface Ctx {
  tree: Tree
  stats: Map<string, Stat>
  today: string
  actions: Actions
  onOpen: (t: Task) => void
  collapsed: Set<string>
  toggle: (id: string) => void
}

function NodeRow({ node, ctx, step, blocked }: { node: Task; ctx: Ctx; step?: number; blocked?: boolean }) {
  const { tree, stats, today, actions } = ctx
  const kids = tree.children.get(node.id) ?? NO_KIDS
  const seq = isSequential(kids)
  const open = !ctx.collapsed.has(node.id)
  const [adding, setAdding] = useState(false)
  const s = stats.get(node.id)
  const per = taskPeriod(node)
  const done = node.status === 'done'
  const pct = s && s.total ? (s.done / s.total) * 100 : 0
  const canNext = (node.scale === 'week' || node.scale === 'month' || node.scale === 'year') && per && !done

  return (
    <li>
      <div
        className={`flex items-center gap-1.5 rounded-xl border bg-card px-2 py-2 ${
          blocked ? 'border-dashed border-line opacity-60' : 'border-line'
        }`}
      >
        {kids.length > 0 ? (
          <button
            onClick={() => ctx.toggle(node.id)}
            aria-label={open ? '접기' : '펼치기'}
            className="flex h-8 w-6 shrink-0 items-center justify-center text-sub"
          >
            <IconChevronDown className={`h-4 w-4 transition-transform ${open ? '' : '-rotate-90'}`} />
          </button>
        ) : (
          <span className="w-1 shrink-0" />
        )}
        {step !== undefined && (
          <span
            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
              done ? 'bg-accent text-white' : blocked ? 'bg-line text-sub' : 'bg-accent/15 text-accent'
            }`}
          >
            {step + 1}
          </span>
        )}
        <button
          onClick={() => actions.toggleDone(node)}
          aria-label="완료"
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition-all active:scale-90 ${
            done ? 'border-accent bg-accent text-white' : 'border-sub/50 hover:border-accent'
          }`}
        >
          {done && <IconCheck className="h-3.5 w-3.5" />}
        </button>
        <button onClick={() => ctx.onOpen(node)} className="min-w-0 flex-1 px-1 text-left">
          <span className={`block truncate text-[15px] ${done ? 'text-sub line-through' : ''}`}>{node.title}</span>
          <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="rounded-full bg-accent/10 px-2 py-0.5 font-semibold text-accent">
              {periodBadge(node, today)}
            </span>
            {s && s.total > 1 && (
              <span className="text-sub">
                {s.done}/{s.total}
              </span>
            )}
            {node.rollover_count > 0 && <span className="font-semibold text-warn">↻ {node.rollover_count}</span>}
          </span>
          {s && s.total > 1 && (
            <span className="mt-1 block h-1 overflow-hidden rounded-full bg-line">
              <span className="block h-full rounded-full bg-accent transition-all" style={{ width: `${pct}%` }} />
            </span>
          )}
        </button>
        {canNext && (
          <button
            onClick={() => actions.moveTask(node, shiftKey(node.scale, per, 1))}
            title="다음 기간으로 미루기"
            aria-label="다음 기간으로 미루기"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-paper text-ink/70 hover:text-accent active:scale-90"
          >
            <IconArrowRight className="h-5 w-5" />
          </button>
        )}
        <button
          onClick={() => setAdding((v) => !v)}
          title="하위 계획 추가"
          aria-label="하위 계획 추가"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-paper text-ink/70 hover:text-accent active:scale-90"
        >
          <IconPlus className="h-5 w-5" />
        </button>
      </div>

      {(adding || (open && kids.length > 0)) && (
        <div className="ml-5 mt-1.5 space-y-1.5 border-l-2 border-accent/25 pl-3">
          {open && kids.length > 0 && seq && (
            <p className="text-[11px] font-semibold text-accent">↓ 순서대로 진행</p>
          )}
          {open && kids.length > 0 && (
            <ul className="space-y-1.5">
              {kids.map((k, i) => (
                <NodeRow
                  key={k.id}
                  node={k}
                  ctx={ctx}
                  step={seq ? i : undefined}
                  blocked={seq && i > 0 && kids[i - 1].status !== 'done' && k.status !== 'done'}
                />
              ))}
            </ul>
          )}
          {adding && <AddChild parent={node} tree={tree} today={today} actions={actions} autoFocus />}
        </div>
      )}
    </li>
  )
}

interface Props {
  tasks: Task[]
  tree: Tree
  stats: Map<string, Stat>
  today: string
  actions: Actions
  onOpen: (t: Task) => void
}

const SECTIONS: { scale: Scale; title: string }[] = [
  { scale: 'life', title: '인생 목표' },
  { scale: 'year', title: '연간 목표' },
  { scale: 'month', title: '월간 목표' },
  { scale: 'week', title: '주간 목표' },
]

export default function PlanView({ tasks, tree, stats, today, actions, onOpen }: Props) {
  const opts = useMemo(() => {
    const w = weekStart(today)
    const m = monthStart(today)
    const y = yearStart(today)
    return [
      { id: 'w0', label: '이번 주', scale: 'week' as Scale, key: w },
      { id: 'w1', label: '다음 주', scale: 'week' as Scale, key: addDays(w, 7) },
      { id: 'm0', label: '이번 달', scale: 'month' as Scale, key: m },
      { id: 'm1', label: '다음 달', scale: 'month' as Scale, key: shiftKey('month', m, 1) },
      { id: 'y0', label: '올해', scale: 'year' as Scale, key: y },
      { id: 'y1', label: '내년', scale: 'year' as Scale, key: shiftKey('year', y, 1) },
      { id: 'life', label: '평생', scale: 'life' as Scale, key: null as string | null },
    ]
  }, [today])

  const [optId, setOptId] = useState('w0')
  const [stage, setStage] = useState(DEFAULT_STAGES[0])
  const [title, setTitle] = useState('')
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set())

  const opt = opts.find((o) => o.id === optId) ?? opts[0]
  const stages = Array.from(
    new Set([...DEFAULT_STAGES, ...tasks.map((t) => t.life_stage).filter((x): x is string => !!x)]),
  )

  const roots = useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.scale !== 'day' &&
          t.status !== 'dropped' &&
          (!t.parent_id || !tree.byId.has(t.parent_id) || tree.byId.get(t.parent_id)?.status === 'dropped'),
      ),
    [tasks, tree],
  )

  const sorted = (scale: Scale) =>
    roots
      .filter((t) => t.scale === scale)
      .sort((a, b) => {
        const d = Number(a.status === 'done') - Number(b.status === 'done')
        if (d) return d
        const pa = taskPeriod(a) ?? ''
        const pb = taskPeriod(b) ?? ''
        if (scale === 'life') return stages.indexOf(pa) - stages.indexOf(pb) || a.sort_order - b.sort_order
        return pa.localeCompare(pb) || a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at)
      })

  const ctx: Ctx = {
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
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const t = title.trim()
    if (!t) return
    actions.addNode({ title: t, scale: opt.scale, key: opt.scale === 'life' ? stage : opt.key })
    setTitle('')
  }

  const total = roots.length

  return (
    <section className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-3">
      <form onSubmit={submit} className="space-y-2 rounded-2xl border border-line bg-card p-3">
        <p className="text-xs font-semibold text-sub">언제까지 이루고 싶나요?</p>
        <div className="flex flex-wrap gap-1.5">
          {opts.map((o) => (
            <button
              type="button"
              key={o.id}
              onClick={() => setOptId(o.id)}
              className={`rounded-full px-3 py-1.5 text-sm transition-colors ${
                optId === o.id ? 'bg-accent text-white' : 'border border-line bg-paper text-sub hover:text-ink'
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
        {opt.scale === 'life' && (
          <div className="flex flex-wrap gap-1.5">
            {stages.map((st) => (
              <button
                type="button"
                key={st}
                onClick={() => setStage(st)}
                className={`rounded-full px-3 py-1 text-xs ${
                  stage === st ? 'bg-ink text-white' : 'border border-line bg-paper text-sub'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        )}
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="목표를 적고 Enter"
          className="w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-sm outline-none focus:border-accent"
        />
      </form>

      {SECTIONS.map(({ scale, title: heading }) => {
        const list = sorted(scale)
        if (list.length === 0) return null
        return (
          <div key={scale}>
            <h3 className="mb-1.5 px-1 text-xs font-semibold text-sub">
              {heading} <span className="font-normal">{list.length}</span>
            </h3>
            <ul className="space-y-1.5">
              {list.map((n) => (
                <NodeRow key={n.id} node={n} ctx={ctx} />
              ))}
            </ul>
          </div>
        )
      })}

      {total === 0 && (
        <p className="px-2 py-8 text-center text-sm text-sub">
          아직 목표가 없습니다. 위에서 기간을 고르고 목표를 적어 보세요.
          <br />
          목표 오른쪽 <b>+</b>를 누르면 그 아래에 세부 계획을 만들 수 있습니다.
        </p>
      )}
    </section>
  )
}
