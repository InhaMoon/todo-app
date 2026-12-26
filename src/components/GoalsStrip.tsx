import { useState } from 'react'
import type { Actions } from '../hooks/useAppData'
import { monthStart, weekStart } from '../lib/dates'
import type { Stat } from '../lib/tree'
import type { Task } from '../lib/types'
import { IconCheck, IconChevronDown } from './Icons'

interface Props {
  tasks: Task[]
  focus: string
  stats: Map<string, Stat>
  actions: Actions
  onOpen: (t: Task) => void
}

/** 플래너 위에서 이번 주/이번 달 목표를 한눈에 보여주는 접이식 패널 */
export default function GoalsStrip({ tasks, focus, stats, actions, onOpen }: Props) {
  const [open, setOpen] = useState(false)
  const wk = weekStart(focus)
  const mo = monthStart(focus)
  const weekly = tasks.filter((t) => t.scale === 'week' && t.status !== 'dropped' && t.target_week === wk)
  const monthly = tasks.filter((t) => t.scale === 'month' && t.status !== 'dropped' && t.target_month === mo)
  const count = (l: Task[]) => `${l.filter((t) => t.status === 'done').length}/${l.length}`

  const row = (t: Task) => {
    const s = stats.get(t.id)
    return (
      <li key={t.id} className="flex items-center gap-2 py-1">
        <button
          onClick={() => actions.toggleDone(t)}
          aria-label="완료"
          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
            t.status === 'done' ? 'border-accent bg-accent text-white' : 'border-sub/50'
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
    <div className="mx-auto w-full border-b border-line px-3 py-1.5 md:max-w-xl">
      <button onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between text-xs text-sub">
        <span>
          이번 주 목표 <b className="text-ink">{count(weekly)}</b> · 이번 달 목표 <b className="text-ink">{count(monthly)}</b>
        </span>
        <IconChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="space-y-2 pb-1 pt-2">
          <div>
            <p className="text-[11px] font-semibold text-sub">주간</p>
            <ul>{weekly.map(row)}</ul>
            {weekly.length === 0 && <p className="py-1 text-xs text-sub">계획 탭에서 주간 목표를 추가하세요</p>}
          </div>
          <div>
            <p className="text-[11px] font-semibold text-sub">월간</p>
            <ul>{monthly.map(row)}</ul>
            {monthly.length === 0 && <p className="py-1 text-xs text-sub">계획 탭에서 월간 목표를 추가하세요</p>}
          </div>
        </div>
      )}
    </div>
  )
}
