import { Fragment, memo, useState } from 'react'
import type { Actions } from '../hooks/useAppData'
import { monthDay, parseDate, relativeShort, weekdayRel } from '../lib/dates'
import { IconTarget } from './Icons'
import { groupedOrder, parentOf, type Tree } from '../lib/tree'
import type { Task } from '../lib/types'
import { IconArrowRight } from './Icons'
import TaskItem from './TaskItem'

export interface Ghost {
  key: string
  task: Task
  to: string
}

interface Props {
  date: string
  today: string
  tasks: Task[]
  ghosts: Ghost[]
  tree: Tree
  actions: Actions
  onOpen: (t: Task) => void
  onJump: (date: string) => void
  onDropTask: (taskId: string, date: string, beforeId: string | null) => void
}

function DayColumn({ date, today, tasks, ghosts, tree, actions, onOpen, onJump, onDropTask }: Props) {
  const [title, setTitle] = useState('')
  const [over, setOver] = useState(false)
  const [dropBefore, setDropBefore] = useState<string | null | undefined>(undefined)

  const todo = groupedOrder(
    tasks.filter((t) => t.status === 'todo'),
    tree,
  )
  const done = tasks.filter((t) => t.status === 'done')
  const dropped = tasks.filter((t) => t.status === 'dropped')
  const total = todo.length + done.length
  const pct = total ? Math.round((done.length / total) * 100) : 0
  const isToday = date === today
  const isPast = date < today
  const d = parseDate(date)

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const t = title.trim()
    if (!t) return
    actions.addTask(t, date)
    setTitle('')
  }

  const item = (t: Task, nested = false) => (
    <TaskItem key={t.id} task={t} today={today} actions={actions} nested={nested} onOpen={onOpen} />
  )

  return (
    <section
      data-date={date}
      onDragOver={(e) => {
        e.preventDefault()
        if (!over) setOver(true)
        const li = (e.target as HTMLElement).closest<HTMLElement>('[data-task-id]')
        if (li) {
          const r = li.getBoundingClientRect()
          const id = li.dataset.taskId ?? ''
          const idx = todo.findIndex((t) => t.id === id)
          const before = e.clientY < r.top + r.height / 2 ? id : (todo[idx + 1]?.id ?? null)
          setDropBefore(before)
        } else {
          setDropBefore(null)
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setOver(false)
          setDropBefore(undefined)
        }
      }}
      onDrop={(e) => {
        e.preventDefault()
        const before = dropBefore ?? null
        setOver(false)
        setDropBefore(undefined)
        const id = e.dataTransfer.getData('text/plain')
        if (id) onDropTask(id, date, before)
      }}
      className={`flex h-full shrink-0 basis-[84%] snap-center md:w-[320px] md:basis-[320px] flex-col rounded-2xl border p-3 transition-colors ${
        isToday ? 'border-accent/60 bg-accent/5' : 'border-line bg-paper'
      } ${over ? 'outline-2 outline-accent' : ''}`}
    >
      <header className="mb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-2xl font-bold leading-none tracking-tight">
              {d.getMonth() + 1}월 {d.getDate()}일
            </span>
            <span className={`text-sm font-medium ${[0, 6].includes(d.getDay()) ? 'text-danger' : 'text-sub'}`}>
              {weekdayRel(date, today)}
            </span>
          </div>
          <span
            className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-bold ${
              isToday ? 'bg-accent text-white' : 'border border-line bg-card text-ink'
            }`}
          >
            {relativeShort(date, today)}
          </span>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-line">
          <div className="h-full rounded-full bg-accent transition-all duration-300" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-1 text-xs text-sub">
          {total === 0 ? '비어 있음' : `${done.length}/${total} 완료`}
          
        </p>
      </header>

      <form onSubmit={submit} className="mb-2">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="+ 할 일 추가"
          className="w-full rounded-lg border border-dashed border-line bg-transparent px-3 py-2.5 text-sm outline-none transition-colors focus:border-accent focus:bg-card"
        />
      </form>

      {isPast && todo.length > 0 && (
        <button
          onClick={() => actions.moveMany(todo, today)}
          className="mb-2 flex items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-accent-hover active:scale-[0.99]"
        >
          남은 {todo.length}개 오늘로 이월 <IconArrowRight className="h-4 w-4" />
        </button>
      )}

      <div data-col-body className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
        {todo.length > 0 && (
          <ul className="space-y-1.5">
            {todo.map((t, i) => {
              const par = parentOf(t, tree)
              const prevPar = i > 0 ? parentOf(todo[i - 1], tree) : null
              return (
                <Fragment key={t.id}>
                  {dropBefore === t.id && <li aria-hidden className="h-1 rounded-full bg-accent" />}
                  {par && par.id !== prevPar?.id && (
                    <li className="flex items-center gap-1.5 px-1 pt-1 text-xs font-semibold text-sub">
                      <IconTarget className="h-3.5 w-3.5 text-accent" />
                      <span className="truncate">{par.title}</span>
                    </li>
                  )}
                  {item(t, par !== null)}
                </Fragment>
              )
            })}
            {dropBefore === null && <li aria-hidden className="h-1 rounded-full bg-accent" />}
          </ul>
        )}
        {ghosts.length > 0 && (
          <ul className="space-y-1.5">
            {ghosts.map((g) => (
              <li
                key={g.key}
                data-node={`${g.task.id}@${date}`}
                className="flex items-center gap-2 rounded-xl border border-dashed border-warn/50 bg-warn/5 px-2.5 py-2"
              >
                <span className="min-w-0 flex-1 truncate text-sm text-sub line-through decoration-warn/60">
                  {g.task.title}
                </span>
                <button
                  onClick={() => onJump(g.to)}
                  aria-label="이동한 날짜로 가기"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-warn text-white active:scale-95"
                >
                  <IconArrowRight className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
        {done.length > 0 && <ul className="space-y-1.5 pt-1">{done.map((t) => item(t))}</ul>}
        {total === 0 && ghosts.length === 0 && dropped.length === 0 && (
          <p className="px-1 pt-6 text-center text-xs text-sub">
            {isPast ? '기록 없음' : `${monthDay(date)}에 할 일을 추가하거나 다른 날에서 끌어다 놓으세요`}
          </p>
        )}
        {dropped.length > 0 && (
          <details className="pt-1">
            <summary className="cursor-pointer select-none text-xs text-sub">포기 {dropped.length}</summary>
            <ul className="mt-1 space-y-0.5">{dropped.map((t) => item(t))}</ul>
          </details>
        )}
      </div>
    </section>
  )
}

export default memo(DayColumn)
