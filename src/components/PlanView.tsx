import { Fragment, useMemo, useState } from 'react'
import type { Actions } from '../hooks/useAppData'
import { addDays, monthStart, weekStart, yearStart } from '../lib/dates'
import { chainTasks, linkChanges, releaseLinks } from '../lib/chain'
import { getDrag, pulledRight, setDrag } from '../lib/dnd'
import { useRecentDrops } from '../lib/drops'
import { endSort, placeSorts } from '../lib/sort'
import {
  DEFAULT_STAGES,
  SCALE_RANK,
  descendants,
  periodBadge,
  shiftKey,
  taskPeriod,
  type Stat,
  type Tree,
} from '../lib/tree'
import type { Scale, Task } from '../lib/types'
import AddChild from './AddChild'
import UndoDrop from './UndoDrop'
import { DropZones, ReleaseBadge } from './DropHint'
import { BeforeLabel } from './Family'
import LinkArrow from './LinkConnector'
import { IconArrowRight, IconCheck, IconChevronDown, IconPlus } from './Icons'

const NO_KIDS: Task[] = []

type Zone = 'before' | 'after' | 'nest' | 'link' | 'release' | 'keep'

interface Ctx {
  drop: { id: string; zone: Zone } | null
  over: (e: React.DragEvent, t: Task) => void
  put: (e: React.DragEvent, t: Task) => void
  tree: Tree
  stats: Map<string, Stat>
  today: string
  actions: Actions
  onOpen: (t: Task) => void
  collapsed: Set<string>
  toggle: (id: string) => void
}

