import { useState } from 'react'
import type { Actions } from '../hooks/useAppData'
import { dateTag } from '../lib/dates'
import {
  DEFAULT_STAGES,
  LOWER_SCALE,
  SCALE_LABEL,
  defaultKey,
  periodKeyOf,
  periodLabel,
  shiftKey,
  taskPeriod,
  type Stat,
  type Tree,
} from '../lib/tree'
import type { Scale, Task } from '../lib/types'
import {
  IconArrowRight,
  IconCheck,
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
  IconPlus,
} from './Icons'

const TABS: Scale[] = ['week', 'month', 'year', 'life']
const NO_KIDS: Task[] = []

interface Ctx {
  tree: Tree
  stats: Map<string, Stat>
  today: string
  actions: Actions
  onOpen: (t: Task) => void
  expanded: Set<string>
  toggle: (id: string) => void
  expand: (id: string) => void
}

function NodeRow({ node, depth, ctx }: { node: Task; depth: number; ctx: Ctx }) {
  const { tree, stats, today, actions } = ctx
  const kids = tree.children.get(node.id) ?? NO_KIDS
  const open = ctx.expanded.has(node.id)
  const [adding, setAdding] = useState(false)
  const [title, setTitle] = useState('')
  const s = stats.get(node.id)
  const per = taskPeriod(node)
  const done = node.status === 'done'
  const pred = node.after_id ? tree.byId.get(node.after_id) : undefined
  const waiting = pred !== undefined && pred.status !== 'done'
  const childScale = LOWER_SCALE[node.scale]
  const pct = s && s.total ? (s.done / s.total) * 100 : 0

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const t = title.trim()
    if (!t) return
    actions.addNode({ title: t, scale: childScale, key: defaultKey(childScale, node, today), parent_id: node.id })
    setTitle('')
    ctx.expand(node.id)
  }

  let meta = ''
  if (node.scale === 'day') meta = per ? dateTag(per, today) : '백로그'
  else if (node.scale !== 'life' && per) meta = periodLabel(node.scale, per, today).main
  else if (per) meta = per

  return (
    <li>
      <div
        style={{ marginLeft: depth * 14 }}
        className={`flex items-center gap-1.5 rounded-xl border border-line bg-card px-1.5 py-2 ${waiting ? 'opacity-70' : ''}`}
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
          <span className="w-6 shrink-0" />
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
          <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-sub">
            <span className="rounded bg-accent/10 px-1.5 font-semibold text-accent">{SCALE_LABEL[node.scale]}</span>
            {meta && <span>{meta}</span>}
            {s && s.total > 1 && (
              <span>
                {s.done}/{s.total}
              </span>
            )}
            {waiting && pred && <span className="text-warn">← {pred.title} 다음</span>}
            {node.rollover_count > 0 && <span className="font-semibold text-warn">↻ {node.rollover_count}</span>}
          </span>
          {s && s.total > 1 && (
            <span className="mt-1 block h-1 overflow-hidden rounded-full bg-line">
              <span className="block h-full rounded-full bg-accent transition-all" style={{ width: `${pct}%` }} />
            </span>
          )}
        </button>
        {node.scale !== 'day' && node.scale !== 'life' && per && !done && (
          <button
            onClick={() => actions.moveTask(node, shiftKey(node.scale, per, 1))}
            title="다음 기간으로 이월"
            aria-label="다음 기간으로 이월"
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
      {adding && (
        <form onSubmit={submit} style={{ marginLeft: depth * 14 + 28 }} className="mt-1.5">
          <input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={`하위 ${SCALE_LABEL[childScale]} 계획 (Enter로 추가)`}
            className="w-full rounded-lg border border-dashed border-accent bg-card px-3 py-2 text-sm outline-none"
          />
        </form>
      )}
      {open && kids.length > 0 && (
        <ul className="mt-1.5 space-y-1.5">
          {kids.map((k) => (
            <NodeRow key={k.id} node={k} depth={depth + 1} ctx={ctx} />
          ))}
        </ul>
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

export default function PlanView({ tasks, tree, stats, today, actions, onOpen }: Props) {
  const [scale, setScale] = useState<Scale>('week')
  const [keys, setKeys] = useState<Record<string, string>>(() => ({
    week: periodKeyOf('week', today),
    month: periodKeyOf('month', today),
    year: periodKeyOf('year', today),
    life: DEFAULT_STAGES[0],
  }))
  const [title, setTitle] = useState('')
  const [newStage, setNewStage] = useState('')
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set())

  const key = keys[scale]
  const nodes = tasks
    .filter((t) => t.scale === scale && t.status !== 'dropped' && taskPeriod(t) === key)
    .sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at))
  const stages = Array.from(
    new Set([...DEFAULT_STAGES, ...tasks.map((t) => t.life_stage).filter((x): x is string => !!x)]),
  )

  const ctx: Ctx = {
    tree,
    stats,
    today,
    actions,
    onOpen,
    expanded,
    toggle: (id) =>
      setExpanded((prev) => {
        const n = new Set(prev)
        if (n.has(id)) n.delete(id)
        else n.add(id)
        return n
      }),
    expand: (id) => setExpanded((prev) => new Set(prev).add(id)),
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const t = title.trim()
    if (!t) return
    actions.addNode({ title: t, scale, key })
    setTitle('')
  }

  const label = scale !== 'life' ? periodLabel(scale, key, today) : null

  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <div className="flex gap-1 px-3 pt-3">
        {TABS.map((sc) => (
          <button
            key={sc}
            onClick={() => setScale(sc)}
            className={`flex-1 rounded-lg py-2 text-sm font-medium transition-colors ${
              scale === sc ? 'bg-accent text-white' : 'border border-line bg-card text-sub hover:text-ink'
            }`}
          >
            {SCALE_LABEL[sc]}간
            {sc === 'life' ? '' : ''}
          </button>
        ))}
      </div>

      <div className="px-3 pt-3">
        {label ? (
          <div className="flex items-center justify-between rounded-xl border border-line bg-card px-2 py-1.5">
            <button
              aria-label="이전"
              onClick={() => setKeys((k) => ({ ...k, [scale]: shiftKey(scale, key, -1) }))}
              className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-paper"
            >
              <IconChevronLeft />
            </button>
            <button
              onClick={() => setKeys((k) => ({ ...k, [scale]: periodKeyOf(scale, today) }))}
              className="text-center"
            >
              <span className="block text-base font-bold">{label.main}</span>
              <span className="block text-xs text-sub">{label.rel}</span>
            </button>
            <button
              aria-label="다음"
              onClick={() => setKeys((k) => ({ ...k, [scale]: shiftKey(scale, key, 1) }))}
              className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-paper"
            >
              <IconChevronRight />
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-1.5">
              {stages.map((st) => (
                <button
                  key={st}
                  onClick={() => setKeys((k) => ({ ...k, life: st }))}
                  className={`rounded-full px-3.5 py-1.5 text-sm ${
                    key === st ? 'bg-ink text-white' : 'border border-line bg-card hover:bg-paper'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const v = newStage.trim()
                if (v) setKeys((k) => ({ ...k, life: v }))
                setNewStage('')
              }}
            >
              <input
                value={newStage}
                onChange={(e) => setNewStage(e.target.value)}
                placeholder="+ 새 인생 단계 (예: 40대, 은퇴 후)"
                className="w-full rounded-lg border border-dashed border-line bg-transparent px-3 py-2 text-sm outline-none focus:border-accent focus:bg-card"
              />
            </form>
          </div>
        )}
      </div>

      <form onSubmit={submit} className="px-3 pt-3">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={`+ ${scale === 'life' ? key : label?.main} 목표 추가`}
          className="w-full rounded-lg border border-dashed border-line bg-transparent px-3 py-2.5 text-sm outline-none focus:border-accent focus:bg-card"
        />
      </form>

      <ul className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 py-3">
        {nodes.map((n) => (
          <NodeRow key={n.id} node={n} depth={0} ctx={ctx} />
        ))}
        {nodes.length === 0 && (
          <li className="px-2 py-8 text-center text-sm text-sub">
            아직 목표가 없습니다. 위 입력창에 추가하세요.
            <br />
            목표 오른쪽 <b>+</b>로 하위 계획(주 → 일 등)을 만들면 위계가 이어집니다.
          </li>
        )}
      </ul>
    </section>
  )
}
