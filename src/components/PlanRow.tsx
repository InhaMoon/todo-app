import { Fragment, useState } from 'react'
import type { Actions } from '../hooks/useAppData'
import { chainTasks } from '../lib/chain'
import { setDrag } from '../lib/dnd'
import { useRecentDrops } from '../lib/drops'
import { shownInside } from '../lib/plan'
import { placeLabel, shiftKey, taskPeriod, type Stat, type Tree } from '../lib/tree'
import type { Task } from '../lib/types'
import AddChild from './AddChild'
import UndoDrop from './UndoDrop'
import { DropZones } from './DropHint'
import { BeforeLabel, Rolled } from './Family'
import LinkArrow from './LinkConnector'
import { IconArrowRight, IconCheck, IconChevronDown, IconPlus, IconTarget } from './Icons'

const NO_KIDS: Task[] = []

export type Zone = 'before' | 'after' | 'nest' | 'hold' | 'link' | 'release' | 'keep'

export interface PlanCtx {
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
  /** 마우스를 올린 계획. 달력에서 관련 날짜를 강조한다 */
  point: (id: string | null) => void
}

function PlanRow({ node, ctx, before, blocked }: { node: Task; ctx: PlanCtx; before?: Task; blocked?: boolean }) {
  const { tree, stats, today, actions } = ctx
  const kids = (tree.children.get(node.id) ?? NO_KIDS).filter((k) => shownInside(node, k))
  const dropped = useRecentDrops().items.has(node.id)
  const open = !ctx.collapsed.has(node.id)
  const [adding, setAdding] = useState(false)
  const s = stats.get(node.id)
  const per = taskPeriod(node)
  const done = node.status === 'done'
  const isDay = node.scale === 'day'
  const zone = ctx.drop?.id === node.id ? ctx.drop.zone : null
  const canNext = (node.scale === 'week' || node.scale === 'month' || node.scale === 'year') && per && !done
  const up = node.parent_id ? tree.byId.get(node.parent_id) : undefined
  const above = up && !isDay && !shownInside(up, node) ? up : undefined

  if (dropped)
    return (
      <li className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2">
        <UndoDrop task={node} />
      </li>
    )

  const icon =
    'flex h-9 w-7 shrink-0 md:w-9 items-center justify-center rounded-lg text-sub hover:bg-paper hover:text-accent active:scale-90'

  return (
    <li>
      <div
        data-plan-id={node.id}
        draggable={!done}
        onDragStart={(e) => {
          e.stopPropagation()
          e.dataTransfer.setData('text/plain', node.title)
          e.dataTransfer.effectAllowed = 'move'
          setDrag({ id: node.id, date: null, plan: true })
        }}
        onDragEnd={() => setDrag(null)}
        onDragOver={(e) => ctx.over(e, node)}
        onDrop={(e) => ctx.put(e, node)}
        onMouseEnter={() => ctx.point(node.id)}
        onMouseLeave={() => ctx.point(null)}
        className={`relative flex items-center gap-1 rounded-xl px-1.5 md:gap-1.5 md:px-2 ${isDay ? 'py-0.5' : 'border border-line py-1.5'} ${
          done ? 'bg-done' : `cursor-grab active:cursor-grabbing ${isDay ? '' : 'bg-card'}`
        } ${zone === 'hold' ? 'outline-2 outline-accent' : ''}`}
      >
        {(zone === 'nest' || zone === 'link' || zone === 'release' || zone === 'keep') && <DropZones mode={zone} />}
        {(zone === 'before' || zone === 'after') && (
          <span
            aria-hidden
            className={`pointer-events-none absolute inset-x-0 z-20 h-1 rounded-full bg-accent ${
              zone === 'before' ? '-top-1.5' : '-bottom-1.5'
            }`}
          />
        )}
        <button
          onClick={() => actions.toggleDone(node)}
          aria-label={done ? '완료 취소' : '완료'}
          className={`relative flex shrink-0 items-center justify-center rounded-full border-2 transition-all before:absolute before:-inset-2 before:content-[''] active:scale-90 ${
            isDay ? 'h-5 w-5' : 'h-6 w-6'
          } ${done ? 'border-accent bg-accent text-on-accent' : 'border-sub/50 hover:border-accent'}`}
        >
          {done && <IconCheck className={isDay ? 'h-3 w-3' : 'h-3.5 w-3.5'} />}
        </button>
        <button
          onClick={() => ctx.onOpen(node)}
          className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5 px-1 py-1 text-left"
        >
          <span className="min-w-0 flex-1 basis-28">
            {above && (
              <span className="mb-0.5 flex items-center gap-1 text-[11px] text-sub">
                <IconTarget className="h-3 w-3 shrink-0 text-accent" />
                <span className="truncate">{above.title}</span>
              </span>
            )}
            <span className="flex flex-wrap items-baseline gap-x-2">
              <span
                className={`min-w-0 break-words ${isDay ? 'text-[13px] md:text-sm' : 'text-sm font-medium leading-snug md:text-base'} ${
                  done ? 'text-ink/70 line-through' : blocked ? 'text-sub' : ''
                }`}
              >
                {node.title}
              </span>
              {isDay && <span className="shrink-0 text-[11px] text-sub">{placeLabel(node, today)}</span>}
              {!isDay && s && s.total > 1 && (
                <span className="shrink-0 text-xs text-sub">
                  {s.done}/{s.total}
                </span>
              )}
            </span>
            {before && <BeforeLabel task={before} today={today} />}
            {!isDay && s && s.total > 1 && (
              <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-line">
                <span
                  className="block h-full rounded-full bg-accent transition-all"
                  style={{ width: `${(s.done / s.total) * 100}%` }}
                />
              </span>
            )}
          </span>
          <Rolled task={node} />
        </button>
        {kids.length > 0 && (
          <button onClick={() => ctx.toggle(node.id)} aria-label={open ? '접기' : '펼치기'} className={icon}>
            <IconChevronDown className={`h-4 w-4 transition-transform ${open ? '' : '-rotate-90'}`} />
          </button>
        )}
        {canNext && (
          <button
            onClick={() => actions.moveTask(node, shiftKey(node.scale, per, 1))}
            title="다음 기간으로 옮기기"
            aria-label="다음 기간으로 옮기기"
            className={`${icon} max-md:hidden`}
          >
            <IconArrowRight className="h-5 w-5" />
          </button>
        )}
        {!isDay && !done && (
          <button
            onClick={() => setAdding((v) => !v)}
            title="하위 계획 추가"
            aria-label="하위 계획 추가"
            className={`${icon} max-md:hidden`}
          >
            <IconPlus className="h-5 w-5" />
          </button>
        )}
      </div>

      {(adding || (open && kids.length > 0)) && (
        <div className="ml-2 mt-1 space-y-1.5 border-l-2 border-accent/25 pl-1 md:ml-4 md:pl-2">
          {open && kids.length > 0 && <PlanList list={kids} ctx={ctx} tight />}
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

export default function PlanList({ list: raw, ctx, tight }: { list: Task[]; ctx: PlanCtx; tight?: boolean }) {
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
            {prev && (
              <li className={`flex items-center justify-center ${linked ? 'h-4' : tight ? 'h-1' : 'h-2'}`}>
                {linked && <LinkArrow />}
              </li>
            )}
            <PlanRow node={k} ctx={ctx} before={blocked && !linked ? pred : undefined} blocked={blocked} />
          </Fragment>
        )
      })}
    </ul>
  )
}
