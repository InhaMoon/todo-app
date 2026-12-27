import { useState } from 'react'
import type { Actions } from '../hooks/useAppData'
import { monthStart, weekStart } from '../lib/dates'
import { linkChanges } from '../lib/chain'
import { getDrag, setDrag } from '../lib/dnd'
import { holder, shownInside } from '../lib/plan'
import type { Stat, Tree } from '../lib/tree'
import type { Task } from '../lib/types'
import { IconCheck, IconChevronDown } from './Icons'

interface Props {
  tasks: Task[]
  tree: Tree
  focus: string
  stats: Map<string, Stat>
  actions: Actions
  onOpen: (t: Task) => void
  onPlan: () => void
}

/** 일일계획 위에서 이번 주/이번 달 목표를 한눈에 보여주는 접이식 패널 */
export default function GoalsStrip({ tasks, tree, focus, stats, actions, onOpen, onPlan }: Props) {
  const [open, setOpen] = useState(false)
  const [hover, setHover] = useState<string | null>(null)
  const wk = weekStart(focus)
  const mo = monthStart(focus)
  const weekly = tasks.filter(
    (t) => t.scale === 'week' && t.status !== 'dropped' && t.target_week === wk && !holder(tree, t),
  )
  const monthly = tasks.filter(
    (t) => t.scale === 'month' && t.status !== 'dropped' && t.target_month === mo && !holder(tree, t),
  )
  const count = (l: Task[]) => `${l.filter((t) => t.status === 'done').length}/${l.length}`

  /** 할 일을 목표 위에 놓으면 그 목표의 하위가 된다 */
  const dropInto = (t: Task) => ({
    onDragOver: (e: React.DragEvent) => {
      const d = getDrag()
      if (!d || d.plan || d.id === t.id) return
      e.preventDefault()
      setHover(t.id)
    },
    onDragLeave: () => setHover(null),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault()
      const d = getDrag()
      setHover(null)
      setDrag(null)
      if (!d) return
      for (const [id, after] of linkChanges(tasks, { id: d.id, mode: 'nest', prev: null, next: null, release: true }))
        actions.patchTask(id, { after_id: after })
      actions.patchTask(d.id, { parent_id: t.id })
    },
  })

  const empty = (name: string) => (
    <button onClick={onPlan} className="py-1 text-xs text-accent underline underline-offset-2">
      장기계획에서 {name} 목표 추가
    </button>
  )

  /** 목표와, 같은 기간에 든 그 하위 목표들 */
  const rows = (t: Task, depth = 0): React.ReactNode[] => [
    row(t, depth),
    ...(tree.children.get(t.id) ?? [])
      .filter((k) => k.scale !== 'day' && shownInside(t, k))
      .flatMap((k) => rows(k, depth + 1)),
  ]

  const row = (t: Task, depth: number) => {
    const s = stats.get(t.id)
    return (
      <li
        key={t.id}
        {...dropInto(t)}
        style={{ marginLeft: depth * 20 }}
        className={`flex items-center gap-2 rounded-lg px-1 py-1 ${
          hover === t.id ? 'bg-accent/20 outline-2 outline-accent' : t.status === 'done' ? 'bg-done' : ''
        }`}
      >
        <button
          onClick={() => actions.toggleDone(t)}
          aria-label="완료"
          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
            t.status === 'done' ? 'border-accent bg-accent text-on-accent' : 'border-sub/50'
          }`}
        >
          {t.status === 'done' && <IconCheck className="h-3 w-3" />}
        </button>
        <button
          onClick={() => onOpen(t)}
          className={`min-w-0 flex-1 truncate text-left text-sm ${t.status === 'done' ? 'text-sub line-through' : ''}`}
        >
          {t.title}
        </button>
        {s && s.total > 1 && (
          <span className="shrink-0 text-xs text-sub">
            {s.done}/{s.total}
          </span>
        )}
      </li>
    )
  }

  return (
    <div className="mx-auto w-full px-3 pb-1 pt-0.5 md:max-w-xl">
      <button
        onClick={() => setOpen((v) => !v)}
        onDragEnter={() => getDrag() && setOpen(true)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 rounded-xl border border-line bg-card px-3 py-2 text-xs text-sub shadow-sm transition-colors hover:border-accent hover:text-ink active:bg-accent/10"
      >
        <span className="flex min-w-0 flex-1 flex-wrap gap-x-3 text-left">
          <span className="whitespace-nowrap">
            이번 주 목표 <b className="text-ink">{count(weekly)}</b>
          </span>
          <span className="whitespace-nowrap">
            이번 달 목표 <b className="text-ink">{count(monthly)}</b>
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-0.5 font-semibold text-accent">
          {open ? '접기' : '펼치기'}
          <IconChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} />
        </span>
      </button>
      {open && (
        <div className="space-y-2 pb-1 pt-2">
          <div>
            <p className="text-[11px] font-semibold text-sub">주간</p>
            <ul>{weekly.flatMap((t) => rows(t))}</ul>
            {weekly.length === 0 && empty('주간')}
          </div>
          <div>
            <p className="text-[11px] font-semibold text-sub">월간</p>
            <ul>{monthly.flatMap((t) => rows(t))}</ul>
            {monthly.length === 0 && empty('월간')}
          </div>
        </div>
      )}
    </div>
  )
}