function NodeRow({ node, ctx, before, blocked }: { node: Task; ctx: Ctx; before?: Task; blocked?: boolean }) {
  const { tree, stats, today, actions } = ctx
  const kids = tree.children.get(node.id) ?? NO_KIDS
  const dropped = useRecentDrops().items.has(node.id)
  const open = !ctx.collapsed.has(node.id)
  const [adding, setAdding] = useState(false)
  const s = stats.get(node.id)
  const per = taskPeriod(node)
  const done = node.status === 'done'
  const pct = s && s.total ? (s.done / s.total) * 100 : 0
  const zone = ctx.drop?.id === node.id ? ctx.drop.zone : null
  const canNext = (node.scale === 'week' || node.scale === 'month' || node.scale === 'year') && per && !done

  if (dropped)
    return (
      <li className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2">
        <UndoDrop task={node} />
      </li>
    )

  return (
    <li>
      <div
        data-plan-id={node.id}
        draggable={!done}
        onDragStart={(e) => {
          e.stopPropagation()
          e.dataTransfer.setData('text/plain', node.title)
          e.dataTransfer.effectAllowed = 'move'
          setDrag({ id: node.id, date: null, ghost: false, plan: true, x: e.clientX })
        }}
        onDragEnd={() => setDrag(null)}
        onDragOver={(e) => ctx.over(e, node)}
        onDrop={(e) => ctx.put(e, node)}
        className={`relative flex items-center gap-1.5 rounded-xl border bg-card px-2 py-2 ${done ? '' : 'cursor-grab active:cursor-grabbing'} ${
          blocked ? 'border-dashed border-line' : 'border-line'
        }`}
      >
        {zone && zone !== 'before' && zone !== 'after' && <DropZones mode={zone} own={getDrag()?.id === node.id} />}
        {(zone === 'before' || zone === 'after') && (
          <span
            aria-hidden
            className={`pointer-events-none absolute inset-x-0 z-20 h-1 rounded-full bg-accent ${
              zone === 'before' ? '-top-2' : '-bottom-2'
            }`}
          />
        )}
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
        <button
          onClick={() => actions.toggleDone(node)}
          aria-label="완료"
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition-all active:scale-90 ${
            done ? 'border-accent bg-accent text-on-accent' : 'border-sub/50 hover:border-accent'
          }`}
        >
          {done && <IconCheck className="h-3.5 w-3.5" />}
        </button>
        <button onClick={() => ctx.onOpen(node)} className="min-w-0 flex-1 px-1 text-left">
          <span className={`block truncate text-[15px] ${done ? 'text-sub line-through' : blocked ? 'text-sub' : ''}`}>
            {node.title}
          </span>
          {before && <BeforeLabel task={before} today={today} />}
          <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="rounded-full bg-accent/10 px-2 py-0.5 font-semibold text-accent">
              {periodBadge(node, today)}
            </span>
            {s && s.total > 1 && (
              <span className="text-sub">
                {s.done}/{s.total}
              </span>
            )}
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
          {open && kids.length > 0 && <SiblingList list={kids} ctx={ctx} />}
          {adding && (
            <AddChild
              parent={node}
              tree={tree}
              today={today}
              actions={actions}
              autoFocus
              onClose={() => setAdding(false)}
            />
          )}
        </div>
      )}
    </li>
  )
}

function SiblingList({ list: raw, ctx }: { list: Task[]; ctx: Ctx }) {
  const list = chainTasks(raw)
  return (
    <ul>
      {list.map((k, i) => {
        const prev = i > 0 ? list[i - 1] : null
        const linked = prev !== null && k.after_id === prev.id
        const pred = k.after_id ? ctx.tree.byId.get(k.after_id) : undefined
        const blocked = pred !== undefined && pred.status !== 'done' && k.status !== 'done'
        return (
          <Fragment key={k.id}>
            {prev && <li className="flex h-4 items-center justify-center">{linked && <LinkArrow />}</li>}
            <NodeRow node={k} ctx={ctx} before={blocked && !linked ? pred : undefined} blocked={blocked} />
          </Fragment>
        )
      })}
    </ul>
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

  const [drop, setDrop] = useState<{ id: string; zone: Zone } | null>(null)
  const [releasing, setReleasing] = useState(false)

  /** 카드 위/아래 끝 = 순서, 가운데 왼쪽 = 하위로, 가운데 오른쪽 = 이어서 */
  const zoneOf = (e: React.DragEvent, t: Task): { id: string; zone: Zone } | null => {
    const d = getDrag()
    const me = d?.plan ? tree.byId.get(d.id) : undefined
    if (!d || !me) return null
    const r = e.currentTarget.getBoundingClientRect()
    if (me.id === t.id) {
      if (!me.after_id && !tasks.some((x) => x.after_id === me.id)) return null
      return { id: t.id, zone: pulledRight(d, e.clientX, r) ? 'release' : 'keep' }
    }
    if (descendants(tree, me.id).has(t.id)) return null
    if (me.after_id === t.id && e.clientX >= r.left + r.width / 2) return { id: t.id, zone: 'release' }
    const f = (e.clientY - r.top) / r.height
    const fits = (p: Task | undefined) => !p || SCALE_RANK[p.scale] >= SCALE_RANK[me.scale]
    const up = t.parent_id ? tree.byId.get(t.parent_id) : undefined
    const openKids = !collapsed.has(t.id) && (tree.children.get(t.id)?.length ?? 0) > 0
    const zone: Zone =
      f < 0.25 ? 'before' : f > 0.75 && !openKids ? 'after' : e.clientX < r.left + r.width / 2 ? 'nest' : 'link'
    if (zone === 'nest') return fits(t) ? { id: t.id, zone } : null
    if (!fits(up) || (!up && me.scale === 'day')) return null
    // 최상위에서 단위가 다르면 순서·연속이 없고, 상위에서 빼내는 것만 가능
    if (!up && me.scale !== t.scale && (zone === 'link' || !me.parent_id)) return null
    return { id: t.id, zone }
  }

  const release = (id: string) => {
    for (const [k, after] of releaseLinks(tasks, id)) actions.patchTask(k, { after_id: after })
  }

  const place = (me: Task, t: Task, zone: Zone) => {
    if (zone === 'keep') return
    if (zone === 'release') return release(me.id)
    const rest = (l: Task[]) => chainTasks(l).filter((x) => x.id !== me.id)
    const parent = zone === 'nest' ? t.id : t.parent_id && tree.byId.has(t.parent_id) ? t.parent_id : null
    const alone = zone === 'nest' || (!parent && me.scale !== t.scale)
    const list = alone ? [] : rest(parent ? (tree.children.get(parent) ?? []) : sorted(t.scale))
    const at = list.findIndex((x) => x.id === t.id) + (zone === 'before' ? 0 : 1)
    const links = linkChanges(tasks, {
      id: me.id,
      mode: alone ? 'nest' : zone === 'link' ? 'link' : 'line',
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
    actions.patchTask(me.id, {
      parent_id: parent,
      sort_order: alone ? endSort() : (sorts.get(me.id) ?? endSort()),
      ...(links.has(me.id) ? { after_id: links.get(me.id) ?? null } : {}),
    })
    for (const [id, after] of links) if (id !== me.id) actions.patchTask(id, { after_id: after })
  }

  /** 카드 바깥의 빈 곳에 놓으면 연속이 풀린다 */
  const outside = (e: React.DragEvent): Task | null => {
    const d = getDrag()
    const me = d?.plan ? tree.byId.get(d.id) : undefined
    if (!me || (e.target as HTMLElement).closest('[data-plan-id]')) return null
    return me.after_id || tasks.some((t) => t.after_id === me.id) ? me : null
  }

  const ctx: Ctx = {
    drop,
    over: (e, t) => {
      const z = zoneOf(e, t)
      if (z) e.preventDefault()
      if (z?.id !== drop?.id || z?.zone !== drop?.zone) setDrop(z)
    },
    put: (e, t) => {
      e.preventDefault()
      const z = zoneOf(e, t)
      const me = tree.byId.get(getDrag()?.id ?? '')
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
    <section
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return
        setDrop(null)
        setReleasing(false)
      }}
      onDragEnd={() => {
        setDrop(null)
        setReleasing(false)
      }}
      onDragOver={(e) => {
        const me = outside(e)
        if (me) e.preventDefault()
        if (me && drop) setDrop(null)
        if (!!me !== releasing) setReleasing(!!me)
      }}
      onDrop={(e) => {
        const me = outside(e)
        setReleasing(false)
        if (!me) return
        e.preventDefault()
        setDrag(null)
        release(me.id)
      }}
      className="min-h-0 flex-1 space-y-4 overflow-y-auto px-[max(0.75rem,calc(50%-17.25rem))] py-3"
    >
      {releasing && (
        <div className="pointer-events-none sticky top-6 z-30 h-0">
          <ReleaseBadge />
        </div>
      )}
      <form onSubmit={submit} className="space-y-2 rounded-2xl border border-line bg-card p-3">
        <p className="text-xs font-semibold text-sub">언제까지 이루고 싶나요?</p>
        <div className="flex flex-wrap gap-1.5">
          {opts.map((o) => (
            <button
              type="button"
              key={o.id}
              onClick={() => setOptId(o.id)}
              className={`rounded-full px-3 py-1.5 text-sm transition-colors ${
                optId === o.id ? 'bg-accent text-on-accent' : 'border border-line bg-paper text-sub hover:text-ink'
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
                  stage === st ? 'bg-ink text-paper' : 'border border-line bg-paper text-sub'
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
            <SiblingList list={list} ctx={ctx} />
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
